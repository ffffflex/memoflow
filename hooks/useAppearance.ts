"use client";

import { useCallback, useMemo, useSyncExternalStore } from "react";
import { readAppearance, type Appearance } from "@/lib/appearance";

const eventName = "flexflow:appearance";

function subscribe(listener: () => void) {
  window.addEventListener("storage", listener);
  window.addEventListener(eventName, listener);
  return () => {
    window.removeEventListener("storage", listener);
    window.removeEventListener(eventName, listener);
  };
}

const serverSnapshot = () => "";
const memory = new Map<string, string>();
const darkQuery = "(prefers-color-scheme: dark)";

function subscribeToSystem(listener: () => void) {
  const query = window.matchMedia(darkQuery);
  query.addEventListener("change", listener);
  return () => query.removeEventListener("change", listener);
}

const systemIsDark = () => window.matchMedia(darkQuery).matches;
const serverIsDark = () => false;

export default function useAppearance(userId?: string) {
  const key = userId ? `flexflow:appearance:v1:${userId}` : "";
  const snapshot = useCallback(() => {
    if (!key) return "";
    try {
      return localStorage.getItem(key) ?? "";
    } catch {
      return memory.get(key) ?? "";
    }
  }, [key]);
  const value = useSyncExternalStore(subscribe, snapshot, serverSnapshot);
  const appearance = useMemo(() => readAppearance(value), [value]);
  const systemDark = useSyncExternalStore(subscribeToSystem, systemIsDark, serverIsDark);

  function updateAppearance(next: Appearance) {
    if (!key) return;
    const serialized = JSON.stringify(next);
    try {
      localStorage.setItem(key, serialized);
    } catch {
      memory.set(key, serialized);
    }
    window.dispatchEvent(new Event(eventName));
  }

  return { appearance, updateAppearance, systemDark };
}
