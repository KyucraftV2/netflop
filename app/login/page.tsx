import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { loginWithOidc } from "@/app/actions/auth";
import { safeNextPath } from "@/lib/utils";
import { Logo } from "@/components/logo";
import { Button } from "@/components/ui/button";
import { currentUser } from "@/lib/auth-guard";
import { accessGroup } from "@/lib/auth-rules";

export const metadata: Metadata = { title: "Connexion" };

const ERRORS: Record<string, string> = {
  AccessDenied:
    "Ton compte n'a pas accès à Netflop. Demande à l'administrateur de t'ajouter au groupe « {group} ».",
  Configuration: "Le service d'authentification est mal configuré. Préviens l'administrateur.",
  Verification: "Le lien de connexion a expiré. Réessaie.",
};

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; logout?: string; next?: string }>;
}) {
  const { error, logout, next } = await searchParams;
  if (!error && (await currentUser())) redirect("/");
  const message = error
    ? (ERRORS[error] ?? "La connexion a échoué. Réessaie.").replace("{group}", accessGroup())
    : null;

  return (
    <main className="grid min-h-dvh grid-rows-[minmax(16rem,42dvh)_1fr] md:grid-cols-[minmax(0,3fr)_minmax(24rem,2fr)] md:grid-rows-1">
      <div className="safe-px flex items-end overflow-hidden bg-accent pb-4 text-accent-fg md:pb-8">
        <Logo href={null} mono className="text-[clamp(7rem,21vw,24rem)] leading-[0.95]" />
      </div>
      <div className="safe-px safe-bottom flex flex-col md:justify-end">
        <div className="max-w-xl py-8 md:px-4 md:py-12">
          <h1 className="text-5xl">Connexion</h1>
          <p className="mt-3 text-muted">
            Utilise ton compte habituel. Ta séance reste ouverte 30 jours.
          </p>
          {message ? (
            <p role="alert" className="mt-4 rounded-card bg-danger/15 p-3 text-sm text-danger">
              {message}
            </p>
          ) : null}
          {logout ? (
            <p role="status" className="mt-4 rounded-card bg-fg/10 p-3 text-sm">
              Tu es déconnecté. À bientôt !
            </p>
          ) : null}
          <form action={loginWithOidc} className="mt-6">
            <input type="hidden" name="next" value={safeNextPath(next)} />
            <Button type="submit" size="lg" className="w-full">
              Se connecter
            </Button>
          </form>
        </div>
      </div>
    </main>
  );
}
