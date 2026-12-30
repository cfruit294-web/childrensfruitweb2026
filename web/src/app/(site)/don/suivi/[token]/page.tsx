import type { Metadata } from "next";
import Link from "next/link";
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

export const metadata: Metadata = { title: "Suivi de mon don", robots: { index: false, follow: false }, referrer: "same-origin" };
type Method = { id: number; name: string; description: string; country: string; recipient: string; identifier: string; instructions: string };

export default async function Page({ params, searchParams }: PageProps<"/don/suivi/[token]">) {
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
      {query.merci && <p className="note note-ok" role="status">Merci pour votre générosité. Votre intention de don est bien enregistrée. {methods.length ? "Voici comment envoyer votre don." : "Notre équipe vous contactera avec les moyens de paiement disponibles."}</p>}
      {query.preuve && d.status === "proof_submitted" && <p className="note note-ok" role="status">Votre preuve est bien reçue. Notre équipe va vérifier que l&apos;argent est arrivé.</p>}
      <h1>Suivi de mon don</h1>
      <p>Gardez l&apos;adresse de cette page : elle est personnelle et permet de suivre votre don, d&apos;envoyer la preuve et de télécharger la décharge.</p>
      <div className="panel">
        <DonationSummary d={d} />
        {d.status_note && <p className="note note-warn"><strong>Message de notre équipe :</strong> {d.status_note}</p>}
        {d.validating && <p className="note note-ok">Votre paiement a été vérifié par notre équipe. Il attend la validation finale : vous recevrez ensuite votre décharge.</p>}
        {receipt && (d.receipt_file
          ? <a className="btn btn-gold" href={`/don/suivi/${encodeURIComponent(token)}/decharge`}>Télécharger ma décharge (PDF)</a>
          : <p className="note note-warn">Votre don est confirmé. Le document PDF est en préparation : il apparaîtra ici.</p>)}
      </div>

      {open && (
        <>
          <h2>1. Envoyer le don</h2>
          {methods.length ? (
            <ul className="methods">
              {methods.map((m) => (
                <li key={m.id} className="panel"><h3>{m.name}</h3><p className="meta">{[m.country, m.description].filter(Boolean).join(" · ")}</p>
                  {m.identifier && <p className="number">{m.identifier}</p>}<p>Au nom de : <strong>{m.recipient}</strong></p>{m.instructions && <p>{m.instructions}</p>}</li>
              ))}
            </ul>
          ) : <p className="panel">Merci de vouloir soutenir Children&apos;s Fruit. Notre équipe vous contactera avec les moyens de paiement disponibles.</p>}
          <h2>2. Envoyer la preuve du paiement</h2>
          <ActionForm action={sendProof.bind(null, token)} submit="Envoyer la preuve" className="panel form" button="btn btn-gold">
            <label>Capture d&apos;écran ou reçu<input type="file" name="file" required accept="image/jpeg,image/png,application/pdf" /><small>JPG, PNG ou PDF, 4 Mo au maximum. Seule notre équipe peut l&apos;ouvrir.</small></label>
            <div className="two">
              <Field label="Montant envoyé" name="amount" required inputMode="decimal" defaultValue={toInput(d.amount, d.currency)} />
              <Select label="Devise" name="currency" options={currencyOptions(currencies)} defaultValue={d.currency} />
              <Field label="Date du paiement" name="paid_on" type="date" required max={today()} defaultValue={today()} />
              <Field label="Moyen de paiement" name="channel" required maxLength={80} list="moyens" /><datalist id="moyens">{methods.map((m) => <option key={m.id} value={m.name} />)}</datalist>
            </div>
            <Field label="Référence de la transaction (si vous l'avez)" name="tx_ref" maxLength={80} />
          </ActionForm>
        </>
      )}
      {proofs.length > 0 && <><h2>Preuves envoyées</h2><ul className="proofs">{proofs.map((p) => <li key={p.id} className="panel"><Badge status={p.status}>{PROOF_STATUSES[p.status]}</Badge> {formatMoney(p.amount, p.currency)}, payé le {formatDate(p.paid_on)} par {p.channel}{p.reason && <p>Motif : {p.reason}</p>}</li>)}</ul></>}

      <h2>Mon espace partenaire</h2>
      {d.user_id ? <p>Ce don est rattaché à un compte. <Link href="/espace">Ouvrir mon espace</Link></p>
        : user ? <ActionForm action={attach.bind(null, token)} submit="Rattacher ce don à mon compte" className="form" button="btn btn-outline" />
        : <p>Créez un compte, puis rouvrez cette page pour y rattacher ce don. <Link href="/connexion/creer-un-compte">Créer un compte</Link> ou <Link href="/connexion">me connecter</Link></p>}
      <p><a href={`https://wa.me/${WHATSAPP_DONATION}?text=${encodeURIComponent(`Bonjour, je vous écris à propos de mon don ${d.ref}.`)}`} target="_blank" rel="noopener noreferrer">Contacter notre équipe par WhatsApp</a></p>
    </div></div>
  );
}
