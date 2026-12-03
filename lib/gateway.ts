import http from "node:http";
import type { Duplex } from "node:stream";
import { slugFromForwardedUri } from "./browser-auth";
import { containerName, NEKO_HTTP_PORT } from "./browser-spec";
import { errorMessage, logger } from "./log";

/**
 * Passerelle HTTP de Netflop : seule entrée publique, derrière n'importe quel reverse
 * proxy HTTPS (Traefik, Caddy, Nginx…).
 *
 *   /b/<slug>/…  → contrôle d'accès par le hub (/api/browser-auth : session, propriétaire
 *                  ou invité), puis proxy HTTP + WebSocket vers le Neko de <slug> ;
 *   le reste     → hub (Next.js), tel quel.
 *
 * Le slug est extrait UNE fois (slugFromForwardedUri, qui refuse les chemins ambigus) et
 * sert à la fois au contrôle et au routage : impossible d'être autorisé pour un navigateur
 * et routé vers un autre. Le reverse proxy n'a besoin d'aucun accès aux navigateurs.
 */

const log = logger("gateway");

export interface Target {
  host: string;
  port: number;
}

export interface GatewayOptions {
  /** Hub Next.js, ex. http://hub:3000. */
  hubUrl: string;
  /** Adresse du Neko d'un utilisateur (par défaut : nom du conteneur, réseau Docker). */
  browserTarget?: (slug: string) => Target;
  /** Délai max du contrôle d'accès. */
  authTimeoutMs?: number;
}

/** En-têtes « hop-by-hop » : propres à une connexion, jamais retransmis. */
const HOP_BY_HOP = new Set([
  "connection",
  "keep-alive",
  "proxy-authenticate",
  "proxy-authorization",
  "proxy-connection",
  "te",
  "trailer",
  "transfer-encoding",
  "upgrade",
]);

/** En-têtes des réponses des navigateurs : seul le hub (même origine) peut les afficher. */
export const BROWSER_RESPONSE_HEADERS: Record<string, string> = {
  "content-security-policy": "frame-ancestors 'self'",
  "x-content-type-options": "nosniff",
  "referrer-policy": "same-origin",
};

/** Route interne du hub : jamais servie aux clients par la passerelle. */
const AUTH_PATH = "/api/browser-auth";

export const defaultBrowserTarget = (slug: string): Target => ({
  host: containerName(slug),
  port: NEKO_HTTP_PORT,
});

type Headers = http.IncomingHttpHeaders;

function stripHopByHop(headers: Headers, keepUpgrade = false): Headers {
  const out: Headers = {};
  const listed = String(headers.connection ?? "")
    .split(",")
    .map((h) => h.trim().toLowerCase())
    .filter(Boolean);
  for (const [k, v] of Object.entries(headers)) {
    const key = k.toLowerCase();
    if (v === undefined) continue;
    if ((HOP_BY_HOP.has(key) || listed.includes(key)) && !(keepUpgrade && key === "upgrade")) {
      continue;
    }
    out[key] = v;
  }
  if (keepUpgrade) out.connection = "Upgrade";
  return out;
}

/** En-têtes envoyés en amont : X-Forwarded-* complétés, en-têtes internes retirés. */
export function upstreamHeaders(req: http.IncomingMessage, keepUpgrade = false): Headers {
  const headers = stripHopByHop(req.headers, keepUpgrade);
  for (const k of Object.keys(headers)) if (k.startsWith("x-netflop-")) delete headers[k];
  const remote = req.socket.remoteAddress ?? "";
  const prior = headers["x-forwarded-for"];
  headers["x-forwarded-for"] = prior ? `${String(prior)}, ${remote}` : remote;
  headers["x-forwarded-proto"] ??= "http";
  if (req.headers.host) headers["x-forwarded-host"] ??= req.headers.host;
  return headers;
}

