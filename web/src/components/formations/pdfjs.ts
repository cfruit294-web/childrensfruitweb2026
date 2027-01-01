/** Lecteur PDF de Mozilla, chargé seulement quand on en a besoin. Ses fichiers sont copiés dans public/pdfjs. */
export async function loadPdfjs() {
  const lib = await import("pdfjs-dist/legacy/build/pdf.mjs");
  lib.GlobalWorkerOptions.workerSrc = "/pdfjs/pdf.worker.min.mjs";
  return lib;
}
export const PDF_ASSETS = { cMapUrl: "/pdfjs/cmaps/", standardFontDataUrl: "/pdfjs/standard_fonts/", wasmUrl: "/pdfjs/wasm/" };

/** Texte sans espaces, accents ni majuscules, avec la place de chaque lettre : « Bénédiction » se trouve en écrivant « benediction ». */
export function fold(parts: string[]) {
  let text = "";
  const at: [part: number, offset: number][] = [];
  parts.forEach((s, i) => { for (let k = 0; k < s.length; k++) { const c = s[k].normalize("NFD")[0].toLowerCase()[0]; if (/\s/.test(c)) continue; text += c; at.push([i, k]); } });
  return { text, at };
}
export function findAll(text: string, needle: string) {
  const out: number[] = [];
  if (needle) for (let i = text.indexOf(needle); i >= 0; i = text.indexOf(needle, i + needle.length)) out.push(i);
  return out;
}
