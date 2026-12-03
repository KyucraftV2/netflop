import { z } from "zod";

/**
 * Règles d'accès et de profil OIDC, sans dépendance à Next.js (testables).
 * Groupes et nom du claim de groupes réglables (NETFLOP_ACCESS_GROUP,
 * NETFLOP_ADMIN_GROUP, AUTH_OIDC_GROUPS_CLAIM).
 */

export const SESSION_MAX_AGE_SECONDS = 30 * 24 * 60 * 60;

type Env = Record<string, string | undefined>;

export function accessGroup(env: Env = process.env): string {
  return env.NETFLOP_ACCESS_GROUP?.trim() || "netflop";
}

export function adminGroup(env: Env = process.env): string {
  return env.NETFLOP_ADMIN_GROUP?.trim() || "netflop-admins";
}

export function groupsClaim(env: Env = process.env): string {
  return env.AUTH_OIDC_GROUPS_CLAIM?.trim() || "groups";
}

/**
 * Groupes lus dans le claim configuré. Une chaîne seule est acceptée (certains
 * fournisseurs n'envoient pas de tableau pour un seul groupe).
 */
export function groupsFromClaims(raw: unknown, env: Env = process.env): string[] | null {
  if (!raw || typeof raw !== "object") return null;
  const value = (raw as Record<string, unknown>)[groupsClaim(env)];
  if (typeof value === "string") return [value];
  if (Array.isArray(value)) return value.filter((g): g is string => typeof g === "string");
  return null;
}

/** Claims OIDC utilisés (le reste est ignoré). */
const claimsSchema = z.object({
  sub: z.string().min(1),
  email: z.string().nullish(),
  name: z.string().nullish(),
  preferred_username: z.string().nullish(),
  nickname: z.string().nullish(),
  picture: z.string().nullish(),
  groups: z.array(z.string()).nullish(),
});
export type Claims = z.infer<typeof claimsSchema>;

export function parseClaims(profile: unknown): Claims | null {
  const r = claimsSchema.omit({ groups: true }).safeParse(profile);
  return r.success ? { ...r.data, groups: groupsFromClaims(profile) } : null;
}

export function hasAccess(claims: Pick<Claims, "groups"> | null): boolean {
  return Boolean(claims?.groups?.includes(accessGroup()));
}

export function roleFromGroups(groups: string[] | null | undefined): "user" | "admin" {
  return groups?.includes(adminGroup()) ? "admin" : "user";
}

export function profileFields(c: Claims) {
  const displayName = c.name || c.preferred_username || c.nickname || "Utilisateur";
  return {
    name: displayName,
    displayName,
    email: c.email ?? null,
    image: c.picture ?? null,
    avatarUrl: c.picture ?? null,
    role: roleFromGroups(c.groups),
  };
}
