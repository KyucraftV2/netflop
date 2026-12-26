import Link from "next/link";
import { cn } from "@/lib/utils";

/** Logo texte « netflop » : le « o » est tombé à plat (aucune police ni logo Netflix). */
export function Logo({
  className,
  href = "/",
  mono = false,
}: {
  className?: string;
  href?: string | null;
  /** Une seule couleur (sur un aplat jaune). */
  mono?: boolean;
}) {
  const mark = (
    <span
      className={cn(
        "inline-flex items-baseline font-display leading-none font-black select-none",
        className,
      )}
    >
      netfl
      <span
        className={cn(
          "mx-[0.115em] inline-block translate-x-[0.045em] translate-y-[0.125em] rotate-90",
          !mono && "text-accent",
        )}
      >
        o
      </span>
      p
    </span>
  );
  if (href === null) return mark;
  return (
    <Link href={href} aria-label="Netflop — accueil">
      {mark}
    </Link>
  );
}

/** Attente : le « o » du logo bascule et se relève. Décoratif, le texte voisin dit l'état. */
export function FlopLoader({ className }: { className?: string }) {
  return (
    <svg viewBox="20 6 80 72" className={cn("h-16 w-auto text-accent", className)} aria-hidden>
      <ellipse
        cx="60"
        cy="42"
        rx="13"
        ry="27"
        fill="none"
        stroke="currentColor"
        strokeWidth="10"
        className="animate-flop [transform-box:fill-box] [transform-origin:center]"
      />
    </svg>
  );
}
