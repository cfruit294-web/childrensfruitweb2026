import { speak, type Lang } from "@/lib/learn-text";

export type Answer = { percent?: number; done?: boolean; lesson?: boolean; course?: boolean; seen?: number[]; erreur?: string };
export const post = async (body: object): Promise<Answer> => {
  const r = await fetch("/api/formations/progression", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), keepalive: true });
  return r.json();
};
export const lost = (lang: Lang) => speak(lang)("Connexion interrompue. Votre progression sera envoyée dès son retour.", "Connection lost. Your progress will be sent as soon as it returns.");

const EVERY = 20;
type Watched = { resource: number; seconds: number; lang: Lang; already: boolean; onPercent: (n: number) => void; onDone: () => void; onError: (s: string) => void };
/** Suivi d'une vidéo, YouTube ou MP4 : le navigateur annonce le temps passé, page visible ; le serveur décide si elle est vue. */
export function trackVideo({ resource, seconds, lang, already, onPercent, onDone, onError }: Watched) {
  let time = 0, spent = 0, since = 0, sent = Date.now(), busy = false, again = false, begun = false, playing = false, over = already;
  const count = () => { if (since) { const now = Date.now(); spent += (now - since) / 1000; since = now; } };
  const report = async (force = false) => {
    count();
    if (busy && !force) { again = true; return; }
    if (begun && spent < 1) return;
    begun = true;
    const part = Math.round(spent);
    busy = true; spent = 0; sent = Date.now();
    try {
      const r = await post({ ressource: resource, secondes: part, position: Math.round(time) });
      if (r.erreur) return onError(r.erreur);
      onError("");
      if (r.percent !== undefined) onPercent(r.percent);
      if (r.done && !over) { over = true; onDone(); }
    } catch { spent += part; onError(lost(lang)); } finally { busy = false; if (again) { again = false; report(); } }
  };
  // Le temps ne compte pas si l'étudiant regarde un autre onglet.
  const clock = () => { if (playing && !document.hidden) since ||= Date.now(); else { count(); since = 0; } };
  const leave = () => { if (begun) report(true); };
  document.addEventListener("visibilitychange", clock);
  addEventListener("pagehide", leave);
  return {
    at(t: number) { if (Number.isFinite(t)) time = t; if (since && Date.now() - sent > EVERY * 1000) report(); },
    /** Le serveur compte à partir du premier signal de lecture. */
    play() { playing = true; clock(); if (!begun) report(); },
    /** wait : la vidéo charge, sans vraie pause. */
    pause(wait = false) { const was = playing; playing = false; clock(); if (was && !wait) report(); },
    end() { time = seconds; this.pause(); },
    stop() { document.removeEventListener("visibilitychange", clock); removeEventListener("pagehide", leave); playing = false; clock(); leave(); },
  };
}
