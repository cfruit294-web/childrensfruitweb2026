"use client";

import { useEffect, useEffectEvent, useRef, useState } from "react";
import { handIn, keepAnswer } from "@/app/[lang]/(site)/formations/actions";
import { ActionForm } from "@/components/dons/action-form";
import type { PaperLine } from "@/lib/attempts";
import { clock } from "@/lib/course-types";
import { reply, speak, type Lang } from "@/lib/learn-text";
import { isWritten, MAX_WRITTEN } from "@/lib/quiz-types";

type Line = Pick<PaperLine, "position" | "kind" | "points" | "question" | "answer">;
const typed = (l: Line) => l.kind === "short" || isWritten(l.kind);
/** Chaque réponse est enregistrée au passage. Sans connexion, elle attend ici et repart seule. seconds : temps restant, donné par le serveur. */
export function QuizPaper({ attempt, lines, seconds, lang }: { attempt: number; lines: Line[]; seconds: number | null; lang: Lang }) {
  const say = speak(lang);
  const [note, setNote] = useState(""), [left, setLeft] = useState(seconds), [alarm, setAlarm] = useState("");
  const waiting = useRef(new Map<number, unknown>()), busy = useRef(false), closing = useRef(false), mark = useRef<HTMLParagraphElement>(null);
  async function flush() {
    if (busy.current || closing.current || !waiting.current.size) return;
    busy.current = true;
    try {
      for (const [position, value] of [...waiting.current]) {
        const r = await keepAnswer(attempt, position, value);
        if (r.error) return setNote(reply(lang, r.error));
        if (waiting.current.get(position) === value) waiting.current.delete(position);
      }
      setNote(waiting.current.size ? "" : say("Réponses enregistrées.", "Answers saved."));
    } catch { setNote(say("Connexion interrompue. Gardez cette page ouverte : vos réponses partiront dès son retour.", "Connection lost. Keep this page open: your answers will be sent as soon as it returns.")); } finally { busy.current = false; }
  }
  function keep(l: Line, box: HTMLFieldSetElement, now: boolean) {
    const on = [...box.querySelectorAll<HTMLInputElement>("input:checked")].map((i) => i.value);
    waiting.current.set(l.position, typed(l) ? box.querySelector<HTMLInputElement | HTMLTextAreaElement>("input[type=text], textarea")!.value : l.kind === "multiple" ? on : on[0] ?? null);
    if (now) flush();
  }
  async function give(fd: FormData) {
    const r = await handIn(attempt, fd);
    if (r.error) return r;
    waiting.current.clear();
    return { ...r, go: location.pathname };
  }
  /** Fin du temps : la copie part seule. Sans connexion, on réessaie ; le serveur garde de toute façon ce qu'il a reçu. */
  const close = useEffectEvent(async () => {
    const form = mark.current?.closest("form");
    if (closing.current || !form) return;
    closing.current = true;
    try { await give(new FormData(form)); waiting.current.clear(); location.reload(); } catch { setAlarm(say("Temps écoulé. Connexion interrompue : votre copie partira dès son retour.", "Time is up. Connection lost: your paper will be sent as soon as it returns.")); closing.current = false; }
  });
  const again = useEffectEvent(flush);
  useEffect(() => {
    const save = setInterval(() => again(), 8000), online = () => { again(); }, leave = (e: BeforeUnloadEvent) => { if (waiting.current.size) e.preventDefault(); };
    addEventListener("online", online); addEventListener("beforeunload", leave);
    return () => { clearInterval(save); removeEventListener("online", online); removeEventListener("beforeunload", leave); };
  }, []);
  useEffect(() => {
    if (seconds === null) return;
    const end = Date.now() + seconds * 1000;
    let last = seconds, tries = 0;
    const tick = setInterval(() => {
      const s = Math.max(0, Math.ceil((end - Date.now()) / 1000));
      setLeft(s);
      for (const [limit, text] of [[300, speak(lang)("Il reste 5 minutes.", "5 minutes left.")], [60, speak(lang)("Il reste 1 minute.", "1 minute left.")]] as const) if (last > limit && s <= limit) setAlarm(text);
      last = s;
      if (s === 0 && tries++ % 5 === 0) { setAlarm(speak(lang)("Temps écoulé. Votre copie est rendue.", "Time is up. Your paper is being handed in.")); close(); }
    }, 1000);
    return () => clearInterval(tick);
  }, [seconds, lang]);
  return (
    <>
      {left !== null && <div className={`f-clock${left <= 300 ? " f-soon" : ""}`}><span>{say("Temps restant", "Time left")}</span><strong role="timer">{clock(left)}</strong><span role="alert">{alarm}</span></div>}
      <ActionForm action={give} submit={say("Rendre mes réponses", "Hand in my answers")} lang={lang} className="f-quiz" confirm={say("Rendre vos réponses ? Vous ne pourrez plus les changer.", "Hand in your answers? You will not be able to change them.")}>
        {lines.map((l) => (
          <fieldset key={l.position} className="panel" onChange={(e) => keep(l, e.currentTarget, !typed(l))} onBlur={() => { if (typed(l)) flush(); }}>
            <legend>{l.position}. {l.question.body}</legend><input type="hidden" name="p" value={l.position} />
            {l.points > 1 && <p className="meta">{l.points} points</p>}
            {l.kind === "multiple" && <><p className="meta">{say("Plusieurs réponses sont possibles.", "More than one answer is possible.")}</p><input type="hidden" name={`m${l.position}`} value="1" /></>}
            {isWritten(l.kind) ? <label>{say("Votre réponse, lue par une personne", "Your answer, read by a person")}<textarea name={`q${l.position}`} rows={8} maxLength={MAX_WRITTEN} defaultValue={typeof l.answer === "string" ? l.answer : ""} /></label>
              : l.kind === "short" ? <label>{say("Votre réponse", "Your answer")}<input type="text" name={`q${l.position}`} maxLength={200} autoComplete="off" defaultValue={typeof l.answer === "string" ? l.answer : ""} /></label>
              : l.question.choices.map((c) => <label key={c.id} className="check"><input type={l.kind === "multiple" ? "checkbox" : "radio"} name={`q${l.position}`} value={c.id} defaultChecked={[l.answer].flat().includes(c.id)} /><span>{c.text}</span></label>)}
          </fieldset>))}
        <p className="meta" role="status" ref={mark}>{note}</p>
      </ActionForm>
    </>
  );
}
