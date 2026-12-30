import data from "@/content/articles.json";

type Text = { title: string; excerpt: string; html: string; minutes: number };
export type Article = { slug: string; category: string; image: string; fr: Text; en: Text };
export const articles: Article[] = [...data].reverse(); // plus récent d'abord
