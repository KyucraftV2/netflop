import { beforeEach, describe, expect, it } from "vitest";
import { discoveryUrl, endSessionUrl, oidcIssuer, resetDiscoveryCache } from "@/lib/oidc";

function provider(doc: Record<string, unknown> | null) {
  return (async (input: URL | RequestInfo) => {
    if (!doc) throw new Error("ECONNREFUSED");
    expect(String(input)).toBe(
      "https://id.example.org/realms/home/.well-known/openid-configuration",
    );
    return Response.json(doc);
  }) as typeof fetch;
}

const base = {
  token_endpoint: "https://id.example.org/token",
  userinfo_endpoint: "https://id.example.org/userinfo",
};

describe("fournisseur OIDC", () => {
  beforeEach(() => resetDiscoveryCache());

  it("issuer obligatoire", () => {
    expect(() => oidcIssuer({})).toThrow(/AUTH_OIDC_ISSUER/);
    expect(oidcIssuer({ AUTH_OIDC_ISSUER: " https://id.example.org/ " })).toBe(
      "https://id.example.org/",
    );
  });

  it("découverte avec ou sans slash final", () => {
    expect(discoveryUrl("https://id.example.org/realms/home")).toBe(
      "https://id.example.org/realms/home/.well-known/openid-configuration",
    );
    expect(discoveryUrl("https://id.example.org/o/netflop/")).toBe(
      "https://id.example.org/o/netflop/.well-known/openid-configuration",
    );
  });

  it("déconnexion via end_session_endpoint annoncé", async () => {
    const url = new URL(
      await endSessionUrl("idtok", {
        issuer: "https://id.example.org/realms/home",
        hubUrl: "https://netflop.example.org",
        fetcher: provider({ ...base, end_session_endpoint: "https://id.example.org/logout" }),
      }),
    );
    expect(url.origin + url.pathname).toBe("https://id.example.org/logout");
    expect(url.searchParams.get("id_token_hint")).toBe("idtok");
    expect(url.searchParams.get("post_logout_redirect_uri")).toBe(
      "https://netflop.example.org/login?logout=1",
    );
  });

  it("sans end_session_endpoint, ou fournisseur injoignable : retour à la connexion", async () => {
    const deps = { issuer: "https://id.example.org/realms/home", hubUrl: "https://n.example.org" };
    expect(await endSessionUrl("idtok", { ...deps, fetcher: provider(base) })).toBe(
      "/login?logout=1",
    );
    resetDiscoveryCache();
    expect(await endSessionUrl(null, { ...deps, fetcher: provider(null) })).toBe("/login?logout=1");
  });
});
