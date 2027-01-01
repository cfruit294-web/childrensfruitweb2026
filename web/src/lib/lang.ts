import { plural } from "@/lib/video";

/** Le site existe en français (adresses sans préfixe) et en anglais (adresses sous /en). */
export type Lang = "fr" | "en";
/** const say = speak(lang); say("Leçon", "Lesson") */
export const speak = (lang: Lang) => (fr: string, en: string) => (lang === "en" ? en : fr);
export type Say = ReturnType<typeof speak>;
/** « 2 leçons » ou « 2 lessons ». */
export const counted = (lang: Lang) => (n: number, fr: string, en: string) => (lang === "en" ? `${n} ${n === 1 ? en : /z$/.test(en) ? `${en}zes` : /[^aeiou]y$/.test(en) ? `${en.slice(0, -1)}ies` : `${en}s`}` : plural(n, fr));

/** Adresse d'une page dans une langue. La gestion, les fichiers et les autres sites restent tels quels. « Formations » se dit « Classroom ». */
export const to = (lang: Lang, href: string): string =>
  lang === "en" && /^\/(?!\/|(?:en|gestion|api|media)(?:[/?#]|$))/.test(href) && !/\.\w{2,5}$/.test(href)
    ? `/en${href.replace(/^\/(?=[?#]|$)/, "").replace(/^\/formations(?=[/?#]|$)/, "/classroom")}` : href;
/** Adresse française d'une page, quelle que soit la langue affichée : sert à comparer et à changer de langue. */
export const bare = (path: string): string => path.replace(/^\/(?:en|fr)(?=[/?#]|$)/, "").replace(/^\/classroom(?=[/?#]|$)/, "/formations").replace(/^(?!\/)/, "/");

/** Contenus de src/content : en anglais, « titleEn » remplace « title ». Sans traduction, le texte français reste. */
export function inLang<T>(lang: Lang, data: T): T {
  if (lang === "fr" || !data || typeof data !== "object") return data;
  if (Array.isArray(data)) return data.map((x) => inLang(lang, x)) as T;
  const all = data as Record<string, unknown>;
  return Object.fromEntries(Object.entries(all).map(([k, v]) => [k, all[`${k}En`] || inLang(lang, v)])) as T;
}
