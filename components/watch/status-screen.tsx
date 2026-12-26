"use client";

import { AlertTriangle, Bell, RotateCcw } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";
import { FlopLoader } from "@/components/logo";
import { Button } from "@/components/ui/button";
import { PLATFORMS, type PlatformId } from "@/lib/platforms";

export type ScreenKind = "starting" | "queued" | "opening" | "stopping" | "ended" | "error";

export function StatusScreen({
  kind,
  platform,
  title,
  position,
  errorMessage,
  onRetry,
  onQuit,
}: {
  kind: ScreenKind;
  platform: PlatformId;
  title: string | null;
  position: number | null;
  errorMessage: string | null;
  onRetry: () => void;
  onQuit: () => void;
}) {
  const p = PLATFORMS[platform];
  return (
    <div
      className="safe-px absolute inset-0 z-10 overflow-y-auto bg-bg"
      role="status"
      aria-live="polite"
    >
      <div className="mx-auto flex min-h-full w-full max-w-4xl flex-col items-start justify-center gap-6 pt-20 pb-10">
        <div
          className="flex h-12 items-center justify-center rounded-card border border-line px-4"
          style={{ backgroundColor: p.tileColor }}
        >
          <Image src={p.logo} alt={p.name} width={140} height={42} className="h-6 w-auto" />
        </div>

        {kind === "starting" ? (
          <>
            <FlopLoader className="-ml-4 h-20" />
            <div>
              <h1 className="text-5xl md:text-7xl">Préparation de ton navigateur…</h1>
              <p className="mt-3 text-lg text-muted">
                Quelques secondes, le temps de lancer Chrome.
              </p>
            </div>
          </>
        ) : null}

        {kind === "opening" ? (
          <>
            <FlopLoader className="-ml-4 h-20" />
            <h1 className="text-5xl md:text-7xl">
              Ouverture {title ? <>de « {title} » </> : null}sur {p.name}…
            </h1>
          </>
        ) : null}

        {kind === "queued" ? <Queued position={position} /> : null}

        {kind === "stopping" ? (
          <>
            <FlopLoader className="-ml-4 h-20" />
            <h1 className="text-5xl md:text-7xl">Fermeture de la séance précédente…</h1>
          </>
        ) : null}

        {kind === "ended" ? (
          <>
            <h1 className="text-5xl md:text-7xl">Ta séance est terminée</h1>
            <div className="flex flex-wrap gap-3">
              <Button onClick={onRetry}>
                <RotateCcw aria-hidden /> Relancer
              </Button>
              <Button asChild variant="secondary">
                <Link href="/">Accueil</Link>
              </Button>
            </div>
          </>
        ) : null}

        {kind === "error" ? (
          <>
            <AlertTriangle className="size-10 text-warning" aria-hidden />
            <div>
              <h1 className="text-5xl md:text-7xl">Oups, quelque chose a coincé</h1>
              <p className="mt-3 max-w-xl text-lg text-muted">
                {errorMessage ?? "Le navigateur ne répond plus."} Tu peux le relancer : ton profil
                (connexions aux plateformes) est conservé.
              </p>
            </div>
            <div className="flex flex-wrap gap-3">
              <Button onClick={onRetry}>
                <RotateCcw aria-hidden /> Relancer
              </Button>
              <Button variant="secondary" onClick={onQuit}>
                Quitter
              </Button>
            </div>
          </>
        ) : null}
      </div>
    </div>
  );
}

function Queued({ position }: { position: number | null }) {
  const [perm, setPerm] = useState<NotificationPermission | "unsupported">("default");
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- lecture d'une API navigateur au montage
    setPerm("Notification" in window ? Notification.permission : "unsupported");
  }, []);
  return (
    <>
      <div className="font-display text-[clamp(8rem,28vh,16rem)] leading-[0.8] font-black text-accent">
        {position ?? "…"}
      </div>
      <div>
        <h1 className="text-5xl md:text-7xl">Tous les navigateurs sont occupés</h1>
        <p className="mt-3 max-w-xl text-lg text-muted">
          Tu es {position === 1 ? "le prochain" : `n° ${position ?? "?"} dans la file`}. Garde cette
          page ouverte : on te prévient dès que c&apos;est ton tour, et ça démarre tout seul.
        </p>
      </div>
      {perm === "default" ? (
        <Button
          variant="secondary"
          onClick={async () => setPerm(await Notification.requestPermission())}
        >
          <Bell aria-hidden /> Me notifier
        </Button>
      ) : null}
    </>
  );
}
