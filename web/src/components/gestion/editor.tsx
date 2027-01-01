"use client";

import { useId, useRef, useState } from "react";
import { sendPhoto } from "@/app/gestion/contenus/actions";

/** Photo réduite à 1600 points, sans les données cachées de l'appareil (lieu, date). */
async function shrink(file: File): Promise<File> {
  const image = await createImageBitmap(file, { imageOrientation: "from-image" }), k = Math.min(1, 1600 / Math.max(image.width, image.height)), canvas = document.createElement("canvas");
  canvas.width = Math.round(image.width * k); canvas.height = Math.round(image.height * k);
  const c = canvas.getContext("2d")!;
  c.fillStyle = "#fff"; c.fillRect(0, 0, canvas.width, canvas.height); c.drawImage(image, 0, 0, canvas.width, canvas.height);
  const blob = await new Promise<Blob | null>((ok) => canvas.toBlob(ok, "image/jpeg", 0.85));
  return new File([blob!], `${file.name.replace(/\.[^.]*$/, "")}.jpg`, { type: "image/jpeg" });
}
async function upload(file: File): Promise<{ link?: string; error?: string }> {
  let small: File;
  try { small = await shrink(file); } catch { return { error: "Cette photo ne se lit pas. Choisissez une image JPG, PNG ou WebP." }; }
  const fd = new FormData();
  fd.set("file", small);
  try { return await sendPhoto(fd); } catch { return { error: "La connexion a été interrompue. Réessayez." }; }
}
function usePhoto(done: (link: string) => void) {
  const [state, setState] = useState({ busy: false, error: "" });
  return { ...state, async pick(e: React.ChangeEvent<HTMLInputElement>) {
    const input = e.currentTarget, file = input.files?.[0];
    if (!file || state.busy) return;
    setState({ busy: true, error: "" });
    const r = await upload(file);
    input.value = "";
    setState({ busy: false, error: r.link ? "" : r.error ?? "L'envoi a échoué." });
    if (r.link) done(r.link);
  } };
}

export function PhotoField({ name, label, value, hint }: { name: string; label: string; value: string; hint?: string }) {
  const [src, setSrc] = useState(value), photo = usePhoto(setSrc);
  return (
    <div className="c-photo">
      <input type="hidden" name={name} value={src} />
      {/* eslint-disable-next-line @next/next/no-img-element -- photo privée tant qu'elle n'est pas publiée */}
      {src && <img src={src} alt="Photo choisie" />}
      <label>{label}<input type="file" accept="image/*" onChange={photo.pick} disabled={photo.busy} />{hint && <small>{hint}</small>}</label>
      <p role="status" className="meta">{photo.busy ? "Envoi de la photo…" : photo.error}</p>
    </div>
  );
}

const TOOLS: [string, string, string, string][] = [["Titre", "\n## ", "\n", "Titre de partie"], ["Gras", "**", "**", "texte important"], ["Italique", "*", "*", "texte"], ["Liste", "\n- ", "\n", "élément"], ["Citation", "\n> ", "\n", "phrase"], ["Verset", "\n> [!VERSET]\n> ", "\n", "Texte du verset (Jean 3:16)"]];
export function Editor({ name, label, value, hint, rows = 16, required }: { name: string; label: string; value: string; hint?: string; rows?: number; required?: boolean }) {
  const area = useRef<HTMLTextAreaElement>(null), [ask, setAsk] = useState<"" | "link" | "video">(""), [url, setUrl] = useState(""), [error, setError] = useState("");
  const put = (before: string, after = "", fallback = "") => {
    const t = area.current!, from = t.selectionStart, text = t.value.slice(from, t.selectionEnd) || fallback;
    t.setRangeText(before + text + after, from, t.selectionEnd, "end");
    t.focus();
    if (text) t.setSelectionRange(from + before.length, from + before.length + text.length);
  };
  const photo = usePhoto((link) => put(`\n\n![Description de la photo](${link})\n\n`));
  const insert = () => {
    const link = url.trim();
    if (ask === "video" ? !/^https:\/\/((www\.)?youtube\.com\/watch\?v=|youtu\.be\/)[\w-]{11}/.test(link) : !/^(https?:\/\/|\/)\S+$/.test(link)) return setError(ask === "video" ? "Collez un lien YouTube, par exemple https://youtu.be/…" : "Un lien commence par https:// ou par /");
    if (ask === "video") put(`\n\n${link}\n\n`); else put("[", `](${link})`, "texte du lien");
    setAsk(""); setUrl(""); setError("");
  };
  const id = useId();
  return (
    <div className="c-editor">
      <label htmlFor={id}>{label}</label>
      <div className="c-tools" role="group" aria-label={`Mise en forme, ${label.toLowerCase()}`}>
        {TOOLS.map(([title, a, b, c]) => <button key={title} type="button" onClick={() => put(a, b, c)}>{title}</button>)}
        <button type="button" aria-expanded={ask === "link"} onClick={() => setAsk(ask === "link" ? "" : "link")}>Lien</button>
        <button type="button" aria-expanded={ask === "video"} onClick={() => setAsk(ask === "video" ? "" : "video")}>Vidéo YouTube</button>
        <label className="c-pic">{photo.busy ? "Envoi…" : "Photo"}<input type="file" accept="image/*" onChange={photo.pick} disabled={photo.busy} /></label>
      </div>
      {ask && <div className="c-ask"><label>{ask === "video" ? "Lien de la vidéo YouTube" : "Adresse du lien"}<input value={url} onChange={(e) => setUrl(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); insert(); } }} /></label><button type="button" className="btn btn-outline btn-sm" onClick={insert}>Insérer</button></div>}
      {(error || photo.error) && <p className="note note-bad" role="alert">{error || photo.error}</p>}
      <textarea ref={area} id={id} name={name} rows={rows} maxLength={60000} defaultValue={value} required={required} />
      {hint && <small>{hint}</small>}
    </div>
  );
}
