"use client";

import { useSyncExternalStore } from "react";

const subscribe = () => () => {};
const client = () => true;
const server = () => false;

// Use the server value during hydration, then enable browser-only UI.
export function useHydrated() {
  return useSyncExternalStore(subscribe, client, server);
}
