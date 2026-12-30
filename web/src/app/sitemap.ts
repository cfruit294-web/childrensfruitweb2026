import type { MetadataRoute } from "next";
import { articles } from "@/lib/articles";
import { SITE_URL } from "@/lib/site";
import { getChannel } from "@/lib/youtube";

export const revalidate = 3600;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const { videos, series } = await getChannel();
  const paths = [
    "", "/webtv", "/live", "/blog", "/don", "/partenariat",
    ...series.map((s) => `/webtv/serie/${s.id}`),
    ...articles.flatMap((a) => [`/blog/${a.slug}`, `/blog/${a.slug}/en`]),
  ];
  return [
    ...paths.map((p) => ({ url: SITE_URL + p })),
    ...videos.map((v) => ({ url: `${SITE_URL}/webtv/${v.id}`, lastModified: v.publishedAt })),
  ];
}
