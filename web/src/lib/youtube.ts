import "server-only";
import { cache } from "react";

const API = "https://www.googleapis.com/youtube/v3/";
const HANDLE = "@CFRUIT24";
const REVALIDATE = 600; // 10 minutes : environ 1 000 unités par jour sur 10 000

export type Video = {
  id: string;
  title: string;
  description: string;
  publishedAt: string;
  tags: string[];
  duration: string;
  seconds: number;
  views: number;
  likes: number | null;
  thumbnail: string;
  embeddable: boolean;
  live: "live" | "upcoming" | "none";
  /** Date annoncée d'un direct à venir. */
  scheduledAt: string | null;
};
export type Series = { id: string; title: string; description: string; videoIds: string[] };
export type Channel = {
  title: string;
  description: string;
  views: number;
  subscribers: number | null;
  videos: Video[];
  series: Series[];
};

type Page<T> = { items?: T[]; nextPageToken?: string };
type Thumbs = Record<string, { url: string } | undefined>;
type ApiChannel = {
  id: string;
  snippet: { title: string; description: string };
  statistics: { viewCount: string; subscriberCount?: string; hiddenSubscriberCount?: boolean };
  contentDetails: { relatedPlaylists: { uploads: string } };
};
type ApiItem = { contentDetails: { videoId: string } };
type ApiPlaylist = { id: string; snippet: { title: string; description: string } };
type ApiVideo = {
  id: string;
  snippet: {
    title: string;
    description: string;
    publishedAt: string;
    tags?: string[];
    thumbnails: Thumbs;
    liveBroadcastContent: Video["live"];
  };
  contentDetails: { duration?: string };
  statistics?: { viewCount?: string; likeCount?: string };
  status: { embeddable: boolean; privacyStatus: string };
  liveStreamingDetails?: { scheduledStartTime?: string };
};

async function api<T>(endpoint: string, params: Record<string, string>): Promise<Page<T>> {
  const key = process.env.YOUTUBE_API_KEY;
  if (!key) throw new Error("YOUTUBE_API_KEY manquante");
  // Clé en en-tête : elle n'apparaît ni dans les URL ni dans les journaux.
  const res = await fetch(`${API}${endpoint}?${new URLSearchParams(params)}`, {
    headers: { "X-Goog-Api-Key": key },
    next: { revalidate: REVALIDATE },
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) throw new Error(`YouTube ${endpoint} : erreur ${res.status}`);
  return res.json();
}

async function all<T>(endpoint: string, params: Record<string, string>): Promise<T[]> {
  const items: T[] = [];
  let pageToken: string | undefined;
  do {
    const page: Page<T> = await api<T>(endpoint, { ...params, maxResults: "50", ...(pageToken && { pageToken }) });
    items.push(...(page.items ?? []));
    pageToken = page.nextPageToken;
  } while (pageToken);
  return items;
}

function parseDuration(iso = ""): number {
  const m = /^P(?:(\d+)D)?T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/.exec(iso);
  if (!m) return 0;
  const [d, h, min, s] = m.slice(1).map((v) => Number(v ?? 0));
  return ((d * 24 + h) * 60 + min) * 60 + s;
}

function formatDuration(total: number): string {
  if (!total) return "";
  const hours = Math.floor(total / 3600);
  const min = Math.floor(total / 60) % 60;
  const sec = String(total % 60).padStart(2, "0");
  return hours ? `${hours}:${String(min).padStart(2, "0")}:${sec}` : `${min}:${sec}`;
}

function toVideo(v: ApiVideo): Video {
  const t = v.snippet.thumbnails;
  const seconds = parseDuration(v.contentDetails.duration);
  return {
    id: v.id,
    title: v.snippet.title,
    description: v.snippet.description,
    publishedAt: v.snippet.publishedAt,
    tags: v.snippet.tags ?? [],
    duration: formatDuration(seconds),
    seconds,
    views: Number(v.statistics?.viewCount ?? 0),
    likes: v.statistics?.likeCount === undefined ? null : Number(v.statistics.likeCount),
    thumbnail: (t.maxres ?? t.standard ?? t.high ?? t.medium ?? t.default)?.url ?? `https://i.ytimg.com/vi/${v.id}/hqdefault.jpg`,
    embeddable: v.status.embeddable,
    live: v.snippet.liveBroadcastContent,
    scheduledAt: v.liveStreamingDetails?.scheduledStartTime ?? null,
  };
}

/** Une vidéo publique ou « non répertoriée », lue par son identifiant. */
export async function findVideo(id: string): Promise<Video | null> {
  const [v] = (await api<ApiVideo>("videos", { id, part: "snippet,contentDetails,statistics,status,liveStreamingDetails" })).items ?? [];
  return v && v.status.privacyStatus !== "private" ? toVideo(v) : null;
}

/** Toute la chaîne, et les vidéos ajoutées par l'équipe (identifiants séparés par des virgules). En cas de panne de YouTube, Next.js garde la dernière page valide. */
export const getChannel = cache(async (added = ""): Promise<Channel> => {
  const extra = new Set(added.split(",").filter(Boolean));
  const [channel] = (await api<ApiChannel>("channels", { forHandle: HANDLE, part: "snippet,statistics,contentDetails" })).items ?? [];
  if (!channel) throw new Error(`Chaîne ${HANDLE} introuvable`);

  const [uploads, playlists] = await Promise.all([
    all<ApiItem>("playlistItems", { playlistId: channel.contentDetails.relatedPlaylists.uploads, part: "contentDetails" }),
    all<ApiPlaylist>("playlists", { channelId: channel.id, part: "snippet" }),
  ]);
  const ids = [...new Set(uploads.map((i) => i.contentDetails.videoId)), ...extra].filter((id, i, list) => list.indexOf(id) === i);
  const batches = Array.from({ length: Math.ceil(ids.length / 50) }, (_, i) => ids.slice(i * 50, i * 50 + 50));

  const [details, seriesItems] = await Promise.all([
    Promise.all(batches.map((b) => api<ApiVideo>("videos", { id: b.join(","), part: "snippet,contentDetails,statistics,status,liveStreamingDetails" }))),
    Promise.all(playlists.map((p) => all<ApiItem>("playlistItems", { playlistId: p.id, part: "contentDetails" }))),
  ]);

  const videos = details
    .flatMap((d) => d.items ?? [])
    .filter((v) => v.status.privacyStatus === "public" || (extra.has(v.id) && v.status.privacyStatus === "unlisted"))
    // Un direct annoncé sans date n'a jamais eu lieu : il n'y a rien à regarder.
    .filter((v) => v.snippet.liveBroadcastContent !== "upcoming" || v.liveStreamingDetails?.scheduledStartTime)
    .map(toVideo)
    .sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));
  const known = new Set(videos.map((v) => v.id));
  const series = playlists
    .map((p, i) => ({
      id: p.id,
      title: p.snippet.title,
      description: p.snippet.description,
      videoIds: [...new Set(seriesItems[i].map((x) => x.contentDetails.videoId))].filter((id) => known.has(id)),
    }))
    .filter((s) => s.videoIds.length);

  const { viewCount, subscriberCount, hiddenSubscriberCount } = channel.statistics;
  return {
    title: channel.snippet.title,
    description: channel.snippet.description,
    views: Number(viewCount),
    subscribers: hiddenSubscriberCount || !subscriberCount ? null : Number(subscriberCount),
    videos,
    series,
  };
});
