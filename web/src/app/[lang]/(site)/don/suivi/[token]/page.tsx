import { reply } from "@/lib/learn-text";
import { speak } from "@/lib/lang";
import { getLang, getSay } from "@/lib/lang-server";
import type { Metadata } from "next";
import Link from "@/components/link";
import { notFound } from "next/navigation";
import { ActionForm } from "@/components/dons/action-form";
import { DonationSummary } from "@/components/dons/donation-status";
import { Badge, currencyOptions, Field, Select } from "@/components/dons/fields";
import { today } from "@/lib/accounting";
import { getUser, readTracking } from "@/lib/auth";
import { hasDb, q } from "@/lib/db";
import { PROOF_STATUSES } from "@/lib/donation-labels";
import { getDonation, getProofs } from "@/lib/donations";
import { formatMoney, toInput } from "@/lib/money";
import { getCurrencies } from "@/lib/settings";
import { formatDate, WHATSAPP_DONATION } from "@/lib/site";
import { attach, sendProof } from "../../actions";

export async function generateMetadata(): Promise<Metadata> {
  const say = await getSay();
  return { title: say("Suivi de mon don", "Track my donation"), robots: { index: false, follow: false }, referrer: "same-origin" };
}

type Method = { id: number; name: string; description: string; country: string; recipient: string; identifier: string; instructions: string };

