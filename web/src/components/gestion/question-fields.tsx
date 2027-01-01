"use client";

import { useEffect, useRef, useState } from "react";
import { DIFFICULTIES, isWritten, kindsFor, MAX_CHOICES, QUESTION_KINDS, type Question, type QuestionKind } from "@/lib/quiz-types";

/** Champs d'une question. Les réponses demandées suivent le type choisi. */
export function QuestionFields({ question: u, exam = false, english = false }: { question?: Question; exam?: boolean; english?: boolean }) {
  const first = u?.kind ?? "single", [kind, setKind] = useState<QuestionKind>(first), type = useRef<HTMLSelectElement>(null);
  useEffect(() => {
    const form = type.current?.form, back = () => setKind(first);
    form?.addEventListener("reset", back);
    return () => form?.removeEventListener("reset", back);
  }, [first]);
  const good = (id: string) => u?.kind === kind && [u.answer].flat().includes(id), many = kind === "multiple";
  return (
    <>
      <label>Type<select ref={type} name="kind" defaultValue={first} onChange={(e) => setKind(e.target.value as QuestionKind)}>{kindsFor(exam).map((k) => <option key={k} value={k}>{QUESTION_KINDS[k]}</option>)}</select></label>
      <label>Question<textarea name="body" rows={2} required maxLength={1000} defaultValue={u?.body} /></label>
      {isWritten(kind) ? <p className="meta">L&apos;étudiant rédige sa réponse. Une personne de l&apos;équipe la corrige et donne les points.</p>
        : kind === "short" ? <label>Réponses acceptées, une par ligne<textarea name="accepted" rows={3} required maxLength={1000} defaultValue={u?.kind === "short" ? [u.answer].flat().join("\n") : ""} /><small>Les majuscules et les accents ne comptent pas.</small></label>
        : kind === "boolean" ? <fieldset key="boolean" className="k-choices"><legend>Bonne réponse</legend>{(english ? [["a", "True"], ["b", "False"]] : [["a", "Vrai"], ["b", "Faux"]]).map(([id, text]) => <label key={id} className="check"><input type="radio" name="right" value={id} required defaultChecked={good(id)} /><span>{text}</span></label>)}</fieldset>
        : <fieldset key={kind} className="k-choices"><legend>{many ? "Choix : cochez toutes les bonnes réponses" : "Choix : cochez la bonne réponse"}</legend>
          {Array.from({ length: MAX_CHOICES }, (_, i) => { const id = "abcdef"[i]; return <div key={id}><input type={many ? "checkbox" : "radio"} name={many ? `right_${id}` : "right"} value={many ? "on" : id} aria-label={`Le choix ${i + 1} est juste`} defaultChecked={good(id)} />
            <input type="text" name={`choice_${i}`} aria-label={`Choix ${i + 1}`} placeholder={`Choix ${i + 1}${i > 1 ? " (facultatif)" : ""}`} required={i < 2} maxLength={300} defaultValue={u && u.kind !== "boolean" ? u.choices.find((c) => c.id === id)?.text : ""} /></div>; })}</fieldset>}
      <label>{isWritten(kind) ? "Éléments attendus" : "Explication (facultative)"}<textarea name="explanation" rows={isWritten(kind) ? 4 : 2} required={isWritten(kind)} maxLength={1000} defaultValue={u?.explanation} /><small>{isWritten(kind) ? "Ils guident le correcteur. L'étudiant les lit après avoir réussi." : "L'étudiant la lit après avoir réussi."}</small></label>
      <div className="two"><label>Difficulté<select name="difficulty" defaultValue={u?.difficulty ?? 1}>{Object.entries(DIFFICULTIES).map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select></label>
        <label>Points<input type="number" name="points" min={1} max={20} required defaultValue={u?.points ?? 1} /></label></div>
    </>
  );
}
