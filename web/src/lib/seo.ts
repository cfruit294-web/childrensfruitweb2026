import type { Metadata } from "next";
import { to, type Lang } from "@/lib/lang";
import { getLang } from "@/lib/lang-server";
import { SITE_NAME } from "@/lib/site";

type Page = { title: string; description: string; path: string; image?: string; imageAlt?: string; type?: "website" | "video.other" };

export const ogLocale = (lang: Lang) => (lang === "en" ? "en_GB" : "fr_FR");
/** Les deux adresses d'une page, pour que Google propose la bonne langue. */
export const languages = (path: string) => ({ fr: path, en: to("en", path), "x-default": path });

/** Titre, description, adresse officielle et aperçu de partage d'une page publique. `path` s'écrit en français. */
export async function pageMeta({ title, description, path, image = "/accueil/partage.jpg", imageAlt, type = "website" }: Page): Promise<Metadata> {
  const lang = await getLang(), url = to(lang, path);
  return {
    title,
    description,
    alternates: { canonical: url, languages: languages(path) },
    openGraph: { title, description, url, siteName: SITE_NAME, locale: ogLocale(lang), type, images: [{ url: image, alt: imageAlt ?? title }] },
    twitter: { card: "summary_large_image" },
  };
}

/** Coupe au dernier mot entier : Google affiche environ 160 caractères. */
export function clip(text: string, max = 160): string {
  const s = text.replace(/\s+/g, " ").trim();
  return s.length <= max ? s : `${s.slice(0, max - 1).replace(/\s+\S*$/, "").replace(/[\s,;:.–—-]+$/, "")}…`;
}