export default async function Page({ params, searchParams }: PageProps<"/[lang]/don/suivi/[token]">) {
  const lang = await getLang(), say = speak(lang);
  const { token } = await params;
  const query = await searchParams;
  const ref = hasDb() ? readTracking(token) : null;
  const d = ref && (await getDonation("ref", ref));
  if (!d) notFound();
  const [proofs, methods, currencies, user] = await Promise.all([
    getProofs(d.id),
    q<Method>("select id, name, description, country, recipient, identifier, instructions from payment_methods where active and currency = $1 order by country, name", [d.currency]),
    getCurrencies(), getUser(),
  ]);
  const open = d.status !== "verified" && d.status !== "cancelled" && !d.validating;
  const receipt = d.receipt_id && !d.receipt_revoked;
  return (
    <div className="don section"><div className="container narrow-2">
      {query.merci && <p className="note note-ok" role="status">{say("Merci pour votre générosité. Votre intention de don est bien enregistrée.", "Thank you for your generosity. Your pledge has been recorded.")} {methods.length ? say("Voici comment envoyer votre don.", "Here is how to send your donation.") : say("Notre équipe vous contactera avec les moyens de paiement disponibles.", "Our team will contact you with the available payment methods.")}</p>}
      {query.preuve && d.status === "proof_submitted" && <p className="note note-ok" role="status">{say("Votre preuve est bien reçue. Notre équipe va vérifier que l'argent est arrivé.", "We have received your proof. Our team will check that the money has arrived.")}</p>}
      <h1>{say("Suivi de mon don", "Track my donation")}</h1>
      <p>{say("Gardez l'adresse de cette page : elle est personnelle et permet de suivre votre don, d'envoyer la preuve et de télécharger la décharge.", "Keep the address of this page: it is personal and lets you follow your donation, send the proof and download the receipt.")}</p>
      <div className="panel">
        <DonationSummary d={d} />
        {d.status_note && <p className="note note-warn"><strong>{say("Message de notre équipe :", "Message from our team:")}</strong> {d.status_note}</p>}
        {d.validating && <p className="note note-ok">{say("Votre paiement a été vérifié par notre équipe. Il attend la validation finale : vous recevrez ensuite votre décharge.", "Our team has checked your payment. It is awaiting final approval: you will then receive your receipt.")}</p>}
        {receipt && (d.receipt_file
          ? <a className="btn btn-gold" href={`/don/suivi/${encodeURIComponent(token)}/decharge`}>{say("Télécharger ma décharge (PDF)", "Download my receipt (PDF, in French)")}</a>
          : <p className="note note-warn">{say("Votre don est confirmé. Le document PDF est en préparation : il apparaîtra ici.", "Your donation is confirmed. The PDF document is being prepared: it will appear here.")}</p>)}
      </div>

      {open && (
        <>
          <h2>{say("1. Envoyer le don", "1. Send the donation")}</h2>
          {methods.length ? (
            <ul className="methods">
              {methods.map((m) => (
                <li key={m.id} className="panel"><h3>{m.name}</h3><p className="meta">{[m.country, m.description].filter(Boolean).join(" · ")}</p>
                  {m.identifier && <p className="number">{m.identifier}</p>}<p>{say("Au nom de :", "In the name of:")} <strong>{m.recipient}</strong></p>{m.instructions && <p>{m.instructions}</p>}</li>
              ))}
            </ul>
          ) : <p className="panel">{say("Merci de vouloir soutenir Children's Fruit. Notre équipe vous contactera avec les moyens de paiement disponibles.", "Thank you for wanting to support Children's Fruit. Our team will contact you with the available payment methods.")}</p>}
          <h2>{say("2. Envoyer la preuve du paiement", "2. Send the proof of payment")}</h2>
          <ActionForm action={sendProof.bind(null, token)} submit={say("Envoyer la preuve", "Send the proof")} className="panel form" button="btn btn-gold">
            <label>{say("Capture d'écran ou reçu", "Screenshot or receipt")}<input type="file" name="file" required accept="image/jpeg,image/png,application/pdf" /><small>{say("JPG, PNG ou PDF, 4 Mo au maximum. Seule notre équipe peut l'ouvrir.", "JPG, PNG or PDF, 4 MB at most. Only our team can open it.")}</small></label>
            <div className="two">
              <Field label={say("Montant envoyé", "Amount sent")} name="amount" required inputMode="decimal" defaultValue={toInput(d.amount, d.currency)} />
              <Select label={say("Devise", "Currency")} name="currency" options={currencyOptions(currencies, lang)} defaultValue={d.currency} />
              <Field label={say("Date du paiement", "Payment date")} name="paid_on" type="date" required max={today()} defaultValue={today()} />
              <Field label={say("Moyen de paiement", "Payment method")} name="channel" required maxLength={80} list="moyens" /><datalist id="moyens">{methods.map((m) => <option key={m.id} value={m.name} />)}</datalist>
            </div>
            <Field label={say("Référence de la transaction (si vous l'avez)", "Transaction reference (if you have it)")} name="tx_ref" maxLength={80} />
          </ActionForm>
        </>
      )}
      {proofs.length > 0 && <><h2>{say("Preuves envoyées", "Proofs sent")}</h2><ul className="proofs">{proofs.map((p) => <li key={p.id} className="panel"><Badge status={p.status}>{reply(lang, PROOF_STATUSES[p.status])}</Badge> {formatMoney(p.amount, p.currency, lang)}, {say("payé le", "paid on")} {formatDate(p.paid_on, lang)} {say("par", "by")} {p.channel}{p.reason && <p>{say("Motif :", "Reason:")} {p.reason}</p>}</li>)}</ul></>}

      <h2>{say("Mon espace partenaire", "My partner account")}</h2>
      {d.user_id ? <p>{say("Ce don est rattaché à un compte.", "This donation is linked to an account.")} <Link href="/espace">{say("Ouvrir mon espace", "Open my account")}</Link></p>
        : user ? <ActionForm action={attach.bind(null, token)} submit={say("Rattacher ce don à mon compte", "Link this donation to my account")} className="form" button="btn btn-outline" />
        : <p>{say("Créez un compte, puis rouvrez cette page pour y rattacher ce don.", "Create an account, then open this page again to link this donation to it.")} <Link href="/connexion/creer-un-compte">{say("Créer un compte", "Create an account")}</Link> {say("ou", "or")} <Link href="/connexion">{say("me connecter", "sign in")}</Link></p>}
      <p><a href={`https://wa.me/${WHATSAPP_DONATION}?text=${encodeURIComponent(say(`Bonjour, je vous écris à propos de mon don ${d.ref}.`, `Hello, I am writing about my donation ${d.ref}.`))}`} target="_blank" rel="noopener noreferrer">{say("Contacter notre équipe par WhatsApp", "Contact our team on WhatsApp")}</a></p>
    </div></div>
  );
}
