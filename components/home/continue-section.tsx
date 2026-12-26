"use client";

import { Play, X } from "lucide-react";
import Image from "next/image";
import { useState, useTransition } from "react";
import { removeFromContinue } from "@/app/actions/history";
import { PlatformBadge } from "@/components/platform-badge";
import { Button } from "@/components/ui/button";
import { useOpenTitle } from "@/lib/client/open-title";
import { cn, episodeLabel } from "@/lib/utils";
import type { ContinueCard } from "@/lib/watch-history";
import { OpeningOverlay } from "./opening-overlay";

const LIST_SIZE = 4;

function openInputFor(c: ContinueCard) {
  return {
    platform: c.platform,
    tmdbId: c.tmdbId,
    type: c.type,
    title: c.title,
    season: c.season ?? undefined,
    episode: c.episode ?? undefined,
    // Reprise : la plateforme reprend elle-même à la bonne position.
    resumeUrl: c.kind === "resume" ? (c.resumeUrl ?? undefined) : undefined,
  };
}

function stateLabel(c: ContinueCard): string {
  const ep = episodeLabel(c.season, c.episode);
  if (c.kind === "next") return `Épisode suivant · ${ep}`;
  return ep ?? "Film";
}

function actionLabel(c: ContinueCard): string {
  const ep = episodeLabel(c.season, c.episode);
  return `${c.kind === "next" ? "Épisode suivant de" : "Reprendre"} ${c.title}${ep ? `, ${ep}` : ""}`;
}

const percentOf = (c: ContinueCard) => Math.max(2, Math.round(c.percent * 100));

/** Dernière lecture en grand, les suivantes en liste à côté (en dessous sur mobile). */
export function ContinueSection({ cards }: { cards: ContinueCard[] }) {
  const { open, opening } = useOpenTitle();
  const [, start] = useTransition();
  const [expanded, setExpanded] = useState(false);

  const [first, ...rest] = cards;
  if (!first) return null;

  const remove = (c: ContinueCard) =>
    start(async () => void (await removeFromContinue({ id: c.progressId })));
  const listed = expanded ? rest : rest.slice(0, LIST_SIZE);

  return (
    <section aria-labelledby="continuer-titre" className="pt-22 md:pt-24">
      <h1 id="continuer-titre" className="text-3xl">
        Continuer à regarder
      </h1>
      <div
        className={cn(
          "mt-4 grid items-start gap-6",
          rest.length > 0 && "lg:grid-cols-[minmax(0,1fr)_23rem] lg:gap-8",
        )}
      >
        <Featured card={first} onOpen={() => void open(openInputFor(first))} onRemove={remove} />
        {rest.length > 0 ? (
          <div>
            <ul className="divide-y divide-line border-y border-line">
              {listed.map((c) => (
                <li key={`${c.kind}-${c.progressId}`} className="flex items-center">
                  <button
                    type="button"
                    onClick={() => void open(openInputFor(c))}
                    aria-label={actionLabel(c)}
                    className="group flex min-w-0 flex-1 items-center gap-4 py-3 text-left"
                  >
                    <span className="relative aspect-video w-32 shrink-0 overflow-hidden rounded-card bg-surface-2">
                      {c.backdropPath || c.posterPath ? (
                        <Image
                          src={`https://image.tmdb.org/t/p/w300${c.backdropPath ?? c.posterPath}`}
                          alt=""
                          fill
                          sizes="128px"
                          className="object-cover"
                        />
                      ) : null}
                      {c.kind === "resume" ? (
                        <span className="absolute inset-x-0 bottom-0 h-1 bg-bg/80">
                          <span
                            className="block h-full bg-accent"
                            style={{ width: `${percentOf(c)}%` }}
                          />
                        </span>
                      ) : null}
                    </span>
                    <span className="min-w-0">
                      <span className="line-clamp-2 leading-snug font-semibold decoration-accent decoration-2 underline-offset-4 group-hover:underline">
                        {c.title}
                      </span>
                      <span className="mt-0.5 block text-sm text-muted">{stateLabel(c)}</span>
                      <span className="mt-1 flex flex-wrap items-center gap-1.5">
                        <PlatformBadge id={c.platform} />
                        {c.isNew ? <NewEpisode /> : null}
                      </span>
                    </span>
                  </button>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="text-muted hover:text-fg"
                    onClick={() => remove(c)}
                    aria-label={`Retirer ${c.title} de « Continuer à regarder »`}
                  >
                    <X aria-hidden />
                  </Button>
                </li>
              ))}
            </ul>
            {rest.length > LIST_SIZE ? (
              <Button
                variant="ghost"
                className="mt-2 -ml-4"
                aria-expanded={expanded}
                onClick={() => setExpanded((v) => !v)}
              >
                {expanded ? "Réduire la liste" : `Afficher la suite (${rest.length - LIST_SIZE})`}
              </Button>
            ) : null}
          </div>
        ) : null}
      </div>
      {opening ? <OpeningOverlay title={opening.title} platform={opening.platform} /> : null}
    </section>
  );
}

