import "server-only";
import { loadArticles, type Article } from "@/lib/articles";
import type { Catalog } from "@/lib/catalog";
import { getPrograms, type Program } from "@/lib/home";
import type { Lang } from "@/lib/lang";
import { normalize, type VideoItem } from "@/lib/video";
import type { IconName } from "@/components/video/icon";

/** Les pages proposées dans « À découvrir aussi ». */
export const PAGES = {
  webtv: { href: "/webtv", icon: "film", title: "La Web TV chrétienne", titleEn: "Christian Web TV", text: "Films, séries et enseignements à regarder gratuitement.", textEn: "Films, series and teachings to watch for free." },
  series: { href: "/webtv/series", icon: "series", title: "Nos séries chrétiennes", titleEn: "Our Christian series", text: "Tous les épisodes, dans l'ordre.", textEn: "Every episode, in order." },
  films: { href: "/webtv/categorie/films", icon: "film", title: "Films chrétiens", titleEn: "Christian films", text: "Des histoires fortes pour grandir dans la foi.", textEn: "Powerful stories to grow in faith." },
  enseignements: { href: "/webtv/categorie/enseignements", icon: "book", title: "Enseignements bibliques", titleEn: "Bible teachings", text: "La Parole de Dieu expliquée, et des temps de prière.", textEn: "The Word of God explained, and times of prayer." },
  enfants: { href: "/webtv/categorie/enfants", icon: "child", title: "Vidéos pour enfants", titleEn: "Videos for children", text: "La vie des enfants en Christ et nos programmes pour eux.", textEn: "Children's life in Christ and our programmes for them." },
  decouvrir: { href: "/webtv/decouvrir", icon: "compass", title: "Découvrir par thème", titleEn: "Browse by topic", text: "Laissez-vous guider dans toutes nos productions.", textEn: "Find your way through all our productions." },
  live: { href: "/live", icon: "live", title: "Le direct", titleEn: "Live", text: "Suivez nos rencontres en ligne.", textEn: "Follow our meetings online." },
  programmes: { href: "/programmes", icon: "grid", title: "Nos programmes", titleEn: "Our programmes", text: "Vacances bibliques, mentorat, concerts et vie de famille.", textEn: "Holiday Bible camps, mentoring, concerts and family life." },
  evenements: { href: "/evenements", icon: "calendar", title: "Concerts et événements", titleEn: "Concerts and events", text: "Les prochains rendez-vous et les souvenirs des précédents.", textEn: "The next dates, and memories of past ones." },
  blog: { href: "/blog", icon: "book", title: "Le blog", titleEn: "The blog", text: "Récits, enseignements et nouvelles de nos actions.", textEn: "Stories, teachings and news of our work." },
  aPropos: { href: "/a-propos", icon: "heart", title: "Qui sommes-nous ?", titleEn: "Who we are", text: "Notre histoire depuis 2004, notre vision, notre mission et notre équipe.", textEn: "Our story since 2004, our vision, our mission and our team." },
  don: { href: "/don", icon: "gift", title: "Soutenir la mission", titleEn: "Support the mission", text: "Annoncez votre don et suivez-le jusqu'à la décharge.", textEn: "Announce your gift and follow it up to the receipt." },
  partenariat: { href: "/partenariat", icon: "hands", title: "Devenir bénévole ou partenaire", titleEn: "Become a volunteer or partner", text: "Rejoignez l'équipe ou écrivez-nous.", textEn: "Join the team or write to us." },
  decharge: { href: "/decharge", icon: "check", title: "Vérifier une décharge", titleEn: "Verify a receipt", text: "Contrôlez un document avec son numéro.", textEn: "Check a document with its number." },
} satisfies Record<string, { href: string; icon: IconName; title: string; titleEn: string; text: string; textEn: string }>;
export type PageId = keyof typeof PAGES;

// Les mots qui rattachent un article ou une vidéo à un programme (sans accents, en minuscules).
const THEMES: Record<string, RegExp> = {
  "vacances-bibliques": /\b(?:vbs|vacances bibliques|vacation bible)/,
  "concerts-et-evenements": /\b(?:concert|louange|gospel)/,
  "mentorat-des-jeunes": /\b(?:mentorat|jeunes(?:se)?)\b/,
  "famille-et-societe": /\b(?:dot|mariage|famille)\b/,
};
const themesOf = (text: string) => { const t = normalize(text); return Object.keys(THEMES).filter((id) => THEMES[id].test(t)); };
const articleThemes = (a: Article) => themesOf([a.fr.title, ...a.tags].join(" "));

/** Les programmes liés : ceux qui citent la page, puis ceux qui partagent un thème. */
export async function programsFor(lang: Lang, paths: string[], text: string, max = 2): Promise<Program[]> {
  const themes = themesOf(text);
  const score = (p: Program) => (themes.includes(p.id) ? 2 : 0) + (p.links.some((l) => paths.includes(l.href)) ? 1 : 0);
  return (await getPrograms(lang)).filter((p) => score(p) > 0).sort((a, b) => score(b) - score(a)).slice(0, max);
}
export const programsForArticle = (lang: Lang, a: Article) => programsFor(lang, [a.href], [a.fr.title, ...a.tags].join(" "), 3);
export const programsForVideo = (lang: Lang, v: VideoItem) => programsFor(lang, [...v.categories.map((c) => `/webtv/categorie/${c}`), ...(v.series ? ["/webtv/series"] : [])], v.title);

/** Articles du même thème, sinon les plus récents. */
export async function articlesForVideo(v: VideoItem, max = 2): Promise<Article[]> {
  const themes = themesOf(v.title);
  const score = (a: Article) => articleThemes(a).filter((t) => themes.includes(t)).length;
  return (await loadArticles()).filter((a) => a.online).sort((a, b) => score(b) - score(a)).slice(0, max);
}

/** Vidéos du même thème, complétées par les plus regardées. */
export function videosForArticle(a: Article, { videos, popular }: Catalog, max = 3): VideoItem[] {
  const themes = articleThemes(a);
  const near = videos.filter((v) => themesOf(v.title).some((t) => themes.includes(t)));
  const youth = themes.includes("mentorat-des-jeunes") ? popular.filter((v) => v.categories.includes("jeunesse")) : [];
  return [...new Set([...near, ...youth, ...popular])].slice(0, max);
}
