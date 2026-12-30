import type { BlogCategory } from "@/lib/blog-categories";
import type { CategoryId } from "@/lib/video";

export const CONTENT_KINDS = { article: "Article", post: "Post", video: "Vidéo" } as const;
export type ContentKind = keyof typeof CONTENT_KINDS;
/** body : null = le texte livré avec le site (mise en page faite à la main). */
export type ArticleText = { title: string; subtitle: string; excerpt: string; body: string | null; seoTitle: string; seoDescription: string };
export type ArticleData = { date: string; image: string; imageAlt: string; author: string; categories: BlogCategory[]; tags: string[]; featured: boolean; fr: ArticleText; en: ArticleText | null };
/** Un champ vide garde ce que dit YouTube. added : vidéo ajoutée par son lien, hors de la liste publique de la chaîne. */
export type VideoData = { name: string; title: string; short: string; categories: CategoryId[]; featured: boolean; added: boolean };
export type ContentRow = {
  id: number; kind: ContentKind; slug: string; draft: ArticleData | VideoData; live: ArticleData | VideoData | null;
  state: "draft" | "submitted" | "live"; online: boolean; rev: number; note: string;
  author_id: number; submitted_by: number | null; submitted_at: Date | null; approved_by: number | null; approved_at: Date | null; created_at: Date; updated_at: Date;
};
export const isVideo = (d: ArticleData | VideoData): d is VideoData => !("fr" in d);
export const titleOf = (d: ArticleData | VideoData) => (isVideo(d) ? d.title || d.name : d.fr.title);
