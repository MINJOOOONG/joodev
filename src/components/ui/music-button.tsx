"use client";

import { MUSIC_TOGGLE_ATTRIBUTE, useMusic } from "@/hooks/use-music";
import { cn } from "@/lib/utils";

export default function MusicButton() {
  const { playing, toggle, ready } = useMusic();
  const label = playing ? "배경음악 끄기" : "배경음악 켜기";

  return (
    <button
      type="button"
      onClick={() => void toggle()}
      disabled={!ready}
      aria-label={label}
      title={label}
      {...{ [MUSIC_TOGGLE_ATTRIBUTE]: "" }}
      className={cn(
        "flex h-9 w-9 items-center justify-center rounded-lg transition-colors duration-200 disabled:opacity-50",
        playing ? "bg-accent-purple/10 text-accent-purple" : "text-content-3 hover:bg-surface-raised/80 hover:text-heading"
      )}
    >
      <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 18V5l12-2v13M9 18a3 3 0 11-6 0 3 3 0 016 0zm12-2a3 3 0 11-6 0 3 3 0 016 0z" />
        {!playing && <path strokeLinecap="round" strokeWidth={2} d="M3 3l18 18" />}
      </svg>
    </button>
  );
}
