import { normalize, plural } from "@/lib/video";
import { plainAnswer, type Question, type Quiz } from "@/lib/quiz-types";

export type Notice = { question?: number; text: string };
const ALL = /^(toutes? (les|ces) (reponses?|propositions?|choix)|(aucune|aucun) (des|de ces) |all (of )?(the|these) |none of (the|these) )/;
export const totalPoints = (list: Pick<Question, "points">[]) => list.reduce((n, u) => n + u.points, 0);

/** Contrôles simples. Ils signalent, ils n'empêchent rien. */
export function checkQuiz(z: Pick<Quiz, "question_count" | "pass_score" | "shuffle">, list: Question[]): Notice[] {
  const out: Notice[] = [], seen = new Map<string, number>(), total = totalPoints(list), top = Math.max(0, ...list.map((u) => u.points)), n = (u: Question) => list.indexOf(u) + 1;
  for (const u of list) {
    const key = plainAnswer(u.body), before = seen.get(key), right = [u.answer ?? []].flat();
    if (before) out.push({ question: u.id, text: `La question ${n(u)} a le même texte que la question ${before}.` }); else seen.set(key, n(u));
    if (u.kind === "multiple" && right.length === u.choices.length) out.push({ question: u.id, text: `Question ${n(u)} : tous les choix sont justes. Ajoutez un choix faux.` });
    if (u.kind === "multiple" && right.length === 1) out.push({ question: u.id, text: `Question ${n(u)} : un seul choix est juste, alors que le type annonce plusieurs bonnes réponses.` });
    if ((u.kind === "single" || u.kind === "multiple") && z.shuffle && u.choices.some((c) => ALL.test(normalize(c.text)))) out.push({ question: u.id, text: `Question ${n(u)} : un choix comme « Toutes les réponses » se place mal quand l'ordre est au hasard.` });
    if (u.kind === "single" && u.choices.length > 2) {
      const good = u.choices.find((c) => c.id === u.answer)?.text.length ?? 0, others = Math.max(...u.choices.filter((c) => c.id !== u.answer).map((c) => c.text.length));
      if (good > 40 && good >= 2 * others) out.push({ question: u.id, text: `Question ${n(u)} : la bonne réponse est bien plus longue que les autres. Elle se devine.` });
    }
  }
  const choice = list.filter((u) => u.kind === "single"), yes = list.filter((u) => u.kind === "boolean");
  if (!z.shuffle && choice.length >= 4 && new Set(choice.map((u) => u.answer)).size === 1) out.push({ text: "La bonne réponse est toujours à la même place. Changez l'ordre des choix, ou cochez l'ordre au hasard dans les réglages." });
  if (yes.length >= 4 && new Set(yes.map((u) => u.answer)).size === 1) out.push({ text: "Toutes les questions « Vrai ou faux » ont la même réponse." });
  for (const u of list) if (list.length >= 3 && u.points / total > 0.4) out.push({ question: u.id, text: `La question ${n(u)} compte à elle seule pour ${Math.round((u.points / total) * 100)} % de la note.` });
  const easy = Math.max(0, ...list.filter((u) => u.difficulty === 1).map((u) => u.points)), hard = Math.min(Infinity, ...list.filter((u) => u.difficulty === 3).map((u) => u.points));
  if (easy > hard) out.push({ text: `Une question facile vaut ${plural(easy, "point")}, plus qu'une question difficile (${plural(hard, "point")}).` });
  if (list.length > 1 && z.question_count >= list.length && ((total - top) / total) * 100 < z.pass_score) out.push({ text: `Une seule erreur à une question de ${plural(top, "point")} fait échouer : il faut ${z.pass_score} sur 100.` });
  return out;
}
/** Partage un total entre les questions, en points entiers de 1 à 20, selon leur poids. Rien si c'est impossible. */
export function sharePoints(total: number, weights: number[]): number[] | null {
  if (!Number.isInteger(total) || !weights.length || total < weights.length || total > 20 * weights.length) return null;
  const sum = weights.reduce((a, b) => a + b, 0), ideal = weights.map((w) => (w / sum) * total), out = ideal.map((x) => Math.min(20, Math.max(1, Math.floor(x))));
  for (let left = total - out.reduce((a, b) => a + b, 0); left; left -= Math.sign(left)) {
    const up = left > 0, gap = (i: number) => (up ? ideal[i] - out[i] : out[i] - ideal[i]);
    const [i] = out.map((_, k) => k).filter((k) => (up ? out[k] < 20 : out[k] > 1)).sort((a, b) => gap(b) - gap(a) || a - b);
    out[i] += up ? 1 : -1;
  }
  return out;
}
