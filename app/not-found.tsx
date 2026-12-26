import type { Metadata } from "next";
import Link from "next/link";
import { MessagePage } from "@/components/message-page";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = { title: "Page introuvable" };

export default function NotFound() {
  return (
    <MessagePage
      code="404"
      title="Ce programme n'existe pas (ou plus)"
      actions={
        <Button asChild size="lg">
          <Link href="/">Accueil Netflop</Link>
        </Button>
      }
    >
      <p>La page demandée est introuvable. Retourne à l&apos;accueil pour choisir autre chose.</p>
    </MessagePage>
  );
}
