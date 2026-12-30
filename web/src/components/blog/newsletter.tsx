"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { joinNewsletter } from "@/app/(site)/newsletter/actions";

export function NewsletterSection() {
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
          <h2 id="news-title">Restez en lien avec Children&apos;s Fruit</h2>
          <p>Recevez nos enseignements, nos articles et les nouvelles de nos activités.</p>
        </div>
        <form noValidate onSubmit={(e) => { e.preventDefault(); submit(e.currentTarget); }}>
          <div className="news-row">
            <input type="email" name="email" required maxLength={150} autoComplete="email" placeholder="Votre adresse e-mail" aria-label="Votre adresse e-mail" aria-invalid={state.error ? true : undefined} aria-describedby="news-status news-note" />
            <button className="btn btn-orange" disabled={pending} aria-busy={pending}>{pending ? "Un instant…" : "S'inscrire"}</button>
          </div>
          <div hidden><input name="site" tabIndex={-1} autoComplete="off" aria-hidden="true" /></div>
          <p id="news-status" role="status">{state.error ?? state.ok}</p>
          <p id="news-note" className="news-note">Votre adresse sert uniquement à vous envoyer nos nouvelles. Vous pouvez vous désinscrire à tout moment. <Link href="/confidentialite">Confidentialité</Link></p>
        </form>
      </div>
    </section>
  );
}
