"use client";

import { WHATSAPP_CONTACT } from "@/lib/site";

/** Le message part par WhatsApp : aucune donnée n'est stockée sur le site. */
export function ContactForm() {
  function submit(form: FormData) {
    const get = (k: string) => String(form.get(k) ?? "").trim();
    const text = [
      "Bonjour Children's Fruit,",
      get("message"),
      `Nom : ${get("name")}`,
      get("organization") && `Organisation : ${get("organization")}`,
      get("email") && `E-mail : ${get("email")}`,
    ].filter(Boolean).join("\n\n");
    window.open(`https://wa.me/${WHATSAPP_CONTACT}?text=${encodeURIComponent(text)}`, "_blank", "noopener,noreferrer");
  }
  return (
    <form className="panel form" onSubmit={(e) => { e.preventDefault(); submit(new FormData(e.currentTarget)); }}>
      <h2>Écrivez-nous</h2>
      <label>Votre nom<input name="name" required maxLength={100} autoComplete="name" /></label>
      <label>Organisation (facultatif)<input name="organization" maxLength={150} autoComplete="organization" /></label>
      <label>E-mail (facultatif)<input name="email" type="email" maxLength={150} autoComplete="email" /></label>
      <label>Message<textarea name="message" required rows={5} maxLength={1000} /></label>
      <button className="btn btn-orange">Envoyer par WhatsApp</button>
      <p className="meta">WhatsApp s&apos;ouvre avec votre message prêt à envoyer.</p>
    </form>
  );
}
