import type { MetadataRoute } from "next";
import { countCategories, loadArticles } from "@/lib/articles";
import { getCatalog } from "@/lib/catalog";
import { SITE_URL } from "@/lib/site";
import { CATEGORY_IDS } from "@/lib/video";

export const revalidate = 3600;

// Next.js n'échappe pas ces textes dans le fichier XML.
const xml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const { videos, series, channel, inCategory } = await getCatalog();
  const source = new Map(channel.videos.map((v) => [v.id, v]));
  const paths = [
    "", "/webtv", "/webtv/decouvrir", "/webtv/videos", "/webtv/series", "/live", "/blog", "/don", "/decharge", "/partenariat", "/a-propos", "/programmes", "/evenements", "/confidentialite", "/conditions",
    ...CATEGORY_IDS.filter((c) => inCategory(c).length).map((c) => `/webtv/categorie/${c}`),
    ...series.map((s) => s.href),
    ...(await countCategories()).map((c) => `/blog?categorie=${c.id}`),
  ];
  return [
    ...paths.map((p) => ({ url: SITE_URL + p })),
    ...(await loadArticles()).filter((a) => a.online).flatMap((a) => [a.href, ...(a.en ? [`${a.href}/en`] : [])].map((p) => ({ url: SITE_URL + p, lastModified: a.updated, images: [SITE_URL + a.image] }))),
    ...videos.map((v) => ({
      url: SITE_URL + v.href,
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
