"use client";

import { useRouter } from "next/navigation";
import type { PDFDocumentProxy } from "pdfjs-dist";
import { useEffect, useRef, useState } from "react";
import { pagesText } from "@/lib/course-types";
import { reply, speak, type Lang } from "@/lib/learn-text";
import { findAll, fold, loadPdfjs, PDF_ASSETS } from "./pdfjs";
import { lost, post } from "./tracker";

type Props = { resource: number; title: string; pages: number; required: number[] | null; seen: number[]; start: number; done: boolean; lang?: Lang };
const STAY = 3, EVERY = 20, ZOOMS = [0.5, 0.75, 1, 1.25, 1.5, 2, 3];
type Hits = { needle: string; pages: number[]; total: number };

/** Lecteur PDF. Une page compte comme lue après trois secondes à l'écran ; le serveur vérifie le rythme. */
export function LessonPdf({ resource, title, pages, required, seen: before, start, done: already, lang = "fr" }: Props) {
  const say = speak(lang), router = useRouter();
  const box = useRef<HTMLDivElement>(null), holder = useRef<HTMLDivElement>(null), texts = useRef<string[][]>([]), over = useRef(already), shown = useRef(0);
  const [doc, setDoc] = useState<PDFDocumentProxy | null>(null), [round, setRound] = useState(0), [failed, setFailed] = useState(false), [width, setWidth] = useState(0);
  const [page, setPage] = useState(Math.min(Math.max(start, 1), pages)), [typed, setTyped] = useState<string | null>(null), [zoom, setZoom] = useState(2), [full, setFull] = useState(false);
  const [seen, setSeen] = useState(before), [done, setDone] = useState(already), [error, setError] = useState(""), [hits, setHits] = useState<Hits | null>(null), [busy, setBusy] = useState(false);
  const total = doc?.numPages ?? pages;
  const go = (n: number) => { setTyped(null); setPage(Math.min(Math.max(n, 1), total)); box.current?.scrollTo(0, 0); };

  useEffect(() => {
    let gone = false, stop = () => {};
    (async () => {
      const [lib, r] = await Promise.all([loadPdfjs(), fetch(`/api/formations/fichier/${resource}?adresse`)]);
      if (!r.ok) throw new Error(String(r.status));
      const { url } = await r.json();
      if (gone) return;
      // Seules les pages lues sont téléchargées : utile avec une connexion lente.
      const task = lib.getDocument({ url, disableAutoFetch: true, disableStream: true, ...PDF_ASSETS });
      stop = () => { task.destroy(); };
      const d = await task.promise;
      if (!gone) { setDoc(d); setFailed(false); }
    })().catch((e) => { if (!gone) { console.error(e); setFailed(true); } });
    return () => { gone = true; setDoc(null); stop(); };
  }, [resource, round]);

  useEffect(() => {
    let wait: ReturnType<typeof setTimeout>;
    const o = new ResizeObserver(([e]) => { clearTimeout(wait); wait = setTimeout(() => setWidth(Math.floor(e.contentRect.width)), 120); });
    o.observe(box.current!);
    return () => { clearTimeout(wait); o.disconnect(); };
  }, []);

  useEffect(() => {
    if (!doc || !width) return;
    let gone = false, cancel = () => {};
    shown.current = 0;
    (async () => {
      const lib = await loadPdfjs(), p = await doc.getPage(page);
      if (gone) return;
      const viewport = p.getViewport({ scale: (ZOOMS[zoom] * width) / p.getViewport({ scale: 1 }).width }), canvas = document.createElement("canvas"), text = document.createElement("div");
      // Un téléphone refuse les images trop grandes : la netteté baisse avant.
      const sharp = Math.min(devicePixelRatio || 1, 2, Math.sqrt(16e6 / (viewport.width * viewport.height)));
      canvas.width = Math.floor(viewport.width * sharp); canvas.height = Math.floor(viewport.height * sharp);
      canvas.style.width = `${viewport.width}px`; canvas.style.height = `${viewport.height}px`;
      const drawing = p.render({ canvas, viewport, transform: sharp === 1 ? undefined : [sharp, 0, 0, sharp, 0, 0] });
      cancel = () => drawing.cancel();
      await drawing.promise;
      if (gone) return;
      text.className = "f-pdf-text"; text.style.setProperty("--total-scale-factor", String(viewport.scale));
      const layer = new lib.TextLayer({ textContentSource: await p.getTextContent(), container: text, viewport });
      await layer.render();
      if (gone || !holder.current) return;
      holder.current.style.width = canvas.style.width; holder.current.style.height = canvas.style.height;
      holder.current.replaceChildren(canvas, text);
      shown.current = page;
      if (!("highlights" in CSS)) return;
      CSS.highlights.delete("f-find");
      if (!hits) return;
      const { text: all, at } = fold(layer.textContentItemsStr), ranges = findAll(all, hits.needle).flatMap((i) => {
        const [a, from] = at[i], [b, to] = at[i + hits.needle.length - 1], one = layer.textDivs[a]?.firstChild, two = layer.textDivs[b]?.firstChild, r = new Range();
        if (!one || !two) return [];
        r.setStart(one, from); r.setEnd(two, to + 1);
        return [r];
      });
      CSS.highlights.set("f-find", new Highlight(...ranges));
      ranges[0]?.startContainer.parentElement?.scrollIntoView({ block: "nearest", inline: "nearest" });
    })().catch((e) => { if (!gone && e?.name !== "RenderingCancelledException") { console.error(e); setFailed(true); } });
    return () => { gone = true; cancel(); };
  }, [doc, page, zoom, width, hits]);

  // Temps passé sur chaque page, seulement quand elle est vraiment à l'écran.
  const now = useRef(page);
  useEffect(() => { now.current = page; }, [page]);
  useEffect(() => {
    if (!doc) return;
    let visible = false, stay = 0, last = 0, spent = 0, sent = Date.now(), sending = false, place = 0;
    const read = new Set<number>(), known = new Set(before);
    const report = async (force = false) => {
      if (sending && !force) return;
      const part = spent, list = [...read].filter((n) => !known.has(n)).slice(0, 200);
      sending = true; spent = 0; sent = Date.now(); place = now.current;
      try {
        const r = await post({ ressource: resource, secondes: part, page: place, pages: list });
        if (r.erreur) return setError(r.erreur);
        setError("");
        if (r.seen) { r.seen.forEach((n) => known.add(n)); setSeen(r.seen); }
        if (r.done && !over.current) { over.current = true; setDone(true); router.refresh(); }
      } catch { spent += part; setError(lost(lang)); } finally { sending = false; }
    };
    const eye = new IntersectionObserver(([e]) => { visible = e.isIntersecting; }, { threshold: 0.2 });
    eye.observe(box.current!);
    const tick = setInterval(() => {
      const n = shown.current;
      if (visible && !document.hidden && n && n === now.current) { spent++; stay = n === last ? stay + 1 : 1; last = n; if (stay >= STAY) read.add(n); } else stay = 0;
      const wait = Date.now() - sent, fresh = [...read].some((k) => !known.has(k));
      if ((fresh && wait >= STAY * 1000) || (wait >= EVERY * 1000 && (spent > 0 || place !== now.current))) report();
    }, 1000);
    const leave = () => { if (spent || place !== now.current) report(true); };
    addEventListener("pagehide", leave);
    report(); // le serveur mesure le temps à partir d'ici
    return () => { clearInterval(tick); eye.disconnect(); removeEventListener("pagehide", leave); leave(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- « before » : seulement l'état à l'ouverture
  }, [doc, resource, lang, router]);

  useEffect(() => {
    if (!full) return;
    const close = (e: KeyboardEvent) => { if (e.key === "Escape") setFull(false); }, old = document.body.style.overflow;
    document.body.style.overflow = "hidden"; addEventListener("keydown", close);
    return () => { document.body.style.overflow = old; removeEventListener("keydown", close); };
  }, [full]);

  async function search(word: string) {
    const needle = fold([word]).text;
    if (!doc || !needle) return setHits(null);
    setBusy(true);
    try {
      const found: number[] = [];
      let count = 0;
      for (let n = 1; n <= doc.numPages; n++) {
        texts.current[n] ??= (await (await doc.getPage(n)).getTextContent()).items.map((i) => ("str" in i ? i.str : ""));
        const k = findAll(fold(texts.current[n]).text, needle).length;
        if (k) { found.push(n); count += k; }
      }
      setHits({ needle, pages: found, total: count });
      if (found.length) go(found.find((n) => n >= page) ?? found[0]);
    } catch { setFailed(true); } finally { setBusy(false); }
  }
  const next = hits?.pages.find((n) => n > page) ?? hits?.pages[0], needed = required ?? Array.from({ length: pages }, (_, i) => i + 1), left = needed.filter((n) => !seen.includes(n));
  return (
    <div className={full ? "f-pdf f-pdf-full" : "f-pdf"} role="group" aria-label={title} onKeyDown={(e) => { if (e.target instanceof HTMLInputElement) return; if (e.key === "ArrowRight") go(page + 1); if (e.key === "ArrowLeft") go(page - 1); }}>
      <div className="f-pdf-bar">
        <span><button type="button" onClick={() => go(page - 1)} disabled={page <= 1} aria-label={say("Page précédente", "Previous page")}>‹</button>
          <label>{say("Page", "Page")} <input inputMode="numeric" value={typed ?? page} onChange={(e) => setTyped(e.target.value.replace(/\D/g, "").slice(0, 4))} onBlur={() => go(Number(typed) || page)} onKeyDown={(e) => { if (e.key === "Enter") go(Number(typed) || page); }} /></label> {say("sur", "of")} {total}
          <button type="button" onClick={() => go(page + 1)} disabled={page >= total} aria-label={say("Page suivante", "Next page")}>›</button></span>
        <span><button type="button" onClick={() => setZoom(zoom - 1)} disabled={zoom <= 0} aria-label={say("Réduire", "Zoom out")}>−</button><output aria-label="Zoom">{ZOOMS[zoom] * 100}{say(" %", "%")}</output><button type="button" onClick={() => setZoom(zoom + 1)} disabled={zoom >= ZOOMS.length - 1} aria-label={say("Agrandir", "Zoom in")}>+</button></span>
        <form role="search" onSubmit={(e) => { e.preventDefault(); search(String(new FormData(e.currentTarget).get("mot") ?? "")); }}><input type="search" name="mot" maxLength={80} aria-label={say("Chercher dans le document", "Search in the document")} placeholder={say("Chercher", "Search")} onChange={(e) => { if (!e.target.value) setHits(null); }} /><button disabled={busy || !doc}>{busy ? say("Un instant…", "One moment…") : say("Chercher", "Search")}</button></form>
        <button type="button" onClick={() => setFull(!full)}>{full ? say("Quitter le plein écran", "Exit full screen") : say("Plein écran", "Full screen")}</button>
      </div>
      {hits && <p className="f-pdf-found" role="status">{hits.total ? <>{say(`${hits.total} résultat${hits.total > 1 ? "s" : ""}, page${hits.pages.length > 1 ? "s" : ""} ${pagesText(hits.pages)}.`, `${hits.total} result${hits.total > 1 ? "s" : ""}, page${hits.pages.length > 1 ? "s" : ""} ${pagesText(hits.pages)}.`)} {hits.pages.length > 1 && <button type="button" onClick={() => go(next!)}>{say("Page de résultat suivante", "Next result page")}</button>}</> : say("Aucun résultat.", "No results.")}</p>}
      <div className="f-pdf-page" ref={box} tabIndex={0} role="region" aria-label={say(`Page ${page} sur ${total}`, `Page ${page} of ${total}`)}>
        {failed ? <p className="note note-bad" role="alert">{say("Le document ne se charge pas. Vérifiez votre connexion.", "The document does not load. Check your connection.")} <button type="button" className="btn btn-outline btn-sm" onClick={() => { setFailed(false); setRound(round + 1); }}>{say("Réessayer", "Try again")}</button></p> : !doc && <p className="meta" role="status">{say("Chargement du document…", "Loading the document…")}</p>}
        <div className="f-pdf-sheet" ref={holder} hidden={!doc || failed} />
      </div>
      <p className="meta" role="status">{error ? reply(lang, error) : done ? say("Document lu.", "Document read.") : say(`Pages lues : ${needed.length - left.length} sur ${needed.length}. À lire : ${pagesText(left)}.`, `Pages read: ${needed.length - left.length} of ${needed.length}. Still to read: ${pagesText(left)}.`)}</p>
    </div>
  );
}
