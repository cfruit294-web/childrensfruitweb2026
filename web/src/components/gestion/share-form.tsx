"use client";

import Link from "next/link";
import { useState } from "react";
import { saveSharing } from "@/app/gestion/formations/actions";
import { ActionForm } from "@/components/dons/action-form";
import { sharePoints, totalPoints } from "@/lib/quiz-check";
import { DIFFICULTIES, QUESTION_KINDS, type Question } from "@/lib/quiz-types";
import { plural } from "@/lib/video";

type Row = Pick<Question, "id" | "kind" | "body" | "difficulty" | "points" | "status"> & { rank: number; place: number };
type Props = { quiz: number; state: string; questions: Omit<Row, "rank" | "place">[]; places: [number, string][]; here: string };
/** Ordre, difficulté, points et place des questions. Après un enregistrement, le tableau repart des valeurs de la base ; le message reste. */
export const ShareForm = (p: Props) => <ActionForm action={saveSharing.bind(null, p.quiz)} submit="Enregistrer la répartition" className="form k-share"><ShareTable key={p.state} {...p} /></ActionForm>;
/** La part de la note se calcule pendant la saisie. */
function ShareTable({ quiz, state, questions, places, here }: Props) {
  const [rows, setRows] = useState<Row[]>(() => questions.map((u, i) => ({ ...u, rank: i + 1, place: quiz }))), [total, setTotal] = useState(String(totalPoints(questions))), [note, setNote] = useState("");
  const set = (id: number, o: Partial<Row>) => setRows((l) => l.map((r) => (r.id === id ? { ...r, ...o } : r))), staying = rows.filter((r) => r.place === quiz), sum = totalPoints(staying), going = rows.length - staying.length;
  function share(byDifficulty: boolean) {
    const out = sharePoints(Number(total), staying.map((r) => (byDifficulty ? r.difficulty : 1)));
    if (!out) return setNote(staying.length ? `Avec ${plural(staying.length, "question")}, choisissez un total entre ${staying.length} et ${20 * staying.length}.` : "Aucune question ne reste ici.");
    const points = new Map(staying.map((r, i) => [r.id, out[i]]));
    setRows((l) => l.map((r) => ({ ...r, points: points.get(r.id) ?? r.points }))); setNote("Points proposés. Relisez, puis enregistrez.");
  }
  return (
    <>
      <input type="hidden" name="state" value={state} />
      <div className="table" role="region" aria-label="Répartition des questions" tabIndex={0}><table>
        <thead><tr><th scope="col">Rang</th><th scope="col">Question</th><th scope="col">Difficulté</th><th scope="col">Points</th><th scope="col">Part de la note</th><th scope="col">Placée dans</th></tr></thead>
        <tbody>{rows.map((r, i) => <tr key={r.id}>
          <td><input type="number" name={`rank_${r.id}`} aria-label={`Rang de la question ${i + 1}`} min={1} max={999} required value={r.rank || ""} onChange={(e) => set(r.id, { rank: Number(e.target.value) })} /></td>
          <td><Link href={`${here}/questionnaires/${quiz}#qu-${r.id}`}>{r.body}</Link><small>{QUESTION_KINDS[r.kind]}{r.status === "draft" ? ", à valider" : ""}</small></td>
          <td><select name={`difficulty_${r.id}`} aria-label={`Difficulté de la question ${i + 1}`} value={r.difficulty} onChange={(e) => set(r.id, { difficulty: Number(e.target.value) as Row["difficulty"] })}>{Object.entries(DIFFICULTIES).map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select></td>
          <td><input type="number" name={`points_${r.id}`} aria-label={`Points de la question ${i + 1}`} min={1} max={20} required value={r.points || ""} onChange={(e) => set(r.id, { points: Number(e.target.value) })} /></td>
          <td>{r.place === quiz && sum ? `${Math.round((r.points / sum) * 100)} %` : "–"}</td>
          <td><select name={`place_${r.id}`} aria-label={`Questionnaire de la question ${i + 1}`} value={r.place} onChange={(e) => set(r.id, { place: Number(e.target.value) })}>{places.map(([id, t]) => <option key={id} value={id}>{t}</option>)}</select></td>
        </tr>)}</tbody></table></div>
      <p role="status"><strong>Total : {plural(sum, "point")}</strong>, pour {plural(staying.length, "question")}.{going > 0 && ` ${plural(going, "question")} à déplacer.`}</p>
      <div className="k-total"><label>Partager ce total de points<input type="number" min={1} max={4000} value={total} onChange={(e) => setTotal(e.target.value)} /></label>
        <button type="button" className="btn btn-outline btn-sm" onClick={() => share(false)}>À parts égales</button><button type="button" className="btn btn-outline btn-sm" onClick={() => share(true)}>Selon la difficulté</button></div>
      {note && <p className="meta" role="status">{note}</p>}
    </>
  );
}
