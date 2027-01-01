/** Formations : types et textes partagés entre le serveur et le navigateur. */
export const LANGUAGES = { fr: "Français", en: "Anglais" } as const;
export const LEVELS = { beginner: "Débutant", intermediate: "Intermédiaire", advanced: "Avancé" } as const;
export type Level = keyof typeof LEVELS;
export const RESOURCE_KINDS = { youtube: "Vidéo YouTube", mp4: "Vidéo MP4", pdf: "PDF", text: "Texte", document: "Document" } as const;
export type ResourceKind = keyof typeof RESOURCE_KINDS;
export type CourseStatus = "draft" | "published" | "archived";

export type Course = { id: number; slug: string; category_id: number | null; status: CourseStatus; created_at: Date };
/** rev : change à chaque enregistrement, pour ne pas écraser le travail d'une autre personne. */
export type Version = {
  id: number; course_id: number; number: number; status: "draft" | "published"; title: string; summary: string; description: string; objectives: string;
  level: Level; minutes: number; cover: string; certified: boolean; sequential: boolean; language: "fr" | "en"; published_at: Date | null; rev: string;
};
export type Resource = {
  id: number; lesson_id: number; kind: ResourceKind; title: string; position: number; required: boolean;
  video_id: string | null; body: string; transcript: string; seconds: number | null; pages: number | null; complete_percent: number; rev: string;
  media_id: string | null; file_name: string | null; size: number | null; poster: string | null; /** Vide : toutes les pages. */ required_pages: number[] | null;
};
export type Lesson = { id: number; chapter_id: number; title: string; summary: string; position: number; required: boolean; rev: string; resources: Resource[] };
export type Chapter = { id: number; title: string; summary: string; position: number; rev: string; lessons: Lesson[] };

/** Durée estimée : les vidéos, puis la lecture à 200 mots par minute et deux minutes par page. */
export const minutesOf = (list: Pick<Resource, "seconds" | "pages" | "body">[]) =>
  Math.ceil(list.reduce((n, r) => n + (r.seconds ?? 0) / 60 + (r.pages ?? 0) * 2 + r.body.split(/\s+/).filter(Boolean).length / 200, 0));
export const formatMinutes = (n: number) => (n < 60 ? `${n} min` : `${Math.floor(n / 60)} h${n % 60 ? ` ${String(n % 60).padStart(2, "0")}` : ""}`);
export const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

export const sizeText = (n: number) => (n < 1024 * 1024 ? `${Math.max(1, Math.round(n / 1024))} Ko` : n < 1024 ** 3 ? `${Math.round(n / 1024 / 1024)} Mo` : `${(n / 1024 ** 3).toLocaleString("fr-FR", { maximumFractionDigits: 1 })} Go`);
/** « 1-3, 7 » → [1, 2, 3, 7]. Rend null si le texte est incorrect. */
export function readPages(text: string, pages: number): number[] | null {
  const out = new Set<number>();
  for (const part of text.split(/[,;]/).map((s) => s.trim()).filter(Boolean)) {
    const m = /^(\d{1,4})(?:\s*-\s*(\d{1,4}))?$/.exec(part), a = Number(m?.[1]), b = Number(m?.[2] ?? m?.[1]);
    if (!m || a < 1 || b < a || b > pages) return null;
    for (let i = a; i <= b; i++) out.add(i);
  }
  return [...out].sort((x, y) => x - y);
}
export const pagesText = (list: number[] | null) => (list ?? []).reduce<[number, number][]>((r, n) => { const last = r.at(-1); if (last && last[1] === n - 1) last[1] = n; else r.push([n, n]); return r; }, []).map(([a, b]) => (a === b ? `${a}` : `${a}-${b}`)).join(", ");

export function courseState(status: CourseStatus, live: boolean, draft: boolean): [badge: string, label: string] {
  if (status === "archived") return ["cancelled", "Archivée"];
  if (status === "published") return draft ? ["submitted", "En ligne, modification en cours"] : ["verified", "En ligne"];
  return live ? ["cancelled", "Retirée"] : ["draft", "Brouillon"];
}
