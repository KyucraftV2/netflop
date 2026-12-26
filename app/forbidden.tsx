import Link from "next/link";
import { MessagePage } from "@/components/message-page";
import { Button } from "@/components/ui/button";

export default function Forbidden() {
  return (
    <MessagePage
      withHeader
      code="403"
      title="Cette page est réservée aux administrateurs."
      actions={
        <Button asChild size="lg">
          <Link href="/">Retour à l&apos;accueil</Link>
        </Button>
      }
    />
  );
}
