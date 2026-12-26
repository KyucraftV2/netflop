"use client";

import { FlopLoader } from "@/components/logo";
import { PLATFORMS, type PlatformId } from "@/lib/platforms";

export function OpeningOverlay({ title, platform }: { title: string; platform: PlatformId }) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="voile safe-px fixed inset-0 z-50 flex flex-col justify-center gap-8 bg-bg text-fg"
    >
      <div className="mx-auto w-full max-w-4xl">
        <FlopLoader className="-ml-4 h-20" />
        <p className="mt-6 font-display text-5xl leading-none font-extrabold text-balance md:text-7xl">
          Ouverture de « {title} » sur {PLATFORMS[platform].name}…
        </p>
      </div>
    </div>
  );
}
