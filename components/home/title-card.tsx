"use client";

import Image from "next/image";
import { PlatformBadge } from "@/components/platform-badge";
import type { PlatformId } from "@/lib/platforms";
import { cn } from "@/lib/utils";

export interface TitleCardData {
  tmdbId: number;
  type: "movie" | "tv";
  title: string;
  year: number | null;
  posterPath: string | null;
  platforms: PlatformId[];
  available: boolean;
}

export function TitleCard({
  item,
  subscribed,
  onSelect,
}: {
  item: TitleCardData;
  subscribed: PlatformId[];
  onSelect: (item: TitleCardData) => void;
}) {
  const label = `${item.title}${item.year ? ` (${item.year})` : ""} — ${
    item.type === "movie" ? "Film" : "Série"
  }${item.platforms.length ? `, sur ${item.platforms.join(", ")}` : ", indisponible en abonnement"}`;
  return (
    <button
      type="button"
      onClick={() => onSelect(item)}
      disabled={item.platforms.length === 0}
      aria-label={label}
      className={cn(
        "group flex w-full flex-col text-left disabled:cursor-not-allowed",
        !item.available && "opacity-55 grayscale-[60%]",
      )}
    >
      <span className="relative block aspect-[2/3] w-full overflow-hidden rounded-card bg-surface-2 outline-2 outline-offset-2 outline-transparent transition-[outline-color] duration-150 group-hover:outline-accent">
        {item.posterPath ? (
          <Image
            src={`https://image.tmdb.org/t/p/w342${item.posterPath}`}
            alt=""
            fill
            sizes="(max-width: 640px) 45vw, (max-width: 1024px) 25vw, 180px"
            className="object-cover"
          />
        ) : (
          <span className="flex h-full items-end p-3 font-display text-3xl leading-[0.9] font-extrabold text-muted">
            {item.title}
          </span>
        )}
      </span>
      <span className="mt-2.5 line-clamp-2 leading-snug font-semibold">{item.title}</span>
      <span className="mt-0.5 text-sm text-muted">
        {item.type === "movie" ? "Film" : "Série"}
        {item.year ? `, ${item.year}` : ""}
      </span>
      {item.platforms.length > 0 ? (
        <span className="mt-1.5 flex flex-wrap gap-1">
          {item.platforms.map((p) => (
            <PlatformBadge key={p} id={p} dimmed={!subscribed.includes(p)} />
          ))}
        </span>
      ) : null}
    </button>
  );
}
