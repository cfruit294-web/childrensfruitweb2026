"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { reply, speak, type Lang } from "@/lib/learn-text";
import { post, trackVideo } from "./tracker";

const ORIGIN = "https://www.youtube-nocookie.com";
/** Signale l'ouverture de la leçon. Au clic seulement : un lien préchargé ne compte pas. */
export function LessonStart({ lesson }: { lesson: number }) {
  useEffect(() => { post({ lecon: lesson }).catch(() => undefined); }, [lesson]);
  return null;
}

type Props = { resource: number; title: string; seconds: number; start: number; percent: number; goal: number; done: boolean; lang?: Lang };
function useWatched({ seconds, start, percent: first, done: already }: Props) {
  const router = useRouter(), [percent, onPercent] = useState(first), [done, setDone] = useState(already), [error, onError] = useState("");
  // Fixé à l'ouverture : l'adresse du lecteur ne change pas pendant la lecture.
  const [from] = useState(start > 5 && start < seconds - 10 ? start : 0), [begun] = useState(already);
  return { percent, done, error, from, begun, onPercent, onError, setDone, router };
}
const Status = ({ error, done, percent, goal, lang }: { error: string; done: boolean; percent: number; goal: number; lang: Lang }) => {
  const say = speak(lang);
  return <p className="meta" role="status">{error ? reply(lang, error) : done ? say("Vidéo vue.", "Video watched.") : say(`Vu : ${percent} %. Il faut en regarder ${goal} %.`, `Watched: ${percent}%. You need to watch ${goal}%.`)}</p>;
};

export function LessonVideo({ video, ...p }: Props & { video: string }) {
  const { resource, title, seconds, goal, lang = "fr" } = p, frame = useRef<HTMLIFrameElement>(null);
  const { percent, done, error, from, begun, onPercent, onError, setDone, router } = useWatched(p);
  useEffect(() => {
    let heard = false;
    const t = trackVideo({ resource, seconds, lang, already: begun, onPercent, onError, onDone: () => { setDone(true); router.refresh(); } });
    const onMessage = (e: MessageEvent) => {
      if (e.origin !== ORIGIN || e.source !== frame.current?.contentWindow || typeof e.data !== "string") return;
      let info;
      try { info = JSON.parse(e.data).info; } catch { return; }
      heard = true;
      if (!info || typeof info !== "object") return;
      t.at(info.currentTime);
      if (info.playerState === 1) t.play();
      else if (info.playerState === 0) t.end();
      else if (typeof info.playerState === "number") t.pause(info.playerState === 3);
    };
    const hello = setInterval(() => heard ? clearInterval(hello) : frame.current?.contentWindow?.postMessage(JSON.stringify({ id: 1, channel: "widget", event: "listening" }), ORIGIN), 500);
    addEventListener("message", onMessage);
    return () => { clearInterval(hello); removeEventListener("message", onMessage); t.stop(); };
  }, [resource, seconds, begun, router, lang, onPercent, onError, setDone]);

  const params = new URLSearchParams({ rel: "0", enablejsapi: "1", playsinline: "1", hl: lang, ...(from && { start: String(from) }) });
  return (
    <div>
      <div className="player"><iframe ref={frame} src={`${ORIGIN}/embed/${video}?${params}`} title={title} allow="accelerometer; autoplay; encrypted-media; gyroscope; picture-in-picture; fullscreen" allowFullScreen /></div>
      <Status {...{ error, done, percent, goal, lang }} />
    </div>
  );
}

/** Vidéo MP4 du site : même suivi, avec le lecteur du navigateur. */
export function LessonMovie({ poster, ...p }: Props & { poster: boolean }) {
  const { resource, title, seconds, goal, lang = "fr" } = p, player = useRef<HTMLVideoElement>(null), src = `/api/formations/fichier/${resource}`;
  const { percent, done, error, from, begun, onPercent, onError, setDone, router } = useWatched(p);
  useEffect(() => {
    const v = player.current!, t = trackVideo({ resource, seconds, lang, already: begun, onPercent, onError, onDone: () => { setDone(true); router.refresh(); } });
    let place = from, retried = 0;
    const on: Record<string, () => void> = {
      loadedmetadata: () => { if (place) v.currentTime = place; },
      timeupdate: () => { if (v.currentTime) place = v.currentTime; t.at(v.currentTime); },
      playing: () => t.play(), waiting: () => t.pause(true), pause: () => t.pause(), ended: () => t.end(),
      // L'adresse du fichier expire après quelques heures : on en redemande une, au même endroit.
      error: () => {
        t.pause();
        if (Date.now() - retried < 60_000) return onError(speak(lang)("La vidéo ne se charge pas. Vérifiez votre connexion, puis rechargez la page.", "The video does not load. Check your connection, then reload the page."));
        const again = retried > 0 || v.currentTime > 0;
        retried = Date.now(); v.src = `${src}?reprise=${retried}`; v.load();
        if (again) v.play().catch(() => undefined);
      },
    };
    for (const [k, f] of Object.entries(on)) v.addEventListener(k, f);
    // La vidéo a pu charger avant ce code.
    if (v.readyState >= 1) on.loadedmetadata();
    if (v.error) on.error();
    return () => { for (const [k, f] of Object.entries(on)) v.removeEventListener(k, f); t.stop(); };
  }, [resource, seconds, begun, router, lang, src, from, onPercent, onError, setDone]);
  return (
    <div>
      <div className="player"><video ref={player} src={src} poster={poster ? `${src}?miniature` : undefined} aria-label={title} controls controlsList="nodownload" playsInline preload="metadata" /></div>
      <Status {...{ error, done, percent, goal, lang }} />
    </div>
  );
}
