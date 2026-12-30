"use client";

import { useSyncExternalStore } from "react";
import { toast } from "@/components/toaster";

/** Favoris, historique et séries suivies : enregistrés dans ce navigateur, jamais envoyés au site. */
export type HistoryEntry = { id: string; at: number; time: number; duration: number };
export type Library = {
  favorites: string[];
  history: HistoryEntry[];
  /** Série suivie : date du dernier épisode déjà vu dans la liste. */
  following: Record<string, string>;
  sidebar: "auto" | "mini" | "full";
};

const KEY = "cfruit-webtv";
const EMPTY: Library = { favorites: [], history: [], following: {}, sidebar: "auto" };
let current: Library | undefined;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((l) => l());

function parse(raw: string | null): Library {
  try {
    const x = JSON.parse(raw ?? "{}");
    return {
      favorites: Array.isArray(x.favorites) ? x.favorites.filter((f: unknown) => typeof f === "string") : [],
      history: Array.isArray(x.history) ? x.history.filter((h: HistoryEntry) => typeof h?.id === "string" && Number.isFinite(h.time) && Number.isFinite(h.duration)) : [],
      following: x.following && typeof x.following === "object" ? x.following : {},
      sidebar: x.sidebar === "mini" || x.sidebar === "full" ? x.sidebar : "auto",
    };
  } catch {
    return EMPTY;
  }
}

function read(): Library {
  if (!current) {
    try {
      current = parse(localStorage.getItem(KEY));
    } catch {
      current = EMPTY;
    }
  }
  return current;
}

/** Ne change l'affichage que si l'enregistrement a réussi. */
function save(change: (lib: Library) => Partial<Library>): boolean {
  try {
    const latest = parse(localStorage.getItem(KEY));
    const next = { ...latest, ...change(latest) };
    localStorage.setItem(KEY, JSON.stringify(next));
    current = next;
    notify();
    return true;
  } catch {
    return false;
  }
}

function onStorage(e: StorageEvent) {
  if (e.key !== KEY && e.key !== null) return;
  current = undefined;
  notify();
}
function subscribe(listener: () => void) {
  if (!listeners.size) addEventListener("storage", onStorage);
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
    if (!listeners.size) removeEventListener("storage", onStorage);
  };
}

/** `null` tant que le navigateur n'a pas pris la main. */
export const useLibrary = () => useSyncExternalStore<Library | null>(subscribe, read, () => null);

const FAILED = "Enregistrement impossible dans ce navigateur";

export function toggleFavorite(id: string) {
  const had = read().favorites.includes(id);
  const ok = save((l) => ({ favorites: had ? l.favorites.filter((f) => f !== id) : [id, ...l.favorites.filter((f) => f !== id)] }));
  toast(!ok ? FAILED : had ? "Retirée des favoris" : "Ajoutée aux favoris");
}

export function toggleFollow(id: string, latest: string) {
  const had = id in read().following;
  const ok = save((l) => {
    const following = { ...l.following };
    if (had) delete following[id];
    else following[id] = latest;
    return { following };
  });
  toast(!ok ? FAILED : had ? "Vous ne suivez plus cette série" : "Série suivie : retrouvez-la dans Mes abonnements");
}

export function markSeriesSeen(id: string, latest: string) {
  const seen = read().following[id];
  if (seen !== undefined && seen < latest) save((l) => ({ following: { ...l.following, [id]: latest } }));
}

export const saveProgress = (id: string, time: number, duration: number) =>
  save((l) => ({ history: [{ id, at: Date.now(), time: Math.floor(time), duration: Math.floor(duration) }, ...l.history.filter((h) => h.id !== id)].slice(0, 200) }));

export const removeFromHistory = (id: string) => save((l) => ({ history: l.history.filter((h) => h.id !== id) }));
export const clearHistory = () => toast(save(() => ({ history: [] })) ? "Historique effacé" : FAILED);
export const setSidebar = (sidebar: Library["sidebar"]) => save(() => ({ sidebar }));

export const isFinished = (h: HistoryEntry) => h.duration > 0 && h.time / h.duration > 0.94;
export const canResume = (h: HistoryEntry) => h.time > 15 && !isFinished(h);
