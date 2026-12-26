import type { ReactNode } from "react";
import { Logo } from "@/components/logo";
import { cn } from "@/lib/utils";

/** Page à message unique (404, 403, erreur, invitation expirée). */
export function MessagePage({
  code,
  title,
  withHeader = false,
  children,
  actions,
}: {
  code?: string;
  title: string;
  /** Page affichée sous l'en-tête du hub (qui porte déjà le logo). */
  withHeader?: boolean;
  children?: ReactNode;
  actions: ReactNode;
}) {
  return (
    <main
      className={cn(
        "safe-px mx-auto flex max-w-[1600px] flex-col justify-between gap-12",
        withHeader ? "pt-28 pb-6" : "min-h-dvh py-6 md:py-10",
      )}
    >
      {withHeader ? null : <Logo className="self-start text-4xl" />}
      <div>
        {code ? (
          <p className="font-display text-[clamp(9rem,30vw,22rem)] leading-[0.8] font-black text-accent">
            {code}
          </p>
        ) : null}
        <h1 className="mt-6 max-w-3xl text-5xl md:text-7xl">{title}</h1>
        {children ? <div className="mt-4 max-w-md text-lg text-muted">{children}</div> : null}
        <div className="mt-8 flex flex-wrap gap-3">{actions}</div>
      </div>
    </main>
  );
}
