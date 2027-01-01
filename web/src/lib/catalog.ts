import "server-only";
import { cache } from "react";
import settings from "@/content/webtv.json";
import { CATEGORIES, categoryText, CATEGORY_IDS, isCategory, normalize, slugify, type CategoryId, type SeriesItem, type VideoItem } from "@/lib/video";
import type { VideoData } from "@/lib/content-types";
import { liveContents } from "@/lib/live-contents";
import { getChannel, type Series, type Video } from "@/lib/youtube";

const TRAILER = /\b(spot|bande[- ]annonce|teaser|trailer)\b/i;
const playlistRules: Record<string, { categories: string[]; series: boolean } | undefined> = settings.playlists;
const fileCategories: Record<string, string[] | undefined> = settings.categories;

const count = (s: string, words: RegExp) => s.match(words)?.length ?? 0;
const isEnglish = (s: string) => count(s, /\b(the|this|of|and|they|our|with|for|is)\b/gi) > count(s, /\b(le|la|les|de|des|du|et|une?|dans|nous|pour|est)\b/gi);

/** Résumé court, dans une langue, tiré de la vraie description YouTube. */
function summarize(text: string, max = 190, english = false): string {
  const sentences = text
    .replace(/https?:\/\/\S+/g, "")
    .replace(/(?:#[\p{L}\p{N}_]+["\s]*){2,}/gu, " ")
    .replace(/#/g, "")
    .replace(/\.{6,}/g, "\n")
    .split(/\n+|(?<=[.!?])\s+/)
    .map((s) => s.trim().replace(/^"|"$/g, ""))
    .filter((s) => s.length > 20 && isEnglish(s) === english)
    .map((s) => (/[.!?…]$/.test(s) ? s : `${s}.`));
  let out = "";
  for (const s of sentences) {
    if (out && out.length + s.length > max) break;
    out += (out ? " " : "") + s;
  }
  return out.length > max + 60 ? `${out.slice(0, max).replace(/\s+\S*$/, "")}…` : out;
}

/** « CHILDREN'S FRUIT | "COEUR BRISE I" | YOUNG TV » s'affiche « COEUR BRISE I » : le numéro reste visible. */
function displayTitle(title: string): string {
  const parts = title.split("|").map((p) => p.trim()).filter((p) => p && !/^(children['’]?s fruit|young tv)$/i.test(p));
  return parts.join(" | ").replace(/^"([^"]+)"$/, "$1") || title;
}

/** Une playlist nommée « Films », « Enfants »… range ses vidéos dans la catégorie du même nom. */
function playlistCategory(title: string): CategoryId | undefined {
  const t = normalize(title).trim();
  return CATEGORY_IDS.find((c) => t === c || t === c.replace(/s$/, "") || t === normalize(CATEGORIES[c].title));
}

export const getCatalog = cache(async () => {
  // Les choix de l'équipe, faits dans la gestion, passent avant YouTube et le fichier de réglages.
  const own = new Map((await liveContents()).filter((r) => r.kind === "video").map((r) => [r.slug, { ...(r.live as VideoData), online: r.online }]));
  const shown = (id: string) => own.get(id)?.online !== false;
  const all = await getChannel([...own].filter(([, v]) => v.added && v.online).map(([id]) => id).sort().join(","));
  const channel = { ...all, videos: all.videos.filter((v) => shown(v.id)), series: all.series.map((s) => ({ ...s, videoIds: s.videoIds.filter(shown) })).filter((s) => s.videoIds.length) };
  const isFeatured = (title: string) => normalize(title).trim() === "a la une";

  const categoriesOf = new Map<string, Set<CategoryId>>();
  const add = (id: string, category: string) => {
    if (!isCategory(category)) return;
    if (!categoriesOf.has(id)) categoriesOf.set(id, new Set());
    categoriesOf.get(id)!.add(category);
  };
  for (const c of CATEGORY_IDS) fileCategories[c]?.forEach((id) => add(id, c));

  const slugs = new Set<string>();
  const shows: (Series & { slug: string; href: string })[] = [];
  for (const p of channel.series) {
    const named = playlistCategory(p.title);
    const rule = playlistRules[p.id];
    if (named) p.videoIds.forEach((id) => add(id, named));
    rule?.categories.forEach((c) => p.videoIds.forEach((id) => add(id, c)));
    if (named || isFeatured(p.title) || rule?.series === false) continue;
    let slug = slugify(p.title) || p.id;
    if (slugs.has(slug)) slug += `-${p.id.slice(-6)}`;
    slugs.add(slug);
    shows.push({ ...p, slug, href: `/webtv/serie/${slug}` });
  }

  const boilerplate = channel.description.slice(0, 60);
  const toItem = (v: Video): VideoItem => {
    const show = shows.find((s) => s.videoIds.includes(v.id));
    const mine = own.get(v.id);
    const title = mine?.title || displayTitle(v.title);
    const categories = CATEGORY_IDS.filter((c) => (mine?.categories.length ? mine.categories.includes(c) : categoriesOf.get(v.id)?.has(c)));
    // La présentation générale de la chaîne, recopiée sous certaines vidéos, ne résume pas la vidéo.
    const summary = boilerplate && v.description.startsWith(boilerplate) ? "" : summarize(v.description);
    return {
      id: v.id,
      href: `/webtv/${[slugify(title), v.id].filter(Boolean).join("-")}`,
      title,
      short: mine?.short || summary || (show ? summarize(show.description) : ""),
      shortEn: (boilerplate && v.description.startsWith(boilerplate) ? "" : summarize(v.description, 190, true)) || (show ? summarize(show.description, 190, true) : ""),
      label: show ? "Série" : categories.length ? CATEGORIES[categories[0]].one : "Vidéo",
      labelEn: show ? "Series" : categories.length ? categoryText("en", categories[0]).one : "Video",
      categories,
      series: show ? { id: show.id, title: show.title, href: show.href } : null,
      duration: v.duration,
      seconds: v.seconds,
      views: v.views,
      publishedAt: v.publishedAt,
      thumbnail: v.thumbnail,
      live: v.live,
    };
  };

  const videos = channel.videos.map(toItem);
  const byId = new Map(videos.map((v) => [v.id, v]));
  const pick = (ids: string[]) => ids.flatMap((id) => byId.get(id) ?? []);

  const series = shows
    .map((s): SeriesItem => {
      const all = pick(s.videoIds);
      const trailers = all.filter((v) => TRAILER.test(v.title));
      const episodes = trailers.length < all.length ? all.filter((v) => !trailers.includes(v)) : all;
      return {
        id: s.id,
        href: s.href,
        title: s.title,
        description: summarize(s.description, 420) || episodes.find((e) => e.short)?.short || "",
        descriptionEn: summarize(s.description, 420, true) || episodes.find((e) => e.shortEn)?.shortEn || "",
        thumbnail: episodes[0].thumbnail,
        episodes,
        extras: trailers.length < all.length ? trailers : [],
        latest: episodes.reduce((a, b) => (b.publishedAt > a.publishedAt ? b : a)),
      };
    })
    .sort((a, b) => b.latest.publishedAt.localeCompare(a.latest.publishedAt));

  // Une playlist YouTube « À la une » passe avant le fichier de réglages.
  const chosen = channel.series.find((p) => isFeatured(p.title))?.videoIds ?? settings.featured;
  const live = videos.filter((v) => v.live === "live");
  const selected = pick(chosen);
  const featured = [...new Set([...live, ...videos.filter((v) => own.get(v.id)?.featured), ...(selected.length ? selected : videos.slice(0, 5))])];

  return {
    channel,
    videos,
    series,
    featured,
    popular: [...videos].sort((a, b) => b.views - a.views),
    sections: settings.sections,
    inCategory: (c: CategoryId) => videos.filter((v) => v.categories.includes(c)),
  };
});
export type Catalog = Awaited<ReturnType<typeof getCatalog>>;
