import { normalize } from "@/lib/video";

/** « open » et « case » : une personne corrige. Seulement dans un examen, pour ne pas bloquer un chapitre. */
export const QUESTION_KINDS = { single: "Une seule bonne réponse", multiple: "Plusieurs bonnes réponses", boolean: "Vrai ou faux", short: "Réponse courte", open: "Question ouverte", case: "Cas pratique" } as const;
export type QuestionKind = keyof typeof QUESTION_KINDS;
export const isWritten = (kind: QuestionKind) => kind === "open" || kind === "case";
export const kindsFor = (exam: boolean) => (Object.keys(QUESTION_KINDS) as QuestionKind[]).filter((k) => exam || !isWritten(k));
export const MAX_WRITTEN = 5000;
export const DIFFICULTIES = { 1: "Facile", 2: "Moyenne", 3: "Difficile" } as const;
export const MAX_CHOICES = 6;
export type Choice = { id: string; text: string };
/** single, boolean : l'identifiant du bon choix. multiple : la liste des bons choix. short : les réponses acceptées. */
export type Answer = string | string[];
export type Question = { id: number; kind: QuestionKind; body: string; choices: Choice[]; answer: Answer | null; explanation: string; difficulty: 1 | 2 | 3; points: number; status: "draft" | "approved" | "retired"; origin: "human" | "ai"; source: string; rev: string };
export type Quiz = { id: number; version_id: number; chapter_id: number | null; kind: "quiz" | "exam"; minutes: number | null; title: string; required: boolean; question_count: number; pass_score: number; max_attempts: number | null; wait_hours: number; shuffle: boolean; rev: string; total: number; pending: number };

/** Sans accents, majuscules, espaces en trop ni ponctuation aux extrémités : « Jésus. » vaut « jesus ». */
export const plainAnswer = (s: string) => normalize(s).replace(/[’`]/g, "'").replace(/\s+/g, " ").replace(/^[\s.,;:!?«»"'()-]+|[\s.,;:!?«»"'()-]+$/g, "");

/** Réponse envoyée par le navigateur, ramenée à ce que la question permet. Rien si elle n'a pas de sens. */
export function cleanAnswer(kind: QuestionKind, choices: Choice[], given: unknown): Answer | null {
  const known = (v: unknown): v is string => typeof v === "string" && choices.some((c) => c.id === v);
  if (kind === "short" || isWritten(kind)) return typeof given === "string" && given.trim() ? given.replace(/\u0000/g, "").trim().slice(0, kind === "short" ? 200 : MAX_WRITTEN) : null;
  if (kind !== "multiple") return known(given) ? given : null;
  const list = Array.isArray(given) ? [...new Set(given.filter(known))].sort() : [];
  return list.length ? list : null;
}
/** Tout ou rien : une réponse incomplète ne rapporte pas de point. */
export function isRight(kind: QuestionKind, answer: Answer, given: Answer | null): boolean {
  if (given === null) return false;
  if (kind === "short") return typeof given === "string" && [answer].flat().some((a) => plainAnswer(a) === plainAnswer(given));
  if (kind === "multiple") return Array.isArray(answer) && Array.isArray(given) && answer.length === given.length && answer.every((a) => given.includes(a));
  return answer === given;
}
export const answerText = (choices: Choice[], answer: Answer | null, or = " ou ") => (answer === null ? "Pas de réponse" : [answer].flat().map((a) => choices.find((c) => c.id === a)?.text ?? a).join(choices.length ? ", " : or));
