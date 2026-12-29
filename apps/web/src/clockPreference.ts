import { useSyncExternalStore } from "react";

const KEY = "chatter.twelveHourClock";

function load(fallback = false) {
  try {
    return localStorage.getItem(KEY) === "true";
  } catch (error) {
    console.warn("Could not load time format preference", error);
    return fallback;
  }
}

let twelveHour = typeof window !== "undefined" ? load() : false;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((listener) => listener());

function onStorage(event: StorageEvent) {
  if (event.key !== KEY && event.key !== null) return;
  twelveHour = event.key === KEY && event.newValue === "true";
  notify();
}

function subscribe(listener: () => void) {
  if (listeners.size === 0) {
    window.addEventListener("storage", onStorage);
    twelveHour = load(twelveHour);
  }
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) window.removeEventListener("storage", onStorage);
  };
}

export function useTwelveHourClock() {
  return useSyncExternalStore(
    subscribe,
    () => twelveHour,
    () => false,
  );
}

export function setTwelveHourClock(value: boolean) {
  twelveHour = value;
  try {
    localStorage.setItem(KEY, String(value));
  } catch (error) {
    console.warn("Could not save time format preference", error);
  }
  notify();
}
