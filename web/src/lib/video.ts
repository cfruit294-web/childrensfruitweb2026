/** Types et règles partagés entre le serveur et le navigateur. */
export const CATEGORIES = {
  films: { label: "Films", one: "Film", title: "Films chrétiens", intro: "Des histoires fortes pour réfléchir et grandir dans la foi." },
  enseignements: { label: "Enseignements", one: "Enseignement", title: "Enseignements et prédications", intro: "Des enseignements bibliques et des temps de prière." },
  enfants: { label: "Enfants", one: "Enfants", title: "Programmes pour enfants", intro: "La vie des enfants en Christ et nos programmes pour eux." },
  jeunesse: { label: "Jeunesse", one: "Jeunesse", title: "Jeunesse et éducation", intro: "Pour les adolescents et les jeunes : choix, conduite et valeurs chrétiennes." },
  famille: { label: "Famille", one: "Famille", title: "Famille et mariage", intro: "Le mariage, la dot et la vie de famille." },
} as const;
export type CategoryId = keyof typeof CATEGORIES;
export const CATEGORY_IDS = Object.keys(CATEGORIES) as CategoryId[];
export const isCategory = (s: string): s is CategoryId => Object.hasOwn(CATEGORIES, s);

/** Ce dont une carte a besoin, sans la description complète. */
export type VideoItem = {
  id: string;
  href: string;
  title: string;
  short: string;
  label: string;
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

export const plural = (n: number, word: string) => `${n} ${word}${n > 1 ? "s" : ""}`;
