import "server-only";
import home from "@/content/accueil.json";
import eventFile from "@/content/evenements.json";
import programFile from "@/content/programmes.json";
import teamFile from "@/content/equipe.json";
import { getCatalog } from "@/lib/catalog";
import { formatDate, formatNumber, SITE_NAME, SITE_URL } from "@/lib/site";

type Link = { label: string; href: string };
export type Program = { id: string; category: string; title: string; text: string; image: string; imageAlt: string; links: Link[] };
export type Member = { name: string; role: string; photo: string; bio: string; links: Link[] };
export type Event = { title: string; category: string; start: string; end: string; place: string; text: string; image: string; link: string; linkLabel: string };

export const HOME = home;
export const TEAM: Member[] = teamFile;

/** L'image d'un programme est une photo du site, ou la miniature d'une vidéo de la chaîne. */
export async function getPrograms(): Promise<Program[]> {
  const { videos } = await getCatalog();
  return programFile.map(({ video, ...p }) => ({ ...p, image: p.image || videos.find((v) => v.id === video)?.thumbnail || home.hero.image }));
}

/** Abidjan est à l'heure UTC toute l'année. */
const time = (s: string) => Date.parse(s.length === 10 ? `${s}T00:00Z` : `${s}Z`);
const endOf = (e: Event) => {
  const last = e.end || e.start;
  return last.length === 10 ? time(last) + 86_400_000 : time(last) + (e.end ? 0 : 3 * 3_600_000);
};

for (const e of eventFile) {
  for (const s of [e.start, e.end]) {
    if ((s || s === e.start) && !(/^\d{4}-\d\d-\d\d(T\d\d:\d\d)?$/.test(s) && !Number.isNaN(time(s)))) {
      throw new Error(`evenements.json, « ${e.title} » : date incorrecte « ${s} » (attendu : 2027-01-15 ou 2027-01-15T14:30)`);
    }
  }
}

/** Les événements du fichier, et les directs programmés sur YouTube. */
export async function getEvents() {
  const { videos, channel } = await getCatalog();
  const lives = channel.videos.flatMap((source): Event[] => {
    const video = videos.find((v) => v.id === source.id);
    if (source.live !== "upcoming" || !source.scheduledAt || !video) return [];
    return [{ title: video.title, category: "Direct", start: source.scheduledAt.slice(0, 16), end: "", place: "En ligne, sur YouTube", text: video.short, image: video.thumbnail, link: video.href, linkLabel: "Voir la page du direct" }];
  });
  const all: Event[] = [...eventFile, ...lives];
  const now = Date.now();
  return {
    upcoming: all.filter((e) => endOf(e) > now).sort((a, b) => time(a.start) - time(b.start)),
    past: all.filter((e) => endOf(e) <= now).sort((a, b) => time(b.start) - time(a.start)),
  };
}

/** La fiche de l'événement pour les moteurs de recherche. */
export function eventData(e: Event) {
  const abs = (s: string) => (s.startsWith("/") ? SITE_URL + s : s);
  const date = (s: string) => (s.length > 10 ? `${s}:00+00:00` : s);
  const online = /en ligne/i.test(e.place);
  return {
    "@type": "Event",
    name: e.title,
    description: e.text || e.title,
    startDate: date(e.start),
    ...(e.end && { endDate: date(e.end) }),
    eventStatus: "https://schema.org/EventScheduled",
    eventAttendanceMode: `https://schema.org/${online ? "Online" : "Offline"}EventAttendanceMode`,
    location: online ? { "@type": "VirtualLocation", url: abs(e.link || "/live") } : { "@type": "Place", name: e.place, address: { "@type": "PostalAddress", addressLocality: "Abidjan", addressCountry: "CI" } },
    ...(e.image && { image: [abs(e.image)] }),
    organizer: { "@type": "Organization", name: SITE_NAME, url: SITE_URL },
  };
}

export function formatWhen({ start, end }: Event): string {
  const hour = (s: string) => s.slice(11).replace(":", "h");
  const [day, last] = [start.slice(0, 10), end.slice(0, 10)];
  if (last && last !== day) return `Du ${formatDate(day)} au ${formatDate(last)}`;
  if (start.length === 10) return formatDate(day);
  return `${formatDate(day)}, ${end.length > 10 ? `de ${hour(start)} à ${hour(end)}` : `à ${hour(start)}`}`;
}

/** Chiffres vérifiés : ceux du fichier, et ceux que YouTube donne en direct. */
export async function getStatistics() {
  const { videos, series, channel } = await getCatalog();
  const fromFile: { value: number; label: string }[] = home.statistics;
  const youtube = [
    { value: videos.length, label: "vidéos publiées" },
    { value: series.reduce((n, s) => n + s.episodes.length, 0), label: "épisodes de séries" },
    { value: channel.views, label: "vues sur YouTube" },
    { value: channel.subscribers ?? 0, label: "abonnés à la chaîne" },
  ];
  return [...fromFile, ...(home.youtubeStatistics ? youtube : [])].filter((s) => s.value > 0).slice(0, 4).map((s) => ({ ...s, text: formatNumber(s.value) }));
}
