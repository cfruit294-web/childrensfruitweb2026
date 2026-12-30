"use client";

import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { WHATSAPP_CONTACT } from "@/lib/site";

const SUBJECTS: Record<string, string> = {
  question: "Une question",
  evenement: "Participer à un événement",
};

/** Le message part par WhatsApp : aucune donnée n'est stockée sur le site. */
function Form({ subject = "question" }: { subject?: string }) {
  function submit(form: FormData) {
    const get = (k: string) => String(form.get(k) ?? "").trim();
    const text = [
      "Bonjour Children's Fruit,",
      `Sujet : ${SUBJECTS[get("subject")] ?? SUBJECTS.question}`,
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
      <label>Sujet<select name="subject" defaultValue={Object.hasOwn(SUBJECTS, subject) ? subject : "question"}>{Object.entries(SUBJECTS).map(([id, label]) => <option key={id} value={id}>{label}</option>)}</select></label>
      <label>Votre nom<input name="name" required maxLength={100} autoComplete="name" /></label>
      <label>Organisation (facultatif)<input name="organization" maxLength={150} autoComplete="organization" /></label>
      <label>E-mail (facultatif)<input name="email" type="email" maxLength={150} autoComplete="email" /></label>
      <label>Message<textarea name="message" required rows={5} maxLength={1000} /></label>
      <button className="btn btn-orange">Envoyer par WhatsApp</button>
      <p className="meta">WhatsApp s&apos;ouvre avec votre message prêt à envoyer.</p>
    </form>
  );
}

/** /partenariat?sujet=evenement ouvre le formulaire avec le bon sujet. */
function FormFromUrl() {
  const subject = useSearchParams().get("sujet") ?? undefined;
  return <Form key={subject} subject={subject} />;
}

export const ContactForm = () => <Suspense fallback={<Form />}><FormFromUrl /></Suspense>;