function NewEpisode() {
  return <span className="text-xs font-semibold text-accent">Nouvel épisode</span>;
}

function Featured({
  card,
  onOpen,
  onRemove,
}: {
  card: ContinueCard;
  onOpen: () => void;
  onRemove: (c: ContinueCard) => void;
}) {
  const image = card.backdropPath;
  const long = card.title.length > 26;
  return (
    <article
      className={cn(
        "grid overflow-hidden rounded-tile bg-accent text-accent-fg md:min-h-[27rem]",
        image && "md:grid-cols-[minmax(0,1.35fr)_minmax(18rem,1fr)]",
      )}
    >
      {image ? (
        <div className="relative aspect-video bg-surface-2 md:aspect-auto">
          <Image
            src={`https://image.tmdb.org/t/p/w1280${image}`}
            alt=""
            fill
            priority
            sizes="(max-width: 768px) 100vw, 60vw"
            className="object-cover"
          />
        </div>
      ) : null}
      <div className="flex min-w-0 flex-col p-5 md:p-7">
        <div className="flex min-h-11 items-center gap-2">
          <PlatformBadge id={card.platform} />
          {card.isNew ? <span className="text-sm font-semibold">Nouvel épisode</span> : null}
          <button
            type="button"
            onClick={() => onRemove(card)}
            aria-label={`Retirer ${card.title} de « Continuer à regarder »`}
            className="-mr-2 ml-auto flex size-11 items-center justify-center rounded-card transition-colors hover:bg-accent-fg/10 focus-visible:outline-accent-fg"
          >
            <X className="size-5" aria-hidden />
          </button>
        </div>
        <h2
          className={cn(
            "mt-6 line-clamp-5 pb-1 font-black break-words md:mt-auto",
            long ? "text-5xl/[0.9] md:text-6xl/[0.9]" : "text-7xl/[0.88] md:text-8xl/[0.88]",
          )}
        >
          {card.title}
        </h2>
        <p className="mt-3 text-lg font-medium">{stateLabel(card)}</p>
        {card.kind === "resume" ? (
          <div className={cn("mt-3 h-1.5 bg-accent-fg/20", !image && "max-w-md")} aria-hidden>
            <div className="h-full bg-accent-fg" style={{ width: `${percentOf(card)}%` }} />
          </div>
        ) : null}
        <Button
          size="lg"
          className={cn(
            "mt-6 bg-accent-fg text-fg hover:bg-surface-2 focus-visible:outline-accent-fg",
            !image && "sm:self-start sm:px-10",
          )}
          onClick={onOpen}
          aria-label={actionLabel(card)}
        >
          <Play className="fill-current" aria-hidden />
          {card.kind === "next" ? "Regarder" : "Reprendre"}
        </Button>
      </div>
    </article>
  );
}
