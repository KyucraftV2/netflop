"use client";

import { Check, Plus } from "lucide-react";
import { useState, useTransition } from "react";
import { cn } from "@/lib/utils";
import type { TitleCardData } from "./title-card";
import { useWatchlist } from "./watchlist-context";

/** Bouton « + / ✓ » posé sur une affiche. */
export function WatchlistButton({ item, className }: { item: TitleCardData; className?: string }) {
  const { has, toggle } = useWatchlist();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const inList = has(item);
  return (
    <>
      <button
        type="button"
        aria-pressed={inList}
        aria-label={
          inList ? `Retirer de ma liste : ${item.title}` : `Ajouter à ma liste : ${item.title}`
        }
        title={error ?? (inList ? "Retirer de ma liste" : "Ajouter à ma liste")}
        disabled={pending}
        onClick={() =>
          start(async () => {
            setError(await toggle(item));
          })
        }
        className={cn(
          "flex size-11 items-center justify-center rounded-card bg-bg/90 text-fg transition-[background-color,scale] duration-150 hover:bg-bg active:scale-[0.94] disabled:opacity-60",
          inList && "bg-accent text-accent-fg hover:bg-accent-hover",
          className,
        )}
      >
        {inList ? (
          <Check className="size-5" aria-hidden />
        ) : (
          <Plus className="size-5" aria-hidden />
        )}
      </button>
      {error ? (
        <span role="alert" className="sr-only">
          {error}
        </span>
      ) : null}
    </>
  );
}
