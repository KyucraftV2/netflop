import http from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import WebSocket, { WebSocketServer } from "ws";
import { BROWSER_RESPONSE_HEADERS, createGateway, route } from "@/lib/gateway";

/**
 * Passerelle de bout en bout avec de vrais serveurs HTTP locaux :
 *   faux hub (forwardAuth + pages) et faux Neko (HTTP + WebSocket).
 * Sessions : cookie « s=alice » → alice ; « s=bob » → bob, invité chez alice.
 */

const listen = (server: http.Server) =>
  new Promise<number>((resolve) =>
    server.listen(0, "127.0.0.1", () => resolve((server.address() as AddressInfo).port)),
  );

let hubPort = 0;
let nekoPort = 0;
let gwPort = 0;
const authCalls: http.IncomingHttpHeaders[] = [];
const nekoSeen: { url?: string; headers: http.IncomingHttpHeaders }[] = [];
const servers: http.Server[] = [];

beforeAll(async () => {
  const hub = http.createServer((req, res) => {
    if (req.url === "/api/browser-auth") {
      authCalls.push(req.headers);
      const user = /(?:^|; )s=([a-z]+)/.exec(req.headers.cookie ?? "")?.[1];
      const requested = /^\/b\/([a-z0-9_-]+)\//.exec(String(req.headers["x-forwarded-uri"]))?.[1];
      if (!user) return void res.writeHead(401).end();
      if (user === requested || (user === "bob" && requested === "alice")) {
        return void res.writeHead(200, { "X-Netflop-User": user }).end();
      }
      return void res.writeHead(403).end();
    }
    res.writeHead(200, { "content-type": "application/json" });
    res.end(JSON.stringify({ hub: true, url: req.url, xff: req.headers["x-forwarded-for"] }));
  });
  const neko = http.createServer((req, res) => {
    nekoSeen.push({ url: req.url, headers: req.headers });
    res.writeHead(200, {
      "content-type": "text/plain",
      "content-security-policy": "default-src *",
    });
    res.end(`neko ${req.url}`);
  });
  const wss = new WebSocketServer({ server: neko });
  wss.on("connection", (ws, req) => {
    ws.send(`bonjour ${req.headers["x-netflop-user"]}`);
    ws.on("message", (m) => ws.send(`écho ${String(m)}`));
  });
  hubPort = await listen(hub);
  nekoPort = await listen(neko);
  const gw = createGateway({
    hubUrl: `http://127.0.0.1:${hubPort}`,
    browserTarget: (slug) =>
      slug === "alice" ? { host: "127.0.0.1", port: nekoPort } : { host: "127.0.0.1", port: 1 },
  });
  gwPort = await listen(gw);
  servers.push(hub, neko, gw);
});

afterAll(() => {
  for (const s of servers) {
    s.closeAllConnections();
    s.close();
  }
});

async function get(path: string, cookie?: string, headers: Record<string, string> = {}) {
  const res = await fetch(`http://127.0.0.1:${gwPort}${path}`, {
    headers: { ...(cookie ? { cookie } : {}), ...headers },
    redirect: "manual",
  });
  return { status: res.status, headers: res.headers, body: await res.text() };
}

describe("routage de la passerelle", () => {
  it("classe les chemins", () => {
    expect(route("/")).toEqual({ kind: "hub" });
    expect(route("/bibliotheque")).toEqual({ kind: "hub" });
    expect(route("/b/alice/")).toEqual({ kind: "browser", slug: "alice" });
    expect(route("/b/alice/../bob/")).toMatchObject({ kind: "reject", status: 404 });
    expect(route("/b/%2e%2e/bob/")).toMatchObject({ kind: "reject", status: 404 });
    expect(route("/b/Alice/")).toMatchObject({ kind: "reject", status: 404 });
    expect(route("/api/browser-auth")).toMatchObject({ kind: "reject", status: 404 });
    expect(route("/api/browser-auth?x=1")).toMatchObject({ kind: "reject", status: 404 });
    expect(route("http://evil/b/alice/")).toMatchObject({ kind: "reject", status: 400 });
  });
});

describe("passerelle HTTP", () => {
  it("transmet le reste au hub, avec X-Forwarded-For complété", async () => {
    const r = await get("/films?q=1", undefined, { "x-forwarded-for": "198.51.100.7" });
    expect(r.status).toBe(200);
    const body = JSON.parse(r.body) as { hub: boolean; url: string; xff: string };
    expect(body).toMatchObject({ hub: true, url: "/films?q=1" });
    expect(body.xff).toMatch(/^198\.51\.100\.7, /);
  });

  it("ne sert jamais la route interne de contrôle d'accès", async () => {
    expect((await get("/api/browser-auth", "s=alice")).status).toBe(404);
  });

  it("401 sans session, 403 sur le navigateur d'un autre", async () => {
    const anon = await get("/b/alice/");
    expect(anon.status).toBe(401);
    expect(anon.headers.get("cache-control")).toBe("no-store");
    const other = await get("/b/carol/", "s=alice");
    expect(other.status).toBe(403);
  });

  it("propriétaire : proxy vers Neko avec les en-têtes de sécurité", async () => {
    const r = await get("/b/alice/app.js?v=2", "s=alice", { "x-netflop-user": "mallory" });
    expect(r.status).toBe(200);
    expect(r.body).toBe("neko /b/alice/app.js?v=2");
    for (const [k, v] of Object.entries(BROWSER_RESPONSE_HEADERS)) {
      expect(r.headers.get(k)).toBe(v);
    }
    const seen = nekoSeen.at(-1)!;
    // L'en-tête envoyé par le client est remplacé par celui du contrôle d'accès.
    expect(seen.headers["x-netflop-user"]).toBe("alice");
    expect(authCalls.at(-1)?.["x-forwarded-uri"]).toBe("/b/alice/app.js?v=2");
  });

  it("invité autorisé par le hub", async () => {
    const r = await get("/b/alice/", "s=bob");
    expect(r.status).toBe(200);
    expect(nekoSeen.at(-1)!.headers["x-netflop-user"]).toBe("bob");
  });

  it("navigateur non démarré : 502", async () => {
    const r = await get("/b/carol/", "s=carol");
    expect(r.status).toBe(502);
  });
});

describe("passerelle WebSocket", () => {
  const open = (path: string, cookie?: string) =>
    new WebSocket(`ws://127.0.0.1:${gwPort}${path}`, { headers: cookie ? { cookie } : {} });

  it("relaie les messages dans les deux sens", async () => {
    const ws = open("/b/alice/api/ws?token=x", "s=alice");
    const messages: string[] = [];
    await new Promise<void>((resolve, reject) => {
      ws.on("message", (m) => {
        messages.push(String(m));
        if (messages.length === 1) ws.send("ping");
        if (messages.length === 2) resolve();
      });
      ws.on("error", reject);
    });
    ws.close();
    expect(messages).toEqual(["bonjour alice", "écho ping"]);
  });

  it("refuse l'upgrade sans session ou sur un chemin ambigu", async () => {
    const status = (path: string, cookie?: string) =>
      new Promise<number>((resolve) => {
        const ws = open(path, cookie);
        ws.on("unexpected-response", (_req, res) => resolve(res.statusCode ?? 0));
        ws.on("open", () => resolve(101));
        ws.on("error", () => resolve(-1));
      });
    expect(await status("/b/alice/api/ws")).toBe(401);
    expect(await status("/b/alice/api/ws", "s=carol")).toBe(403);
    expect(await status("/b/alice%2F..%2Fcarol/api/ws", "s=alice")).toBe(404);
  });
});
