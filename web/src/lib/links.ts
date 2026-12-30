import "server-only";
import { loadArticles, type Article } from "@/lib/articles";
import type { Catalog } from "@/lib/catalog";
import { getPrograms, type Program } from "@/lib/home";
import { normalize, type VideoItem } from "@/lib/video";
import type { IconName } from "@/components/video/icon";

/** Les pages proposées dans « À découvrir aussi ». */
export const PAGES = {
  webtv: { href: "/webtv", icon: "film", title: "La Web TV chrétienne", text: "Films, séries et enseignements à regarder gratuitement." },
  series: { href: "/webtv/series", icon: "series", title: "Nos séries chrétiennes", text: "Tous les épisodes, dans l'ordre." },
  films: { href: "/webtv/categorie/films", icon: "film", title: "Films chrétiens", text: "Des histoires fortes pour grandir dans la foi." },
  enseignements: { href: "/webtv/categorie/enseignements", icon: "book", title: "Enseignements bibliques", text: "La Parole de Dieu expliquée, et des temps de prière." },
  enfants: { href: "/webtv/categorie/enfants", icon: "child", title: "Vidéos pour enfants", text: "La vie des enfants en Christ et nos programmes pour eux." },
  decouvrir: { href: "/webtv/decouvrir", icon: "compass", title: "Découvrir par thème", text: "Laissez-vous guider dans toutes nos productions." },
  live: { href: "/live", icon: "live", title: "Le direct", text: "Suivez nos rencontres en ligne." },
  programmes: { href: "/programmes", icon: "grid", title: "Nos programmes", text: "Vacances bibliques, mentorat, concerts et vie de famille." },
  evenements: { href: "/evenements", icon: "calendar", title: "Concerts et événements", text: "Les prochains rendez-vous et les souvenirs des précédents." },
  blog: { href: "/blog", icon: "book", title: "Le blog", text: "Récits, enseignements et nouvelles de nos actions." },
  aPropos: { href: "/a-propos", icon: "heart", title: "Qui sommes-nous ?", text: "Notre mission, nos valeurs et notre équipe à Abidjan." },
  don: { href: "/don", icon: "gift", title: "Soutenir la mission", text: "Annoncez votre don et suivez-le jusqu'à la décharge." },
  partenariat: { href: "/partenariat", icon: "hands", title: "Devenir bénévole ou partenaire", text: "Rejoignez l'équipe ou écrivez-nous." },
  decharge: { href: "/decharge", icon: "check", title: "Vérifier une décharge", text: "Contrôlez un document avec son numéro." },
} satisfies Record<string, { href: string; icon: IconName; title: string; text: string }>;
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
export async function programsFor(paths: string[], text: string, max = 2): Promise<Program[]> {
  const themes = themesOf(text);
  const score = (p: Program) => (themes.includes(p.id) ? 2 : 0) + (p.links.some((l) => paths.includes(l.href)) ? 1 : 0);
  return (await getPrograms()).filter((p) => score(p) > 0).sort((a, b) => score(b) - score(a)).slice(0, max);
}
export const programsForArticle = (a: Article) => programsFor([a.href], [a.fr.title, ...a.tags].join(" "), 3);
export const programsForVideo = (v: VideoItem) => programsFor([...v.categories.map((c) => `/webtv/categorie/${c}`), ...(v.series ? ["/webtv/series"] : [])], v.title);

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
