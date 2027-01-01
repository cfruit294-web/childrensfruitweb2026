/** Types et règles partagés entre le serveur et le navigateur. */
export const CATEGORIES = {
  films: { label: "Films", one: "Film", title: "Films chrétiens", intro: "Des histoires fortes pour réfléchir et grandir dans la foi." },
  enseignements: { label: "Enseignements", one: "Enseignement", title: "Enseignements et prédications", intro: "Des enseignements bibliques et des temps de prière." },
  enfants: { label: "Enfants", one: "Enfants", title: "Programmes pour enfants", intro: "La vie des enfants en Christ et nos programmes pour eux." },
  jeunesse: { label: "Jeunesse", one: "Jeunesse", title: "Jeunesse et éducation", intro: "Pour les adolescents et les jeunes : choix, conduite et valeurs chrétiennes." },
  famille: { label: "Famille", one: "Famille", title: "Famille et mariage", intro: "Le mariage, la dot et la vie de famille." },
} as const;
const ENGLISH = {
  films: { label: "Films", one: "Film", title: "Christian films", intro: "Powerful stories to make you think and grow in faith." },
  enseignements: { label: "Teachings", one: "Teaching", title: "Teachings and sermons", intro: "Bible teachings and times of prayer." },
  enfants: { label: "Children", one: "Children", title: "Programmes for children", intro: "Children's life in Christ and our programmes for them." },
  jeunesse: { label: "Youth", one: "Youth", title: "Youth and education", intro: "For teenagers and young people: choices, conduct and Christian values." },
  famille: { label: "Family", one: "Family", title: "Family and marriage", intro: "Marriage, the dowry and family life." },
};
export const categoryText = (lang: "fr" | "en", id: CategoryId) => (lang === "en" ? ENGLISH : CATEGORIES)[id];
export type CategoryId = keyof typeof CATEGORIES;
export const CATEGORY_IDS = Object.keys(CATEGORIES) as CategoryId[];
export const isCategory = (s: string): s is CategoryId => Object.hasOwn(CATEGORIES, s);

/** Ce dont une carte a besoin, sans la description complète. */
export type VideoItem = {
  id: string;
  href: string;
  title: string;
  /** Résumé et type de la vidéo ; « En » pour les pages anglaises. Sans phrase anglaise dans la description YouTube, shortEn reste vide. */
  short: string;
  shortEn: string;
  label: string;
  labelEn: string;
  categories: CategoryId[];
  series: { id: string; title: string; href: string } | null;
  duration: string;
  seconds: number;
  views: number;
  publishedAt: string;
  thumbnail: string;
  live: "live" | "upcoming" | "none";
};

export type SeriesItem = {
  id: string;
  href: string;
  title: string;
  description: string;
  descriptionEn: string;
  thumbnail: string;
  /** Dans l'ordre de la playlist YouTube. */
  episodes: VideoItem[];
  /** Bandes-annonces : visibles, mais pas comptées comme épisodes. */
  extras: VideoItem[];
  latest: VideoItem;
};

export const normalize = (s: string) =>
  s.replace(/œ/gi, "oe").replace(/æ/gi, "ae").normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();

export const slugify = (s: string) =>
  normalize(s).replace(/['’]/g, "").replace(/[^a-z0-9]+/g, "-").slice(0, 60).replace(/^-|-$/g, "");

/** L'identifiant d'une vidéo, quel que soit le format du lien YouTube. */
export const youtubeId = (link: string): string | null =>
  /^(?:https?:\/\/)?(?:www\.|m\.)?(?:youtube\.com\/(?:watch\?(?:[^#]*&)?v=|live\/|shorts\/|embed\/)|youtu\.be\/)([\w-]{11})(?:[?&#/].*)?$/.exec(link.trim())?.[1] ?? null;

export const plural = (n: number, word: string) => `${n} ${word}${n > 1 ? "s" : ""}`;
