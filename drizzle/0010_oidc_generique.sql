ALTER TABLE "user" RENAME COLUMN "authentik_sub" TO "oidc_sub";--> statement-breakpoint
ALTER TABLE "user" DROP CONSTRAINT "user_authentik_sub_unique";--> statement-breakpoint
ALTER TABLE "user" ADD CONSTRAINT "user_oidc_sub_unique" UNIQUE("oidc_sub");--> statement-breakpoint
-- Provider Auth.js générique : les comptes existants gardent leurs jetons.
UPDATE "account" SET "provider" = 'oidc' WHERE "provider" = 'authentik';
