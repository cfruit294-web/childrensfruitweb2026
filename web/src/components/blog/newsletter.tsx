"use client";

import Link from "next/link";
import { useState } from "react";
import { WHATSAPP_CONTACT } from "@/lib/site";

/** Aucun service d'e-mail n'est branché : la demande part vraiment, par WhatsApp, chez l'équipe. */
export function NewsletterSection() {
  const [state, setState] = useState<{ error?: string; link?: string }>({});

  function submit(form: FormData) {
    const email = String(form.get("email") ?? "").trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return setState({ error: "Vérifiez votre adresse e-mail, par exemple nom@exemple.com." });
    const link = `https://wa.me/${WHATSAPP_CONTACT}?text=${encodeURIComponent(`Bonjour Children's Fruit,\n\nJe souhaite recevoir vos nouvelles par e-mail.\nMon adresse : ${email}`)}`;
    window.open(link, "_blank", "noopener,noreferrer");
    setState({ link });
  }

  return (
    <section className="news" aria-labelledby="news-title">
      <div className="container">
        <div>
          <h2 id="news-title">Restez en lien avec Children&apos;s Fruit</h2>
          <p>Recevez nos enseignements, nos articles et les nouvelles de nos activités.</p>
        </div>
        <form noValidate onSubmit={(e) => { e.preventDefault(); submit(new FormData(e.currentTarget)); }}>
          <div className="news-row">
            <input type="email" name="email" required maxLength={150} autoComplete="email" placeholder="Votre adresse e-mail" aria-label="Votre adresse e-mail" aria-invalid={state.error ? true : undefined} aria-describedby="news-status news-note" />
            <button className="btn btn-orange">S&apos;inscrire par WhatsApp</button>
          </div>
          <p id="news-status" role="status">
            {state.error}
            {state.link && <>Dernière étape : envoyez le message préparé dans WhatsApp. <a href={state.link} target="_blank" rel="noopener noreferrer">Ouvrir WhatsApp</a></>}
          </p>
          <p id="news-note" className="news-note">Votre adresse n&apos;est pas enregistrée sur ce site. Elle est envoyée à notre équipe avec votre message WhatsApp, uniquement pour vous écrire. Un message suffit pour vous désinscrire. <Link href="/confidentialite">Confidentialité</Link></p>
        </form>
      </div>
    </section>
  );
}
