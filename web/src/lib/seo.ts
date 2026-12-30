import type { Metadata } from "next";
import { SITE_NAME } from "@/lib/site";

type Page = { title: string; description: string; path: string; image?: string; imageAlt?: string; type?: "website" | "video.other" };

/** Titre, description, adresse officielle et aperçu de partage d'une page publique. */
export function pageMeta({ title, description, path, image = "/accueil/partage.jpg", imageAlt, type = "website" }: Page): Metadata {
  return {
    title,
    description,
    alternates: { canonical: path },
    openGraph: { title, description, url: path, siteName: SITE_NAME, locale: "fr_FR", type, images: [{ url: image, alt: imageAlt ?? title }] },
    twitter: { card: "summary_large_image" },
  };
}

/** Coupe au dernier mot entier : Google affiche environ 160 caractères. */
export function clip(text: string, max = 160): string {
  const s = text.replace(/\s+/g, " ").trim();
  return s.length <= max ? s : `${s.slice(0, max - 1).replace(/\s+\S*$/, "").replace(/[\s,;:.–—-]+$/, "")}…`;
}
