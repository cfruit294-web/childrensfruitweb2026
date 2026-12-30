import { toast } from "@/components/toaster";

export async function share(title: string, href: string) {
  const url = new URL(href, location.origin).href;
  if (navigator.share && matchMedia("(pointer: coarse)").matches) {
    // Refermer la fenêtre de partage n'est pas une erreur.
    await navigator.share({ title, url }).catch(() => {});
    return;
  }
  try {
    await navigator.clipboard.writeText(url);
    toast("Lien copié");
  } catch {
    prompt("Copiez ce lien :", url);
  }
}
