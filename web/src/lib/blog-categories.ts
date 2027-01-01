export const BLOG_CATEGORIES = {
  "education-chretienne": "Éducation chrétienne",
  "enseignements-bibliques": "Enseignements bibliques",
  "jeunesse-mentorat": "Jeunesse et mentorat",
  "famille-relations": "Famille et relations",
  "vie-chretienne": "Vie chrétienne",
  evangelisation: "Évangélisation",
  "developpement-enfant": "Développement de l'enfant",
  actualites: "Actualités et annonces",
  "films-productions": "Films et productions",
  evenements: "Événements et activités",
  temoignages: "Témoignages",
  "impact-communaute": "Impact dans la communauté",
} as const;
export type BlogCategory = keyof typeof BLOG_CATEGORIES;
export const isBlogCategory = (s: string): s is BlogCategory => Object.hasOwn(BLOG_CATEGORIES, s);
const ENGLISH: Record<BlogCategory, string> = {
  "education-chretienne": "Christian education", "enseignements-bibliques": "Bible teachings", "jeunesse-mentorat": "Youth and mentoring", "famille-relations": "Family and relationships",
  "vie-chretienne": "Christian living", evangelisation: "Evangelism", "developpement-enfant": "Child development", actualites: "News and announcements",
  "films-productions": "Films and productions", evenements: "Events and activities", temoignages: "Testimonies", "impact-communaute": "Community impact",
};
export const blogCategory = (lang: "fr" | "en", id: BlogCategory): string => (lang === "en" ? ENGLISH : BLOG_CATEGORIES)[id];