type Route =
  | { kind: "hub" }
  | { kind: "browser"; slug: string }
  | { kind: "reject"; status: number; body: string };

export function route(url: string | undefined): Route {
  if (!url || !url.startsWith("/"))
    return { kind: "reject", status: 400, body: "Requête invalide" };
  const path = url.split(/[?#]/, 1)[0] ?? "";
  if (path === AUTH_PATH || path.startsWith(`${AUTH_PATH}/`)) {
    return { kind: "reject", status: 404, body: "Introuvable" };
  }
  if (!path.startsWith("/b/")) return { kind: "hub" };
  const slug = slugFromForwardedUri(url);
  return slug ? { kind: "browser", slug } : { kind: "reject", status: 404, body: "Introuvable" };
}

type AuthResult = { ok: true; user: string } | { ok: false; status: number; body: string };

export function createGateway(opts: GatewayOptions): http.Server {
  const hub = new URL(opts.hubUrl);
  const hubTarget: Target = { host: hub.hostname, port: Number(hub.port || 80) };
  const browserTarget = opts.browserTarget ?? defaultBrowserTarget;
  const agent = new http.Agent({ keepAlive: true, maxSockets: 256 });

  /** Même contrat que le forwardAuth : 200 + X-Netflop-User, 401, 403. */
  function authorize(req: http.IncomingMessage): Promise<AuthResult> {
    return new Promise((resolve) => {
      const headers: Headers = {
        "x-forwarded-uri": req.url ?? "",
        "x-forwarded-for": upstreamHeaders(req)["x-forwarded-for"],
      };
      if (req.headers.cookie) headers.cookie = req.headers.cookie;
      const r = http.request(
        { ...hubTarget, agent, path: AUTH_PATH, method: "GET", headers },
        (res) => {
          res.resume();
          const status = res.statusCode ?? 503;
          const user = res.headers["x-netflop-user"];
          if (status === 200 && typeof user === "string") resolve({ ok: true, user });
          else if (status === 401) resolve({ ok: false, status, body: "Non authentifié" });
          else if (status === 403) resolve({ ok: false, status, body: "Accès refusé" });
          else resolve({ ok: false, status: 503, body: "Service indisponible" });
        },
      );
      r.setTimeout(opts.authTimeoutMs ?? 5_000, () => r.destroy(new Error("délai dépassé")));
      r.on("error", (err) => {
        log.error("contrôle d'accès impossible", { error: errorMessage(err) });
        resolve({ ok: false, status: 503, body: "Service indisponible" });
      });
      r.end();
    });
  }

  function proxyHttp(
    req: http.IncomingMessage,
    res: http.ServerResponse,
    target: Target,
    extra: { request?: Headers; response?: Record<string, string> } = {},
  ) {
    const up = http.request(
      {
        ...target,
        agent,
        method: req.method,
        path: req.url,
        headers: { ...upstreamHeaders(req), ...extra.request },
      },
      (ures) => {
        const headers = { ...stripHopByHop(ures.headers), ...extra.response };
        res.writeHead(ures.statusCode ?? 502, ures.statusMessage, headers);
        ures.pipe(res);
        ures.on("error", () => res.destroy());
      },
    );
    up.on("error", (err) => {
      log.warn("amont injoignable", { target: target.host, error: errorMessage(err) });
      if (!res.headersSent) {
        res.writeHead(502, { "content-type": "text/plain; charset=utf-8" });
        res.end(target === hubTarget ? "Hub indisponible" : "Navigateur non démarré");
      } else res.destroy();
    });
    req.on("aborted", () => up.destroy());
    req.pipe(up);
  }

  function proxyUpgrade(
    req: http.IncomingMessage,
    socket: Duplex,
    head: Buffer,
    target: Target,
    extra: Headers = {},
  ) {
    const up = http.request({
      ...target,
      method: req.method,
      path: req.url,
      headers: { ...upstreamHeaders(req, true), ...extra },
    });
    up.on("upgrade", (ures, usock, uhead) => {
      const lines = [`HTTP/1.1 101 ${ures.statusMessage ?? "Switching Protocols"}`];
      for (let i = 0; i < ures.rawHeaders.length; i += 2) {
        lines.push(`${ures.rawHeaders[i]}: ${ures.rawHeaders[i + 1]}`);
      }
      socket.write(`${lines.join("\r\n")}\r\n\r\n`);
      if (uhead.length) socket.write(uhead);
      if (head.length) usock.write(head);
      usock.on("error", () => socket.destroy());
      socket.on("error", () => usock.destroy());
      usock.pipe(socket).pipe(usock);
    });
    up.on("response", (ures) => {
      // Pas d'upgrade côté amont : on relaie la réponse telle quelle puis on ferme.
      const lines = [`HTTP/1.1 ${ures.statusCode} ${ures.statusMessage ?? ""}`];
      for (let i = 0; i < ures.rawHeaders.length; i += 2) {
        lines.push(`${ures.rawHeaders[i]}: ${ures.rawHeaders[i + 1]}`);
      }
      socket.write(`${lines.join("\r\n")}\r\n\r\n`);
      ures.pipe(socket);
    });
    up.on("error", (err) => {
      log.warn("WebSocket amont injoignable", { target: target.host, error: errorMessage(err) });
      reject(socket, 502, "Bad Gateway");
    });
    up.end();
  }

  function reject(socket: Duplex, status: number, text: string) {
    if (socket.writable) {
      socket.end(
        `HTTP/1.1 ${status} ${http.STATUS_CODES[status] ?? ""}\r\n` +
          `Content-Type: text/plain; charset=utf-8\r\nContent-Length: ${Buffer.byteLength(text)}\r\n` +
          `Connection: close\r\n\r\n${text}`,
      );
    }
  }

  function logRefusal(req: http.IncomingMessage, slug: string, status: number) {
    // Le hub journalise déjà le détail du refus ; ici seulement l'essentiel.
    log.debug("accès navigateur refusé", { requested: slug, status, ip: req.socket.remoteAddress });
  }

  const server = http.createServer((req, res) => {
    const r = route(req.url);
    if (r.kind === "reject") {
      res.writeHead(r.status, { "content-type": "text/plain; charset=utf-8" });
      res.end(r.body);
      return;
    }
    if (r.kind === "hub") {
      proxyHttp(req, res, hubTarget);
      return;
    }
    void authorize(req).then((auth) => {
      if (!auth.ok) {
        logRefusal(req, r.slug, auth.status);
        res.writeHead(auth.status, {
          "content-type": "text/plain; charset=utf-8",
          "cache-control": "no-store",
          ...BROWSER_RESPONSE_HEADERS,
        });
        res.end(auth.body);
        return;
      }
      proxyHttp(req, res, browserTarget(r.slug), {
        request: { "x-netflop-user": auth.user },
        response: BROWSER_RESPONSE_HEADERS,
      });
    });
  });

  server.on("upgrade", (req: http.IncomingMessage, socket: Duplex, head: Buffer) => {
    socket.on("error", () => socket.destroy());
    const r = route(req.url);
    if (r.kind === "reject") {
      reject(socket, r.status, r.body);
      return;
    }
    if (r.kind === "hub") {
      proxyUpgrade(req, socket, head, hubTarget);
      return;
    }
    void authorize(req).then((auth) => {
      if (!auth.ok) {
        logRefusal(req, r.slug, auth.status);
        reject(socket, auth.status, auth.body);
        return;
      }
      proxyUpgrade(req, socket, head, browserTarget(r.slug), { "x-netflop-user": auth.user });
    });
  });

  // Un peu plus long que le keep-alive habituel des reverse proxies (60 s).
  server.keepAliveTimeout = 65_000;
  server.on("close", () => agent.destroy());
  return server;
}
