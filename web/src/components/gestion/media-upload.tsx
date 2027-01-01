"use client";

import { useEffect, useRef, useState } from "react";
import { cancelFile, finishFile, prepareFile } from "@/app/gestion/formations/actions";
import { loadPdfjs, PDF_ASSETS } from "@/components/formations/pdfjs";
import { sizeText } from "@/lib/course-types";

class Refusal extends Error {}
const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));
const UNREADABLE = "Votre navigateur ne peut pas lire cette vidéo. Enregistrez-la en MP4 (H.264), puis recommencez.";

/** Durée et miniature. Une vidéo que ce navigateur ne lit pas ne serait pas lue non plus par les étudiants. */
async function readMovie(file: File) {
  const v = document.createElement("video"), url = URL.createObjectURL(file);
  const until = (name: string) => new Promise<void>((yes, no) => { const t = setTimeout(() => no(new Refusal(UNREADABLE)), 20_000); v.addEventListener(name, () => { clearTimeout(t); yes(); }, { once: true }); v.addEventListener("error", () => { clearTimeout(t); no(new Refusal(UNREADABLE)); }, { once: true }); });
  try {
    v.muted = true; v.playsInline = true; v.preload = "auto";
    const ready = until("loadeddata");
    v.src = url;
    await ready;
    if (!v.videoWidth || !Number.isFinite(v.duration)) throw new Refusal(UNREADABLE);
    const seconds = Math.max(1, Math.round(v.duration)), moved = until("seeked");
    v.currentTime = Math.min(3, v.duration / 3);
    await moved;
    const c = document.createElement("canvas"), k = Math.min(1, 960 / v.videoWidth);
    c.width = Math.round(v.videoWidth * k); c.height = Math.round(v.videoHeight * k);
    c.getContext("2d")!.drawImage(v, 0, 0, c.width, c.height);
    return { seconds, poster: await new Promise<Blob | null>((r) => c.toBlob(r, "image/jpeg", 0.8)) };
  } finally { v.removeAttribute("src"); v.load(); URL.revokeObjectURL(url); }
}
async function countPages(file: File) {
  const lib = await loadPdfjs(), task = lib.getDocument({ data: new Uint8Array(await file.arrayBuffer()), ...PDF_ASSETS });
  try { return (await task.promise).numPages; } catch (e) { throw new Refusal((e as Error).name === "PasswordException" ? "Ce PDF est protégé par un mot de passe. Enregistrez-le sans mot de passe." : "Ce fichier n'est pas un PDF lisible."); } finally { await task.destroy(); }
}

const CHECK = "Contrôle du fichier…"; // trop tard pour annuler
type Job = { stopped: boolean; calls: Set<XMLHttpRequest>; media?: string };
/** Envoie les morceaux, trois à la fois. Une coupure de réseau fait seulement réessayer le morceau en cours. */
async function sendParts(file: File, urls: string[], job: Job, onSent: (n: number) => void) {
  const size = 10 * 1024 * 1024, tags: string[] = [], sent = urls.map(() => 0);
  let next = 0, arrived = false;
  const send = (i: number) => new Promise<{ status: number; tag: string | null }>((done) => {
    const x = new XMLHttpRequest(), end = (status: number, tag: string | null = null) => { job.calls.delete(x); done({ status, tag }); };
    job.calls.add(x);
    x.open("PUT", urls[i]);
    x.upload.onprogress = (e) => { sent[i] = e.loaded; onSent(sent.reduce((a, b) => a + b, 0)); };
    x.onload = () => end(x.status, x.getResponseHeader("ETag"));
    x.onerror = x.onabort = x.ontimeout = () => end(0);
    x.timeout = 15 * 60_000;
    x.send(file.slice(i * size, (i + 1) * size));
  });
  const worker = async () => {
    while (next < urls.length) {
      const i = next++;
      for (let n = 1; ; n++) {
        if (job.stopped) return;
        const r = await send(i);
        if (job.stopped) return;
        if (r.status === 200 && r.tag) { arrived = true; tags[i] = r.tag; break; }
        if (r.status === 200) throw new Refusal("Le stockage ne confirme pas l'envoi. Dans la règle CORS du bucket, il manque ETag.");
        if (r.status >= 400 && r.status < 500 && r.status !== 408 && r.status !== 429) throw new Refusal(`Le stockage a refusé le fichier (${r.status}). Recommencez.`);
        if (n >= (arrived ? 10 : 3)) throw new Refusal(arrived ? "La connexion est coupée depuis trop longtemps. Recommencez l'envoi." : "Le fichier ne part pas. Vérifiez votre connexion, puis la règle CORS du bucket Cloudflare.");
        sent[i] = 0;
        await pause(Math.min(30_000, 1000 * 2 ** n));
      }
    }
  };
  await Promise.all([worker(), worker(), worker()]);
  return tags;
}

