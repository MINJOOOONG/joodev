"use client";

import { useHydrated } from "@/hooks/use-hydrated";
import { useEffect, useSyncExternalStore } from "react";

const SOUND_URL = "/sounds/민쥬쓰코딩쏭.mp3";
const VOLUME = 0.3;
const STORAGE_KEY = "musicEnabled";
// Browsers count these as permission to play sound; scrolling and hovering do not.
const GESTURES = ["pointerdown", "pointerup", "click", "keydown"] as const;

/** Marks the on/off button, whose own click decides what happens. */
export const MUSIC_TOGGLE_ATTRIBUTE = "data-music-toggle";

// One shared player, so the song continues from the intro into the blog.
let audio: HTMLAudioElement | null = null;
let users = 0;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((listener) => listener());

function getAudio() {
  if (!audio) {
    audio = new Audio(SOUND_URL);
    audio.loop = true;
    audio.volume = VOLUME;
    for (const event of ["play", "pause", "error"]) audio.addEventListener(event, notify);
  }
  return audio;
}

function wantsMusic() {
  try {
    return localStorage.getItem(STORAGE_KEY) !== "false";
  } catch {
    return true;
  }
}

function savePreference(enabled: boolean) {
  try {
    localStorage.setItem(STORAGE_KEY, String(enabled));
  } catch {
    // Playback still works when browser storage is unavailable.
  }
}

function stopWaiting() {
  for (const event of GESTURES) document.removeEventListener(event, onGesture, true);
}

function onGesture(event: Event) {
  if (event.target instanceof Element && event.target.closest(`[${MUSIC_TOGGLE_ATTRIBUTE}]`)) return;
  void getAudio().play().then(stopWaiting, () => {});
}

/** Plays immediately where the browser allows it, otherwise on the first click or key press. */
function start() {
  if (!wantsMusic() || !getAudio().paused) return;
  for (const event of GESTURES) document.addEventListener(event, onGesture, true);
  void getAudio().play().then(stopWaiting, () => {});
}

async function toggle() {
  const player = getAudio();
  stopWaiting();
  if (!player.paused) {
    player.pause();
    savePreference(false);
    return;
  }
  savePreference(true);
  await player.play().catch(() => {});
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export function useMusic() {
  const ready = useHydrated();
  const playing = useSyncExternalStore(subscribe, () => Boolean(audio && !audio.paused), () => false);

  useEffect(() => {
    users += 1;
    start();
    return () => {
      users -= 1;
      // The next page mounts its own button during navigation; stop only if none did.
      setTimeout(() => {
        if (users > 0) return;
        stopWaiting();
        audio?.pause();
      }, 0);
    };
  }, []);

  return { playing, toggle, ready };
}
