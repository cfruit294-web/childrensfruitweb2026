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
