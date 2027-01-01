"use client";

import { reply } from "@/lib/learn-text";
import { speak } from "@/lib/lang";
import { useLang } from "@/components/lang";
import Link from "@/components/link";
import { useState, useTransition } from "react";
import { joinNewsletter } from "@/app/[lang]/(site)/newsletter/actions";

export function NewsletterSection() {
  const lang = useLang(), say = speak(lang);
  const [state, setState] = useState<{ ok?: string; error?: string }>({});
  const [pending, start] = useTransition();

  function submit(form: HTMLFormElement) {
    if (pending) return;
    const fd = new FormData(form);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(fd.get("email") ?? "").trim())) return setState({ error: "Vérifiez votre adresse e-mail, par exemple nom@exemple.com." });
    start(async () => {
      let r: { ok?: string; error?: string };
      try { r = await joinNewsletter(fd); } catch { r = { error: "La connexion a été interrompue. Vérifiez votre réseau, puis réessayez." }; }
      if (r.ok) form.reset();
      setState(r);
    });
  }

  return (
    <section className="news" aria-labelledby="news-title">
      <div className="container">
        <div>
          <h2 id="news-title">{say("Restez en lien avec Children's Fruit", "Stay in touch with Children's Fruit")}</h2>
          <p>{say("Recevez nos enseignements, nos articles et les nouvelles de nos activités.", "Receive our teachings, our articles and news of our activities.")}</p>
        </div>
        <form noValidate onSubmit={(e) => { e.preventDefault(); submit(e.currentTarget); }}>
          <div className="news-row">
            <input type="email" name="email" required maxLength={150} autoComplete="email" placeholder={say("Votre adresse e-mail", "Your e-mail address")} aria-label={say("Votre adresse e-mail", "Your e-mail address")} aria-invalid={state.error ? true : undefined} aria-describedby="news-status news-note" />
            <button className="btn btn-orange" disabled={pending} aria-busy={pending}>{pending ? say("Un instant…", "One moment…") : say("S'inscrire", "Subscribe")}</button>
          </div>
          <div hidden><input name="site" tabIndex={-1} autoComplete="off" aria-hidden="true" /></div>
          <p id="news-status" role="status">{reply(lang, state.error ?? state.ok ?? "")}</p>
          <p id="news-note" className="news-note">{say("Votre adresse sert uniquement à vous envoyer nos nouvelles. Vous pouvez vous désinscrire à tout moment.", "Your address is only used to send you our news. You can unsubscribe at any time.")} <Link href="/confidentialite">{say("Confidentialité", "Privacy")}</Link></p>
        </form>
      </div>
    </section>
  );
}
