import { speak, to, type Lang } from "@/lib/lang";
import { toast } from "@/components/toaster";

export async function share(title: string, href: string, lang: Lang) {
  const url = new URL(to(lang, href), location.origin).href;
  if (navigator.share && matchMedia("(pointer: coarse)").matches) {
    // Refermer la fenêtre de partage n'est pas une erreur.
    await navigator.share({ title, url }).catch(() => {});
    return;
  }
  try {
    await navigator.clipboard.writeText(url);
    toast(speak(lang)("Lien copié", "Link copied"));
  } catch {
    prompt(speak(lang)("Copiez ce lien :", "Copy this link:"), url);
  }
}
