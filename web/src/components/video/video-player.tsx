"use client";

import { speak } from "@/lib/lang";
import { useLang } from "@/components/lang";
import { useEffect, useRef, useState } from "react";
import { Icon } from "@/components/video/icon";
import { canResume, saveProgress, useLibrary } from "@/lib/library";

const ORIGIN = "https://www.youtube-nocookie.com";
const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

const send = (frame: HTMLIFrameElement | null, message: object) =>
  frame?.contentWindow?.postMessage(JSON.stringify({ id: 1, channel: "widget", ...message }), ORIGIN);

/** Lecteur YouTube. Il signale l'avancement par messages, sans charger de script externe. */
export function VideoPlayer({ id, title, embeddable, seconds }: { id: string; title: string; embeddable: boolean; seconds: number }) {
  const lang = useLang(), say = speak(lang);
  const frame = useRef<HTMLIFrameElement>(null);
  const asked = useRef(false);
  const [ready, setReady] = useState(false);
  const [started, setStarted] = useState(false);
  const entry = useLibrary()?.history.find((h) => h.id === id);

  useEffect(() => {
    if (!embeddable) return;
    let time = 0, duration = seconds, saved = -1, answered = false, played = false;
    const store = () => {
      if (!played || time < 1 || Math.abs(time - saved) < 1) return;
      saved = time;
      saveProgress(id, time, duration);
    };
    const onMessage = (e: MessageEvent) => {
      if (e.origin !== ORIGIN || e.source !== frame.current?.contentWindow || typeof e.data !== "string") return;
      let info;
      try { info = JSON.parse(e.data).info; } catch { return; }
      if (!answered) setReady(true);
      answered = true;
      if (!info || typeof info !== "object") return;
      if (Number.isFinite(info.duration) && info.duration > 0) duration = info.duration;
      if (Number.isFinite(info.currentTime)) time = info.currentTime;
      if (info.playerState === 1) {
        played = true;
        setStarted(true);
      }
      // En pause ou terminé : on enregistre tout de suite, sinon toutes les 5 secondes.
      if (info.playerState === 0 || info.playerState === 2 || Math.abs(time - saved) >= 5) store();
    };
    addEventListener("message", onMessage);
    addEventListener("pagehide", store);
    const hello = setInterval(() => {
      if (answered) return clearInterval(hello);
      send(frame.current, { event: "listening" });
    }, 500);
    return () => {
      clearInterval(hello);
      removeEventListener("message", onMessage);
      removeEventListener("pagehide", store);
      store();
    };
  }, [id, embeddable, seconds]);

  // Arrivée par un clic sur le site : la lecture commence toute seule, sauf si une reprise est proposée.
  const resumable = Boolean(entry && canResume(entry));
  useEffect(() => {
    if (ready && !resumable && !asked.current && navigator.userActivation?.hasBeenActive) {
      asked.current = true;
      send(frame.current, { event: "command", func: "playVideo", args: [] });
    }
  }, [ready, resumable]);

  function resumeAt(time: number) {
    send(frame.current, { event: "command", func: "seekTo", args: [time, true] });
    send(frame.current, { event: "command", func: "playVideo", args: [] });
  }

  if (!embeddable) {
    return (
      <div className="player player-off">
        <p>{say("Cette vidéo se regarde uniquement sur YouTube.", "This video can only be watched on YouTube.")}</p>
        <a className="btn btn-orange" href={`https://www.youtube.com/watch?v=${id}`} target="_blank" rel="noopener noreferrer" onClick={() => saveProgress(id, 0, seconds)}>{say("Regarder sur YouTube", "Watch on YouTube")}</a>
      </div>
    );
  }
  const params = new URLSearchParams({ rel: "0", enablejsapi: "1", playsinline: "1", hl: lang });
  return (
    <div className="player">
      <iframe
        ref={frame}
        src={`${ORIGIN}/embed/${id}?${params}`}
        title={title}
        allow="accelerometer; autoplay; encrypted-media; gyroscope; picture-in-picture; fullscreen"
        allowFullScreen
      />
      {entry && resumable && ready && !started && (
        <button type="button" className="btn btn-orange resume" onClick={() => resumeAt(entry.time)}><Icon name="play" />{say("Reprendre à", "Resume at")} {clock(entry.time)}</button>
      )}
    </div>
  );
}
