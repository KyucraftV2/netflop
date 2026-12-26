import { eq } from "drizzle-orm";
import type { Metadata } from "next";
import { Suspense, type ReactNode } from "react";
import { logout } from "@/app/actions/profile";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { requirePageUser } from "@/lib/auth-guard";
import { browserStateForSlug } from "@/lib/browser-lifecycle";
import { getDb } from "@/lib/db";
import { userSubscriptions, users } from "@/lib/db/schema";
import { pushConfig } from "@/lib/push";
import { NotificationsForm } from "./notifications-form";
import { BrowserCard, PauseForm, QualityForm, SubscriptionsForm } from "./profile-forms";
import { getConfig } from "@/lib/config";
import { enabledPlatformIds } from "@/lib/platforms";

export const metadata: Metadata = { title: "Profil" };

export default async function ProfilePage() {
  const user = await requirePageUser();
  const db = getDb();
  const [subs, [row]] = await Promise.all([
    db.select().from(userSubscriptions).where(eq(userSubscriptions.userId, user.id)),
    db
      .select({
        videoQuality: users.videoQuality,
        pausedStopMinutes: users.pausedStopMinutes,
        notifyNewEpisodes: users.notifyNewEpisodes,
        notifyQueue: users.notifyQueue,
      })
      .from(users)
      .where(eq(users.id, user.id)),
  ]);

  return (
    <main className="mx-auto max-w-[1200px] px-4 pt-24 md:px-8 md:pt-28">
      <h1 className="text-6xl font-black">Profil</h1>
      <p className="mt-2 text-muted">
        {user.displayName}, {user.email ?? "pas d'e-mail"}
      </p>

      <div className="mt-10">
        <Setting
          id="abonnements"
          title="Mes abonnements"
          hint="Utilisé par le filtre « mes abonnements » de la recherche et par l'accueil."
        >
          <SubscriptionsForm
            initial={subs.map((s) => s.platform)}
            available={enabledPlatformIds()}
          />
        </Setting>
        <Setting
          id="navigateur"
          title="Mon navigateur"
          hint="Réinitialiser efface ton profil de navigateur (connexions aux plateformes, cookies) : utile pour changer de compte Netflix ou en cas de bug."
        >
          <Suspense fallback={<Skeleton className="h-20" />}>
            <BrowserSection slug={user.slug} />
          </Suspense>
        </Setting>
        <Setting id="qualite" title="Qualité vidéo">
          <QualityForm initial={row?.videoQuality ?? "normal"} />
        </Setting>
        <Setting
          id="pause"
          title="Pause prolongée"
          hint="Une vidéo en pause trop longtemps libère le navigateur pour les autres. Ta progression est enregistrée."
        >
          <PauseForm
            initial={row?.pausedStopMinutes ?? null}
            max={getConfig().PAUSED_STOP_MINUTES}
          />
        </Setting>
        <Setting id="notifications" title="Notifications">
          <NotificationsForm
            publicKey={pushConfig()?.publicKey ?? null}
            initial={{
              newEpisodes: row?.notifyNewEpisodes ?? true,
              queue: row?.notifyQueue ?? true,
            }}
          />
        </Setting>
        <form action={logout} className="border-t border-line pt-8">
          <Button type="submit" variant="outline">
            Se déconnecter
          </Button>
        </form>
      </div>
    </main>
  );
}

/** Un réglage : intitulé et explication à gauche, commandes à droite (empilés sur mobile). */
function Setting({
  id,
  title,
  hint,
  children,
}: {
  id: string;
  title: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <section
      aria-labelledby={id}
      className="grid gap-x-12 gap-y-5 border-t border-line py-8 md:grid-cols-[17rem_minmax(0,1fr)] md:py-10"
    >
      <div>
        <h2 id={id} className="text-3xl">
          {title}
        </h2>
        {hint ? <p className="mt-2 max-w-prose text-sm text-muted">{hint}</p> : null}
      </div>
      <div className="min-w-0">{children}</div>
    </section>
  );
}

async function BrowserSection({ slug }: { slug: string }) {
  const state = await browserStateForSlug(slug).catch(() => null);
  return <BrowserCard running={state ? state.state !== "off" : null} />;
}
