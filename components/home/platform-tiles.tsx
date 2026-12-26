import Image from "next/image";
import Link from "next/link";
import { enabledPlatforms, type PlatformId } from "@/lib/platforms";
import { cn } from "@/lib/utils";

/** Accès direct aux plateformes (2 colonnes mobile, 4 ordi). */
export function PlatformTiles({
  subscribed,
  showAll,
}: {
  subscribed: PlatformId[];
  showAll: boolean;
}) {
  const all = enabledPlatforms();
  const visible = all.filter((p) => showAll || subscribed.includes(p.id));
  const hidden = all.length - visible.length;

  return (
    <section aria-labelledby="plateformes" className="mt-12">
      <div className="flex items-baseline justify-between gap-4">
        <h2 id="plateformes" className="text-3xl">
          Mes plateformes
        </h2>
        {hidden > 0 || showAll ? (
          <Link
            href={showAll ? "/" : "/?toutes=1"}
            scroll={false}
            className="inline-flex min-h-11 items-center text-sm text-muted underline-offset-4 hover:text-fg hover:underline"
          >
            {showAll ? "Seulement mes abonnements" : "Voir toutes les plateformes"}
          </Link>
        ) : null}
      </div>
      {visible.length === 0 ? (
        <p className="mt-4 text-muted">
          Aucun abonnement sélectionné.{" "}
          <Link href="/profil" className="underline">
            Choisis tes plateformes
          </Link>{" "}
          ou{" "}
          <Link href="/?toutes=1" className="underline">
            affiche-les toutes
          </Link>
          .
        </p>
      ) : (
        <ul className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {visible.map((p) => (
            <li key={p.id}>
              <Link
                href={`/watch/${p.id}`}
                className={cn(
                  "flex h-full min-h-24 flex-col items-center justify-center gap-1.5 rounded-tile border border-line px-3 py-4 transition-[border-color,scale] duration-150 hover:border-accent active:scale-[0.98]",
                  !subscribed.includes(p.id) && "opacity-70 hover:opacity-100",
                )}
                style={{ backgroundColor: p.tileColor, color: p.textColor }}
                aria-label={`Regarder ${p.name}${p.tagline ? ` (${p.tagline})` : ""}`}
              >
                <Image
                  src={p.logo}
                  alt=""
                  width={200}
                  height={60}
                  className="h-7 w-auto max-w-full object-contain md:h-8"
                  priority
                />
                {p.tagline ? (
                  <span className="text-center text-xs leading-tight">{p.tagline}</span>
                ) : null}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
