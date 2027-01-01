"use client";

import type { Say } from "@/lib/lang";
import { useSay } from "@/components/lang";
import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { WHATSAPP_CONTACT } from "@/lib/site";

const subjects = (say: Say): Record<string, string> => ({
  question: say("Une question", "A question"),
  evenement: say("Participer à un événement", "Attending an event"),
});

/** Le message part par WhatsApp : aucune donnée n'est stockée sur le site. */
function Form({ subject = "question" }: { subject?: string }) {
  const say = useSay(), SUBJECTS = subjects(say);
  function submit(form: FormData) {
    const get = (k: string) => String(form.get(k) ?? "").trim();
    const text = [
      say("Bonjour Children's Fruit,", "Hello Children's Fruit,"),
      `${say("Sujet :", "Subject:")} ${SUBJECTS[get("subject")] ?? SUBJECTS.question}`,
      get("message"),
      `${say("Nom :", "Name:")} ${get("name")}`,
      get("organization") && `${say("Organisation :", "Organisation:")} ${get("organization")}`,
      get("email") && `${say("E-mail :", "E-mail:")} ${get("email")}`,
    ].filter(Boolean).join("\n\n");
    window.open(`https://wa.me/${WHATSAPP_CONTACT}?text=${encodeURIComponent(text)}`, "_blank", "noopener,noreferrer");
  }
  return (
    <form className="panel form" onSubmit={(e) => { e.preventDefault(); submit(new FormData(e.currentTarget)); }}>
      <h2>{say("Écrivez-nous", "Write to us")}</h2>
      <label>{say("Sujet", "Subject")}<select name="subject" defaultValue={Object.hasOwn(SUBJECTS, subject) ? subject : "question"}>{Object.entries(SUBJECTS).map(([id, label]) => <option key={id} value={id}>{label}</option>)}</select></label>
      <label>{say("Votre nom", "Your name")}<input name="name" required maxLength={100} autoComplete="name" /></label>
      <label>{say("Organisation (facultatif)", "Organisation (optional)")}<input name="organization" maxLength={150} autoComplete="organization" /></label>
      <label>{say("E-mail (facultatif)", "E-mail (optional)")}<input name="email" type="email" maxLength={150} autoComplete="email" /></label>
      <label>Message<textarea name="message" required rows={5} maxLength={1000} /></label>
      <button className="btn btn-orange">{say("Envoyer par WhatsApp", "Send with WhatsApp")}</button>
      <p className="meta">{say("WhatsApp s'ouvre avec votre message prêt à envoyer.", "WhatsApp opens with your message ready to send.")}</p>
    </form>
  );
}

/** /partenariat?sujet=evenement ouvre le formulaire avec le bon sujet. */
function FormFromUrl() {
  const subject = useSearchParams().get("sujet") ?? undefined;
  return <Form key={subject} subject={subject} />;
}

export const ContactForm = () => <Suspense fallback={<Form />}><FormFromUrl /></Suspense>;
