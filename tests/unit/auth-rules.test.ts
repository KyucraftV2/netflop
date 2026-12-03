import { afterEach, describe, expect, it } from "vitest";
import { groupsFromClaims, hasAccess, parseClaims, roleFromGroups } from "@/lib/auth-rules";

const ENV_KEYS = ["NETFLOP_ACCESS_GROUP", "NETFLOP_ADMIN_GROUP", "AUTH_OIDC_GROUPS_CLAIM"];

describe("règles d'accès OIDC", () => {
  afterEach(() => {
    for (const k of ENV_KEYS) delete process.env[k];
  });

  it("exige le groupe d'accès (netflop par défaut)", () => {
    expect(hasAccess({ groups: ["netflop"] })).toBe(true);
    expect(hasAccess({ groups: ["netflop-admins"] })).toBe(false);
    expect(hasAccess({ groups: [] })).toBe(false);
    expect(hasAccess({ groups: null })).toBe(false);
    expect(hasAccess(null)).toBe(false);
  });

  it("admin si groupe admin (netflop-admins par défaut)", () => {
    expect(roleFromGroups(["netflop", "netflop-admins"])).toBe("admin");
    expect(roleFromGroups(["netflop"])).toBe("user");
    expect(roleFromGroups(undefined)).toBe("user");
  });

  it("noms de groupes réglables", () => {
    process.env.NETFLOP_ACCESS_GROUP = "streaming";
    process.env.NETFLOP_ADMIN_GROUP = "streaming-admin";
    expect(hasAccess({ groups: ["netflop"] })).toBe(false);
    expect(hasAccess({ groups: ["streaming"] })).toBe(true);
    expect(roleFromGroups(["streaming", "streaming-admin"])).toBe("admin");
  });

  it("claim de groupes réglable, chaîne seule acceptée", () => {
    expect(groupsFromClaims({ groups: ["a", 3, "b"] })).toEqual(["a", "b"]);
    expect(groupsFromClaims({ groups: "a" })).toEqual(["a"]);
    expect(groupsFromClaims({})).toBeNull();
    process.env.AUTH_OIDC_GROUPS_CLAIM = "roles";
    expect(groupsFromClaims({ groups: ["a"], roles: ["netflop"] })).toEqual(["netflop"]);
    const claims = parseClaims({ sub: "s1", preferred_username: "alice", roles: ["netflop"] });
    expect(claims?.groups).toEqual(["netflop"]);
    expect(hasAccess(claims)).toBe(true);
  });

  it("refuse un profil sans sub", () => {
    expect(parseClaims({ preferred_username: "alice" })).toBeNull();
  });
});
