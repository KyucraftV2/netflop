"use client";

import { Smartphone } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";

/** Téléphone en portrait pendant la lecture : on suggère de tourner l'écran. */
export function RotateHint() {
  const [portrait, setPortrait] = useState(false);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia("(orientation: portrait) and (max-width: 767px)");
    const update = () => setPortrait(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);

  if (!portrait || dismissed) return null;
  return (
    <div className="safe-px absolute inset-0 z-20 flex flex-col items-start justify-center gap-4 bg-bg px-6">
      <Smartphone className="size-14 rotate-90 text-accent" aria-hidden />
      <p className="font-display text-5xl leading-none font-extrabold">Tourne ton téléphone</p>
      <p className="text-lg text-muted">La vidéo s&apos;affiche bien mieux en paysage.</p>
      <Button variant="secondary" onClick={() => setDismissed(true)}>
        Continuer en portrait
      </Button>
    </div>
  );
}
