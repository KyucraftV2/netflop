"use client";

import { RotateCcw } from "lucide-react";
import Link from "next/link";
import { MessagePage } from "@/components/message-page";
import { Button } from "@/components/ui/button";

export default function ErrorPage({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <>
      <title>Erreur · Netflop</title>
      <MessagePage
        title="Oups, un pépin technique"
        actions={
          <>
            <Button size="lg" onClick={reset}>
              <RotateCcw aria-hidden /> Réessayer
            </Button>
            <Button asChild size="lg" variant="secondary">
              <Link href="/">Accueil</Link>
            </Button>
          </>
        }
      >
        <p>Quelque chose s&apos;est mal passé de notre côté. Réessaie dans un instant.</p>
      </MessagePage>
    </>
  );
}
