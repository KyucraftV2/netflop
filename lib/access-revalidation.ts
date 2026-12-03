import { and, eq, gt } from "drizzle-orm";
import { z } from "zod";
import { accessGroup, groupsFromClaims, hasAccess, roleFromGroups } from "./auth-rules";
import { getDb } from "./db";
import { accounts, sessions, users } from "./db/schema";
import { errorMessage, logger } from "./log";
import { discover, oidcClient, OIDC_PROVIDER_ID } from "./oidc";

/**
 * Revérification périodique des droits auprès du fournisseur OIDC (worker).
 *
 * Sans elle, un utilisateur retiré du groupe d'accès (ou désactivé) garderait sa
 * session Netflop jusqu'à 30 jours, et un admin rétrogradé resterait admin jusqu'à sa
 * prochaine connexion. Toutes les ACCESS_RECHECK_MINUTES, pour chaque utilisateur ayant
 * une session active :
 *   refresh_token → nouveaux jetons → userinfo (groups)
 *   - refus du refresh (invalid_grant : compte désactivé, consentement/jeton révoqué)
 *     ou groupe d'accès absent → sessions supprimées + navigateur arrêté ;
 *   - sinon mise à jour du rôle (groupe admin).
 * Fournisseur injoignable → on ne révoque PAS (on réessaie au tour suivant).
 */

const log = logger("access");

export type AccessDecision =
  | { action: "keep"; role: "user" | "admin" }
  | { action: "revoke"; reason: string }
  | { action: "skip"; reason: string };

const tokenSchema = z.object({
  access_token: z.string(),
  refresh_token: z.string().optional(),
  id_token: z.string().optional(),
  expires_in: z.number().optional(),
});

export interface RevalidationDeps {
  fetcher?: typeof fetch;
  issuer?: string;
  clientId?: string;
  clientSecret?: string;
}

/** Conservé pour les tests : vide le cache de découverte OIDC. */
export { resetDiscoveryCache } from "./oidc";

/** Interroge le fournisseur OIDC pour un compte ; renvoie la décision et les jetons renouvelés. */
export async function checkAccount(
  refreshToken: string | null,
  deps: RevalidationDeps = {},
): Promise<{ decision: AccessDecision; tokens?: z.infer<typeof tokenSchema> }> {
  if (!refreshToken) {
    return { decision: { action: "skip", reason: "pas de refresh token (reconnexion requise)" } };
  }
  const f = deps.fetcher ?? fetch;
  let endpoints;
  try {
    endpoints = await discover({ fetcher: deps.fetcher, issuer: deps.issuer });
  } catch (err) {
    return {
      decision: { action: "skip", reason: `fournisseur OIDC injoignable : ${errorMessage(err)}` },
    };
  }

  let res: Response;
  try {
    res = await f(endpoints.token_endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "refresh_token",
        refresh_token: refreshToken,
        client_id: deps.clientId ?? oidcClient().clientId,
        client_secret: deps.clientSecret ?? oidcClient().clientSecret,
      }),
      signal: AbortSignal.timeout(8_000),
    });
  } catch (err) {
    return {
      decision: { action: "skip", reason: `fournisseur OIDC injoignable : ${errorMessage(err)}` },
    };
  }

  if (res.status === 400 || res.status === 401) {
    const body = (await res.json().catch(() => ({}))) as { error?: string };
    if (body.error === "invalid_grant") {
      return {
        decision: {
          action: "revoke",
          reason: "jeton refusé par le fournisseur (compte désactivé ou accès retiré)",
        },
      };
    }
    return { decision: { action: "skip", reason: `refresh refusé : ${body.error ?? res.status}` } };
  }
  if (!res.ok) return { decision: { action: "skip", reason: `token endpoint HTTP ${res.status}` } };

  const tokens = tokenSchema.parse(await res.json());
  const ui = await f(endpoints.userinfo_endpoint, {
    headers: { Authorization: `Bearer ${tokens.access_token}` },
    signal: AbortSignal.timeout(8_000),
  }).catch(() => null);
  if (!ui?.ok) return { decision: { action: "skip", reason: "userinfo indisponible" }, tokens };
  const groups = groupsFromClaims(await ui.json()) ?? [];
  if (!hasAccess({ groups })) {
    return { decision: { action: "revoke", reason: `retiré du groupe ${accessGroup()}` }, tokens };
  }
  return { decision: { action: "keep", role: roleFromGroups(groups) }, tokens };
}

export function createAccessRevalidator(opts: {
  intervalMinutes: number;
  stopBrowser: (userId: string, reason: string) => Promise<void>;
  deps?: RevalidationDeps;
}) {
  const lastCheck = new Map<string, number>();

  async function revoke(userId: string, slug: string, reason: string) {
    await getDb().delete(sessions).where(eq(sessions.userId, userId));
    await opts.stopBrowser(userId, `accès révoqué : ${reason}`).catch(() => {});
    log.warn("accès révoqué", { user: slug, reason });
  }

  async function tick(): Promise<void> {
    const db = getDb();
    const active = await db
      .selectDistinct({
        userId: sessions.userId,
        slug: users.slug,
        role: users.role,
        refreshToken: accounts.refresh_token,
        providerAccountId: accounts.providerAccountId,
      })
      .from(sessions)
      .innerJoin(users, eq(users.id, sessions.userId))
      .leftJoin(
        accounts,
        and(eq(accounts.userId, sessions.userId), eq(accounts.provider, OIDC_PROVIDER_ID)),
      )
      .where(gt(sessions.expires, new Date()));

    const now = Date.now();
    for (const u of active) {
      if (now - (lastCheck.get(u.userId) ?? 0) < opts.intervalMinutes * 60_000) continue;
      lastCheck.set(u.userId, now);
      try {
        const { decision, tokens } = await checkAccount(u.refreshToken ?? null, opts.deps);
        if (tokens && u.providerAccountId) {
          await db
            .update(accounts)
            .set({
              access_token: tokens.access_token,
              refresh_token: tokens.refresh_token ?? u.refreshToken,
              id_token: tokens.id_token ?? undefined,
              expires_at: tokens.expires_in
                ? Math.floor(now / 1000) + tokens.expires_in
                : undefined,
            })
            .where(
              and(
                eq(accounts.provider, OIDC_PROVIDER_ID),
                eq(accounts.providerAccountId, u.providerAccountId),
              ),
            );
        }
        if (decision.action === "revoke") await revoke(u.userId, u.slug, decision.reason);
        else if (decision.action === "keep" && decision.role !== u.role) {
          await db.update(users).set({ role: decision.role }).where(eq(users.id, u.userId));
          log.info("rôle mis à jour depuis le fournisseur OIDC", {
            user: u.slug,
            role: decision.role,
          });
        } else if (decision.action === "skip") {
          log.debug("revérification reportée", { user: u.slug, reason: decision.reason });
        }
      } catch (err) {
        log.warn("revérification impossible", { user: u.slug, error: errorMessage(err) });
      }
    }
  }

  return { tick };
}
