import type { MetadataRoute } from "next";
import { countCategories, loadArticles } from "@/lib/articles";
import { getCatalog } from "@/lib/catalog";
import { hasDb } from "@/lib/db";
import { to } from "@/lib/lang";
import { listCourses } from "@/lib/learning";
import { SITE_URL } from "@/lib/site";
import { CATEGORY_IDS } from "@/lib/video";

export const revalidate = 3600;

// Next.js n'échappe pas ces textes dans le fichier XML.
const xml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** La page en français et en anglais, chacune annonçant l'autre. */
const both = (path: string, more: Omit<MetadataRoute.Sitemap[number], "url"> = {}): MetadataRoute.Sitemap => {
  const languages = { fr: SITE_URL + path, en: SITE_URL + to("en", path) };
  return [languages.fr, languages.en].map((url) => ({ url: xml(url), alternates: { languages: { fr: xml(languages.fr), en: xml(languages.en) } }, ...more }));
};

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const { videos, series, channel, inCategory } = await getCatalog();
  const source = new Map(channel.videos.map((v) => [v.id, v]));
  const paths = [
    "", "/webtv", "/webtv/decouvrir", "/webtv/videos", "/webtv/series", "/live", "/blog", "/don", "/decharge", "/partenariat", "/a-propos", "/a-propos/rancy-kaizer", "/programmes", "/evenements", "/confidentialite", "/conditions",
    ...CATEGORY_IDS.filter((c) => inCategory(c).length).map((c) => `/webtv/categorie/${c}`),
    ...series.map((s) => s.href),
    ...(await countCategories()).map((c) => `/blog?categorie=${c.id}`),
  ];
  const courses = hasDb() ? (await listCourses(null, { perPage: 500 })).items : [];
  if (courses.length) paths.push("/formations", "/certificat", ...courses.map((c) => `/formations/${c.slug}`));
  return [
    ...paths.flatMap((p) => both(p)),
    ...(await loadArticles()).filter((a) => a.online).flatMap((a) => { const more = { lastModified: a.updated, images: [SITE_URL + a.image] }; return a.en ? both(a.href, more) : [{ url: SITE_URL + a.href, ...more }]; }),
    ...videos.flatMap((v) => both(v.href, {
      lastModified: v.publishedAt,
      videos: source.get(v.id)!.embeddable ? [{
        title: xml(v.title),
        thumbnail_loc: v.thumbnail,
        description: xml((source.get(v.id)!.description || v.title).slice(0, 2000)),
        player_loc: `https://www.youtube.com/embed/${v.id}`,
        ...(v.seconds && { duration: v.seconds }),
        view_count: v.views,
        publication_date: v.publishedAt,
      }] : undefined,
    })),
  ];
}
