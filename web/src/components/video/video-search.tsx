"use client";

import { counted, type Lang, speak } from "@/lib/lang";
import { useLang } from "@/components/lang";
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { Icon } from "@/components/video/icon";
import { VideoCard } from "@/components/video/video-card";
import { categoryText, CATEGORY_IDS, normalize, type VideoItem } from "@/lib/video";

const PAGE = 12;
const filters = (lang: Lang) => [["", speak(lang)("Toutes les vidéos", "All videos")], ["films", "Films"], ["series", speak(lang)("Séries", "Series")], ...CATEGORY_IDS.slice(1).map((c) => [c, categoryText(lang, c).label])];
type State = { q: string; filter: string; sort: "recentes" | "vues"; shown: number };

function parse(params: { get(k: string): string | null }): State {
  const filter = params.get("categorie") ?? "";
  return {
    q: (params.get("q") ?? "").slice(0, 100),
    filter: filters("fr").some(([id]) => id === filter) ? filter : "",
    sort: params.get("tri") === "vues" ? "vues" : "recentes",
    shown: PAGE,
  };
}
const serialize = ({ q, filter, sort }: State) =>
  new URLSearchParams({ ...(q.trim() && { q: q.trim() }), ...(filter && { categorie: filter }), ...(sort === "vues" && { tri: sort }) }).toString();

/** Recherche immédiate dans toute la chaîne. L'adresse suit les filtres : elle se partage. */
export function VideoSearch({ videos, texts }: { videos: VideoItem[]; texts: Record<string, string> }) {
  const lang = useLang(), say = speak(lang);
  const params = useSearchParams();
  const url = params.toString();
  const [state, setState] = useState(() => parse(params));
  const [seenUrl, setSeenUrl] = useState(url);
  const [written, setWritten] = useState<string | null>(null);
  if (url !== seenUrl) {
    // L'adresse a changé : par un lien (on relit les filtres) ou par nous-mêmes (rien à faire).
    setSeenUrl(url);
    setWritten(null);
    if (url !== written) setState(parse(params));
  }

  const target = serialize(state);
  useEffect(() => {
    if (target === url) return;
    const timer = setTimeout(() => {
      setWritten(target);
      history.replaceState(null, "", target ? `?${target}` : location.pathname);
    }, 300);
    return () => clearTimeout(timer);
  }, [target, url]);

  const change = (patch: Partial<State>) => setState((s) => ({ ...s, shown: PAGE, ...patch }));
  const words = normalize(state.q).split(/\s+/).filter(Boolean);
  const inTitle = (v: VideoItem) => words.every((w) => normalize(v.title).includes(w));
  const results = videos
    .filter((v) => !state.filter || (state.filter === "series" ? v.series : v.categories.some((c) => c === state.filter)))
    .filter((v) => words.every((w) => texts[v.id].includes(w)))
    .sort((a, b) => (state.sort === "vues" ? b.views - a.views : (words.length && Number(inTitle(b)) - Number(inTitle(a))) || b.publishedAt.localeCompare(a.publishedAt)));
  const active = words.length > 0 || state.filter !== "";

  return (
    <>
      <form className="vsearch" role="search" aria-label={say("Recherche et filtres", "Search and filters")} onSubmit={(e) => { e.preventDefault(); (document.activeElement as HTMLElement | null)?.blur(); }}>
        <Icon name="search" />
        <input type="search" value={state.q} maxLength={100} onChange={(e) => change({ q: e.target.value })} placeholder={say("Titre, série, thème…", "Title, series, topic…")} aria-label={say("Rechercher une vidéo", "Search for a video")} />
      </form>
      <div className="chips" role="group" aria-label={say("Filtrer par catégorie", "Filter by category")}>
        {filters(lang).map(([id, label]) => <button key={id} type="button" aria-pressed={state.filter === id} onClick={() => change({ filter: id })}>{label}</button>)}
      </div>
      <div className="vresults">
        <p role="status">{results.length ? counted(lang)(results.length, "vidéo", "video") : say("Aucun résultat", "No results")}</p>
        {active && <button type="button" className="btn btn-ghost btn-sm" onClick={() => change({ q: "", filter: "" })}><Icon name="close" />{say("Effacer les filtres", "Clear the filters")}</button>}
        <label>{say("Trier par", "Sort by")}
          <select value={state.sort} onChange={(e) => change({ sort: e.target.value as State["sort"] })}>
            <option value="recentes">{say("Les plus récentes", "Most recent")}</option>
            <option value="vues">{say("Les plus regardées", "Most watched")}</option>
          </select>
        </label>
      </div>
      <h2 className="sr">{say("Résultats", "Results")}</h2>
      {results.length ? <div className="vgrid">{results.slice(0, state.shown).map((v) => <VideoCard key={v.id} video={v} />)}</div> : (
        <div className="vempty"><Icon name="search" /><h3>{say("Aucune vidéo trouvée", "No video found")}</h3><p>{say("Essayez un autre mot, ou effacez les filtres.", "Try another word, or clear the filters.")}</p></div>
      )}
      {results.length > state.shown && <p className="vmore-row"><button type="button" className="btn btn-ghost" onClick={() => setState((s) => ({ ...s, shown: s.shown + PAGE }))}>{say("Afficher plus de vidéos", "Show more videos")} ({results.length - state.shown})</button></p>}
    </>
  );
}
