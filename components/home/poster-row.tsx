"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import type { PlatformId } from "@/lib/platforms";
import { TitleCard, type TitleCardData } from "./title-card";
import { useTitlePicker } from "./use-title-picker";
import { WatchlistButton } from "./watchlist-button";

/** Rangée d'affiches à défilement horizontal (Ma liste, Pour toi…). */
export function PosterRow({
  id,
  title,
  items,
  subscribed,
  empty,
}: {
  id: string;
  title: string;
  items: TitleCardData[];
  subscribed: PlatformId[];
  /** Contenu affiché si la rangée est vide (sinon elle est masquée). */
  empty?: ReactNode;
}) {
  const scroller = useRef<HTMLUListElement>(null);
  const { select, overlays, error } = useTitlePicker(subscribed);

  // Flèches seulement si la rangée dépasse de l'écran.
  const [overflows, setOverflows] = useState(false);
  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setOverflows(el.scrollWidth > el.clientWidth + 1));
    ro.observe(el);
    return () => ro.disconnect();
  }, [items.length]);

  if (items.length === 0 && !empty) return null;

  const scrollBy = (dir: 1 | -1) =>
    scroller.current?.scrollBy({
      left: dir * scroller.current.clientWidth * 0.85,
      behavior: "smooth",
    });

  const arrows = [
    { dir: -1, label: "gauche", Icon: ChevronLeft },
    { dir: 1, label: "droite", Icon: ChevronRight },
  ] as const;

  return (
    <section aria-labelledby={id} className="mt-12">
      <div className="flex min-h-11 items-center justify-between gap-4">
        <h2 id={id} className="text-3xl">
          {title}
        </h2>
        {overflows ? (
          <div className="hidden gap-1 md:flex">
            {arrows.map(({ dir, label, Icon }) => (
              <Button
                key={dir}
                variant="ghost"
                size="icon"
                onClick={() => scrollBy(dir)}
                aria-label={`Faire défiler « ${title} » vers la ${label}`}
              >
                <Icon className="size-5!" aria-hidden />
              </Button>
            ))}
          </div>
        ) : null}
      </div>
      {error ? (
        <p role="alert" className="mt-2 text-sm text-danger">
          {error}
        </p>
      ) : null}
      {items.length === 0 ? (
        <div className="mt-3 text-muted">{empty}</div>
      ) : (
        <ul
          ref={scroller}
          className="scrollbar-none -mx-4 mt-3 flex snap-x snap-proximity scroll-px-4 gap-4 overflow-x-auto scroll-smooth px-4 pb-2 md:-mx-8 md:scroll-px-8 md:gap-5 md:px-8"
        >
          {items.map((item) => (
            <li
              key={`${item.type}-${item.tmdbId}`}
              className="relative w-36 shrink-0 snap-start md:w-44"
            >
              <TitleCard item={item} subscribed={subscribed} onSelect={select} />
              <WatchlistButton item={item} className="absolute top-1.5 right-1.5" />
            </li>
          ))}
        </ul>
      )}
      {overlays}
    </section>
  );
}
