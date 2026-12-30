"use client";

import { SocialIcon } from "@/components/social-icon";
import { toast } from "@/components/toaster";
import { Icon } from "@/components/video/icon";

export function ShareArticle({ title, url, lang }: { title: string; url: string; lang: "fr" | "en" }) {
  const u = encodeURIComponent(url), t = encodeURIComponent(title);
  const targets = [
    { id: "facebook", name: "Facebook", href: `https://www.facebook.com/sharer/sharer.php?u=${u}` },
    { id: "whatsapp", name: "WhatsApp", href: `https://wa.me/?text=${t}%20${u}` },
    { id: "x", name: "X", href: `https://x.com/intent/post?text=${t}&url=${u}` },
  ] as const;
  const fr = lang === "fr";
  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      toast(fr ? "Lien copié" : "Link copied");
    } catch {
      prompt(fr ? "Copiez ce lien :" : "Copy this link:", url);
    }
  }
  return (
    <div className="share">
      <h2>{fr ? "Partager cet article" : "Share this article"}</h2>
      <ul>
        {targets.map((s) => <li key={s.id}><a href={s.href} target="_blank" rel="noopener noreferrer"><SocialIcon name={s.id} />{s.name}</a></li>)}
        <li><button type="button" onClick={copy}><Icon name="link" />{fr ? "Copier le lien" : "Copy link"}</button></li>
      </ul>
    </div>
  );
}