/** replace : la ressource dont le fichier change. */
export function MediaUpload({ lesson, limits, replace }: { lesson: number; limits: { video: number; pdf: number }; replace?: number }) {
  const [step, setStep] = useState(""), [percent, setPercent] = useState<number | null>(null), [note, setNote] = useState<{ ok?: string; error?: string }>({});
  const job = useRef<Job | null>(null);
  useEffect(() => {
    if (!step) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    addEventListener("beforeunload", warn);
    return () => removeEventListener("beforeunload", warn);
  }, [step]);
  const stop = (j: Job) => { j.stopped = true; j.calls.forEach((x) => x.abort()); if (j.media) cancelFile(j.media).catch(() => undefined); };
  useEffect(() => () => { if (job.current) stop(job.current); }, []);

  async function start(form: HTMLFormElement) {
    if (job.current) return;
    const fd = new FormData(form), file = fd.get("file");
    if (!(file instanceof File) || !file.size) return setNote({ error: "Choisissez un fichier." });
    const kind = file.type === "application/pdf" || /\.pdf$/i.test(file.name) ? "pdf" : file.type === "video/mp4" || /\.(mp4|m4v)$/i.test(file.name) ? "mp4" : "", max = kind === "pdf" ? limits.pdf : limits.video;
    if (!kind) return setNote({ error: "Choisissez une vidéo MP4 ou un fichier PDF." });
    if (file.size > max * 1024 * 1024) return setNote({ error: `Ce fichier fait ${sizeText(file.size)}. La limite est de ${max} Mo.` });
    const j: Job = { stopped: false, calls: new Set() };
    job.current = j; setNote({}); setStep("Lecture du fichier…");
    try {
      fd.delete("file");
      if (kind === "mp4") { const m = await readMovie(file); fd.set("seconds", String(m.seconds)); if (m.poster) fd.set("poster", m.poster, "miniature.jpg"); } else fd.set("pages", String(await countPages(file)));
      if (j.stopped) return;
      const r = await prepareFile(lesson, kind, file.name, file.size);
      if (!r.media || !r.urls) throw new Refusal(r.error ?? "L'envoi n'a pas pu commencer.");
      j.media = r.media;
      if (j.stopped) return stop(j);
      setStep("Envoi du fichier. Gardez cette page ouverte."); setPercent(0);
      const tags = await sendParts(file, r.urls, j, (n) => setPercent(Math.min(100, Math.floor((n / file.size) * 100))));
      if (j.stopped) return;
      setStep(CHECK); setPercent(null);
      const end = await finishFile(lesson, r.media, tags, fd, replace ?? null);
      if (end.error) throw new Refusal(end.error);
      j.media = undefined; form.reset(); setNote({ ok: end.ok });
    } catch (e) {
      if (j.stopped) return;
      stop(j);
      setNote({ error: e instanceof Refusal ? e.message : "La connexion a été interrompue. Vérifiez votre réseau, puis réessayez." });
    } finally { if (job.current === j) { job.current = null; setStep(""); setPercent(null); } }
  }
  return (
    <form className="form" onSubmit={(e) => { e.preventDefault(); start(e.currentTarget); }}>
      <label>Fichier<input type="file" name="file" accept="video/mp4,application/pdf,.mp4,.m4v,.pdf" required disabled={Boolean(step)} /><small>Vidéo MP4 : {limits.video} Mo au maximum. PDF : {limits.pdf} Mo au maximum.</small></label>
      <label>Titre (facultatif)<input name="title" maxLength={150} /><small>{replace ? "Vide : le titre actuel." : "Vide : le nom du fichier."}</small></label>
      {!replace && <label className="check"><input type="checkbox" name="required" defaultChecked /> Obligatoire pour terminer la leçon</label>}
      {step && <div role="status"><p>{step}{percent !== null && ` ${percent} %`}</p>{percent !== null && <progress max={100} value={percent} aria-label="Envoi" />}</div>}
      {(note.ok || note.error) && <p className={note.error ? "note note-bad" : "note note-ok"} role={note.error ? "alert" : "status"}>{note.error ?? note.ok}</p>}
      {step === CHECK ? null : step ? <button type="button" className="btn btn-outline" onClick={() => { if (job.current) stop(job.current); job.current = null; setStep(""); setPercent(null); setNote({ error: "Envoi annulé." }); }}>Annuler l&apos;envoi</button> : <button className="btn btn-green">{replace ? "Remplacer le fichier" : "Ajouter le fichier"}</button>}
    </form>
  );
}
