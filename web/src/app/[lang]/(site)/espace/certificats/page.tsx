import { reply } from "@/lib/learn-text";
import { speak } from "@/lib/lang";
import { getLang, getSay } from "@/lib/lang-server";
import type { Metadata } from "next";
import Link from "@/components/link";
import { ActionForm } from "@/components/dons/action-form";
import { Badge } from "@/components/dons/fields";
import { NameCheck, NameFields } from "@/components/formations/official-name";
import { day, Facts, Fold } from "@/components/gestion/ui";
import { requireUser } from "@/lib/auth";
import { MY_STATES, NAME_NOTICE } from "@/lib/certificate-types";
import { getName, listCertificates } from "@/lib/certificates";
import { saveName } from "./actions";

export async function generateMetadata(): Promise<Metadata> {
  const say = await getSay();
  return { title: say("Mes certificats", "My certificates") };
}
export default async function Page() {
  const lang = await getLang(), say = speak(lang);
  const user = await requireUser(), [name, all] = await Promise.all([getName(user.id), listCertificates({ user: user.id, size: 100 })]);
  const form = <><p>{reply(lang, NAME_NOTICE)}</p><ActionForm action={saveName} submit={say("Confirmer mon nom", "Confirm my name")} button="btn btn-gold"><NameFields name={name} /><NameCheck /></ActionForm></>;
  return (
    <><h1>{say("Mes certificats", "My certificates")}</h1>
      {!name.confirmed ? <section className="panel"><h2>{say("Vérifiez votre nom", "Check your name")}</h2>{form}</section>
        : <section className="panel"><h2>{say("Mon nom officiel", "My official name")}</h2><p><strong>{name.official_name}</strong></p>{name.locked ? <p className="meta">{say("Un certificat porte déjà ce nom. Pour le corriger, contactez notre équipe.", "A certificate already carries this name. To correct it, contact our team.")}</p> : <details><summary>{say("Corriger mon nom", "Correct my name")}</summary>{form}</details>}</section>}
      {all.length ? <ul className="e-missions">{all.map((c) => { const [badge, label, help] = MY_STATES[c.status]; return (
        <li key={c.id} className="panel e-mission"><p><Badge status={badge}>{reply(lang, label)}</Badge></p><h2 lang={c.language}>{c.course_title}</h2><p>{reply(lang, help)}</p>
          <Facts rows={[[say("Nom", "Name"), c.name], [say("Formation réussie le", "Course passed on"), day(c.achieved_on, lang)], [say("Délivré le", "Issued on"), c.issued_at && day(c.issued_at, lang)], [say("Numéro du registre", "Register number"), c.number]]} />
          {c.status === "issued" && <p className="cert-code">{say("Numéro de vérification", "Verification number")} <strong>{c.code}</strong></p>}
          {c.status === "issued" && c.file_id && <p className="cert-links"><a className="btn btn-green btn-sm" href={`/espace/certificats/${c.id}/pdf`}>{say("Télécharger le PDF", "Download the PDF")}</a> <Link className="btn btn-outline btn-sm" href={`/certificat/${c.public_id}`}>{say("Vérifier mon certificat", "Verify my certificate")}</Link></p>}{c.status === "issued" && <p className="meta">{say("Donnez le numéro de vérification seulement aux personnes à qui vous voulez montrer ce certificat : il affiche votre nom et le document.", "Only give the verification number to people you want to show this certificate to: it displays your name and the document.")}</p>}</li>); })}</ul>
        : <p className="panel">{say("Vous n'avez pas encore de certificat. Il est demandé automatiquement quand vous réussissez l'examen final d'une formation avec certificat.", "You have no certificate yet. It is requested automatically when you pass the final exam of a course with a certificate.")}</p>}
      <Fold title={say("Comment un certificat est-il délivré ?", "How is a certificate issued?")}><ol><li>{say("Vous terminez la formation et vous réussissez l'examen final.", "You complete the course and pass the final exam.")}</li><li>{say("Le Fondateur donne son accord.", "The Founder gives approval.")}</li><li>{say("Le Vice-président donne le sien.", "The Vice-President gives approval.")}</li><li>{say("Le certificat est créé avec son numéro et ses signatures. Vous recevez un message.", "The certificate is created with its number and signatures. You receive a message.")}</li></ol></Fold></>
  );
}
