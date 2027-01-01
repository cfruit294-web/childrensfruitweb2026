"use client";

import { useSay } from "@/components/lang";
import { useEffect, useRef, useState } from "react";
import { loadPdfjs, PDF_ASSETS } from "./pdfjs";

/** Le certificat affiché dans la page. Si l'affichage échoue, les deux liens restent. */
export function CertificateView({ url, label }: { url: string; label: string }) {
  const say = useSay();
  const canvas = useRef<HTMLCanvasElement>(null), [state, setState] = useState<"wait" | "ok" | "failed">("wait");
  useEffect(() => {
    let gone = false, stop = () => {};
    (async () => {
      const lib = await loadPdfjs();
      if (gone) return;
      const task = lib.getDocument({ url, ...PDF_ASSETS });
      stop = () => { task.destroy(); };
      const page = await (await task.promise).getPage(1);
      if (gone || !canvas.current) return;
      // Deux fois la taille du PDF : net sur un téléphone comme sur un grand écran.
      const viewport = page.getViewport({ scale: 2 });
      canvas.current.width = viewport.width; canvas.current.height = viewport.height;
      await page.render({ canvas: canvas.current, viewport }).promise;
      if (!gone) setState("ok");
    })().catch((e) => { if (!gone) { console.error(e); setState("failed"); } });
    return () => { gone = true; stop(); };
  }, [url]);
  return (
    <section className="cert-view" aria-label={say("Le certificat", "The certificate")}>
      {state !== "ok" && <p className="meta" role="status">{state === "wait" ? say("Le certificat s'affiche…", "Loading the certificate…") : say("Le certificat ne peut pas s'afficher ici. Ouvrez le PDF.", "The certificate cannot be displayed here. Open the PDF.")}</p>}
      <canvas ref={canvas} role="img" aria-label={label} hidden={state === "failed"} />
      <p className="cert-links"><a className="btn btn-green btn-sm" href={url} target="_blank" rel="noopener">{say("Ouvrir le PDF", "Open the PDF")}</a> <a className="btn btn-outline btn-sm" href={`${url}?telecharger`}>{say("Télécharger", "Download")}</a></p>
    </section>
  );
}
