import { z } from "zod";

/**
 * Fournisseur d'identité OpenID Connect (n'importe lequel : il doit fournir la découverte
 * `.well-known/openid-configuration`, des refresh tokens via `offline_access` et un claim
 * de groupes). Sans dépendance à Next.js (utilisé par le hub et le worker, testable).
 */

/** Identifiant du provider Auth.js : callback `/api/auth/callback/oidc`. */
export const OIDC_PROVIDER_ID = "oidc";

export function oidcIssuer(env: Record<string, string | undefined> = process.env): string {
  const issuer = env.AUTH_OIDC_ISSUER?.trim();
  if (!issuer) throw new Error("AUTH_OIDC_ISSUER manquant dans .env");
  return issuer;
}

export function oidcClient(env: Record<string, string | undefined> = process.env) {
  return { clientId: env.AUTH_OIDC_ID ?? "", clientSecret: env.AUTH_OIDC_SECRET ?? "" };
}

/** URL du document de découverte (ajoutée à l'issuer, avec ou sans slash final). */
export function discoveryUrl(issuer: string): string {
  return `${issuer.replace(/\/+$/, "")}/.well-known/openid-configuration`;
}

const discoverySchema = z.object({
  token_endpoint: z.url(),
  userinfo_endpoint: z.url(),
  end_session_endpoint: z.url().optional(),
});
export type OidcDiscovery = z.infer<typeof discoverySchema>;

export interface DiscoveryDeps {
  fetcher?: typeof fetch;
  issuer?: string;
}

let cached: { value: OidcDiscovery; until: number } | null = null;

/** Document de découverte, mis en cache 1 h. */
export async function discover(deps: DiscoveryDeps = {}): Promise<OidcDiscovery> {
  if (cached && cached.until > Date.now()) return cached.value;
  const f = deps.fetcher ?? fetch;
  const res = await f(discoveryUrl(deps.issuer ?? oidcIssuer()), {
    signal: AbortSignal.timeout(8_000),
  });
  if (!res.ok) throw new Error(`découverte OIDC : HTTP ${res.status}`);
  const value = discoverySchema.parse(await res.json());
  cached = { value, until: Date.now() + 60 * 60 * 1000 };
  return value;
}

export function resetDiscoveryCache(): void {
  cached = null;
}

/**
 * Où rediriger après la déconnexion du hub : déconnexion côté fournisseur
 * (`end_session_endpoint`) s'il en annonce une, sinon directement la page de connexion.
 */
export async function endSessionUrl(
  idToken: string | null,
  deps: DiscoveryDeps & { hubUrl?: string } = {},
): Promise<string> {
  const hub =
    deps.hubUrl ?? process.env.AUTH_URL ?? `https://${process.env.HUB_DOMAIN ?? "localhost"}`;
  const loggedOut = new URL("/login?logout=1", hub).toString();
  let endpoint: string | undefined;
  try {
    endpoint = (await discover(deps)).end_session_endpoint;
  } catch {
    endpoint = undefined;
  }
  if (!endpoint) return "/login?logout=1";
  const url = new URL(endpoint);
  if (idToken) url.searchParams.set("id_token_hint", idToken);
  url.searchParams.set("post_logout_redirect_uri", loggedOut);
  const { clientId } = oidcClient();
  if (clientId) url.searchParams.set("client_id", clientId);
  return url.toString();
}
