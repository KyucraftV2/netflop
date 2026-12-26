import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { PlatformBadge } from "@/components/platform-badge";
import { requirePageUser } from "@/lib/auth-guard";
import { enabledPlatforms, isPlatformId } from "@/lib/platforms";
import { cn, episodeLabel, formatDateTime } from "@/lib/utils";
import { historyFor, toConfirmFor } from "@/lib/watch-history";
import { ClearHistoryButton, ConfirmEntry, EntryActions } from "./history-client";

export const metadata: Metadata = { title: "Historique" };
export const dynamic = "force-dynamic";

export default async function HistoryPage({
  searchParams,
}: {
  searchParams: Promise<{ plateforme?: string }>;
}) {
  // Uniquement l'historique de l'utilisateur connecté (aucun accès admin).
  const user = await requirePageUser();
  const { plateforme } = await searchParams;
  const platform = isPlatformId(plateforme) ? plateforme : undefined;
  const [rows, toConfirm] = await Promise.all([
    historyFor(user.id, platform),
    toConfirmFor(user.id),
  ]);

  const chip = (href: string, label: string, active: boolean) => (
    <Link
      key={href}
      href={href}
      aria-current={active ? "page" : undefined}
      className={cn(
        "inline-flex min-h-11 items-center rounded-card border px-3.5 text-sm transition-colors",
        active
          ? "border-accent bg-accent font-semibold text-accent-fg"
          : "border-line hover:border-fg",
      )}
    >
      {label}
    </Link>
  );

  return (
    <main className="mx-auto max-w-[1200px] px-4 pt-24 md:px-8 md:pt-28">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-6xl font-black">Historique</h1>
          <p className="mt-2 text-muted">
            Rempli automatiquement pendant que tu regardes. Toi seul y as accès.
          </p>
        </div>
        <ClearHistoryButton disabled={rows.length + toConfirm.length === 0} />
      </div>

      {toConfirm.length > 0 ? (
        <section
          aria-labelledby="a-confirmer"
          className="mt-10 rounded-tile border border-warning/40 bg-warning/5 p-4 md:p-6"
        >
          <h2 id="a-confirmer" className="text-3xl">
            À confirmer ({toConfirm.length})
          </h2>
          <p className="mt-1 text-sm text-muted">
            On n&apos;est pas sûrs d&apos;avoir reconnu ces contenus : corrige-les ou supprime-les.
          </p>
          <ul className="mt-4 space-y-4">
            {toConfirm.map((r) => (
              <li key={r.id}>
                <ConfirmEntry
                  entry={{
                    id: r.id,
                    rawTitle: r.rawTitle ?? r.title,
                    guess: r.tmdbId ? r.title : null,
                    platform: r.platform,
                    season: r.type === "tv" || r.episode > 0 ? r.season : null,
                    episode: r.episode > 0 ? r.episode : null,
                    lastWatchedAt: formatDateTime(r.lastWatchedAt),
                  }}
                />
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <nav aria-label="Filtrer par plateforme" className="mt-10 flex flex-wrap gap-2">
        {chip("/historique", "Toutes", !platform)}
        {enabledPlatforms().map((p) =>
          chip(`/historique?plateforme=${p.id}`, p.name, platform === p.id),
        )}
      </nav>

      {rows.length === 0 ? (
        <p className="mt-8 text-muted">
          Rien pour l&apos;instant. Lance une lecture : ça se remplit tout seul.
        </p>
      ) : (
        <div className="mt-8">
          {groupByDay(rows).map(([day, entries]) => (
            <section
              key={day}
              aria-label={day}
              className="grid grid-cols-[minmax(0,1fr)] gap-x-10 border-t border-line py-5 md:grid-cols-[13rem_minmax(0,1fr)]"
            >
              <h2 className="py-2 text-2xl text-accent first-letter:uppercase md:py-4">{day}</h2>
              <ol className="divide-y divide-line">
                {entries.map((r) => {
                  const ep = r.type === "tv" ? episodeLabel(r.season, r.episode) : null;
                  return (
                    <li key={r.id} className="flex items-center gap-3 py-3 md:gap-5">
                      <time
                        dateTime={new Date(r.lastWatchedAt).toISOString()}
                        className="hidden w-11 shrink-0 text-sm text-muted tabular-nums sm:block"
                      >
                        {timeOf(r.lastWatchedAt)}
                      </time>
                      <span className="relative aspect-[2/3] w-12 shrink-0 overflow-hidden rounded-card bg-surface-2 md:w-14">
                        {r.posterPath ? (
                          <Image
                            src={`https://image.tmdb.org/t/p/w185${r.posterPath}`}
                            alt=""
                            fill
                            sizes="56px"
                            className="object-cover"
                          />
                        ) : null}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="line-clamp-2 leading-snug font-semibold">{r.title}</span>
                        <span className="block truncate text-sm text-muted">
                          <span className="sm:hidden">
                            {timeOf(r.lastWatchedAt)}
                            {ep || r.episodeTitle ? " · " : ""}
                          </span>
                          {[ep, r.episodeTitle].filter(Boolean).join(" · ")}
                        </span>
                        <span className="mt-1.5 flex items-center gap-2.5">
                          <PlatformBadge id={r.platform} />
                          {r.completed ? (
                            <span className="text-sm text-success">Vu</span>
                          ) : (
                            <span
                              role="img"
                              className="h-1 w-14 bg-fg/20 sm:w-20"
                              aria-label={`${Math.round(r.percent * 100)} % vu`}
                            >
                              <span
                                className="block h-full bg-accent"
                                style={{ width: `${Math.round(r.percent * 100)}%` }}
                              />
                            </span>
                          )}
                        </span>
                      </span>
                      <EntryActions id={r.id} title={r.title} completed={r.completed} />
                    </li>
                  );
                })}
              </ol>
            </section>
          ))}
        </div>
      )}
    </main>
  );
}

const dayFormat = new Intl.DateTimeFormat("fr-FR", {
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "Europe/Paris",
});
const timeFormat = new Intl.DateTimeFormat("fr-FR", {
  timeStyle: "short",
  timeZone: "Europe/Paris",
});
const timeOf = (d: Date | string) => timeFormat.format(new Date(d));

/** Regroupe par jour (heure de Paris) en gardant l'ordre reçu, du plus récent au plus ancien. */
function groupByDay<T extends { lastWatchedAt: Date | string }>(rows: T[]): [string, T[]][] {
  const days = new Map<string, T[]>();
  for (const r of rows) {
    const day = dayFormat.format(new Date(r.lastWatchedAt));
    days.set(day, [...(days.get(day) ?? []), r]);
  }
  return [...days];
}
