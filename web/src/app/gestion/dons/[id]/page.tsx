import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionForm } from "@/components/dons/action-form";
import { DonationSummary } from "@/components/dons/donation-status";
import { Area, Badge, Check, currencyOptions, Field, Select } from "@/components/dons/fields";
import { day, Facts, Fold, History, stamp } from "@/components/gestion/ui";
import { listAccounts, today } from "@/lib/accounting";
import { requirePermission, trackingPath } from "@/lib/auth";
import { q } from "@/lib/db";
import { DONOR_TYPES, FREQUENCIES, PROOF_STATUSES, type DonorType, type Frequency } from "@/lib/donation-labels";
import { getDonation, getProofs } from "@/lib/donations";
import { formatMoney, toInput } from "@/lib/money";
import { STEPS, type Approval } from "@/lib/approvals";
import { can } from "@/lib/permissions";
import { getCurrencies } from "@/lib/settings";
import { SITE_URL } from "@/lib/site";
import { addNote, askInfo, cancelGift, closeRequest, rejectProof, retryReceipt, verifyDonation } from "../../actions";

export const metadata: Metadata = { title: "Don" };
type Row = Parameters<typeof History>[0]["logs"][number];
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const user = await requirePermission("donations.view");
  const { id } = await params;
  const d = /^\d{1,12}$/.test(id) ? await getDonation("id", Number(id)) : undefined;
  if (!d) notFound();
  const [proofs, accounts, currencies, notes, logs, [request]] = await Promise.all([
    getProofs(d.id), listAccounts("is_money and active"), getCurrencies(),
    q<{ id: number; body: string; name: string; created_at: Date }>("select n.id, n.body, u.name, n.created_at from donation_notes n join users u on u.id = n.user_id where donation_id = $1 order by n.id desc", [d.id]),
    q<Row>("select id, actor, action, created_at, before, after from audit_logs where record_type = 'donation' and record_id = $1 order by id desc", [String(d.id)]),
    q<Approval & { author: string }>("select a.*, u.name author from approvals a join users u on u.id = a.created_by where a.op in ('donation','donation_cancel') and a.args->>0 = $1 and a.status in ('prepared','submitted','confirmed')", [String(d.id)]),
  ]);
  const open = d.status !== "verified" && d.status !== "cancelled" && !request, last = proofs.find((p) => p.status === "submitted") ?? proofs[0];
  const manage = can(user, "donations.manage"), verify = can(user, "donations.verify"), track = SITE_URL + trackingPath(d.ref);
  const phone = d.phone.replace(/\D/g, "").replace(/^00/, ""), text = encodeURIComponent(`Bonjour ${d.name}, à propos de votre don ${d.ref} à Children's Fruit. Votre page de suivi : ${track}`);
  return (
    <>
      <p><Link href="/gestion/dons">← Tous les dons</Link></p>
      <h1>Don {d.ref}</h1>
      {request && <div className="note note-warn"><p><strong>{request.title} : attend ses signatures.</strong> Demande n° {request.id} de {request.author}. Cette étape revient {STEPS[request.status]!.who}. Rien n&apos;est encore écrit dans les comptes.</p>
        {can(user, "books.view") && <p><Link href="/gestion/validations">Ouvrir les validations</Link></p>}
        {(request.created_by === user.id || can(user, "approvals.submit")) && <details className="mini"><summary>Retirer la demande</summary><ActionForm action={closeRequest.bind(null, request.id, false)} submit="Retirer" button="btn btn-orange btn-sm"><Field label="Motif" name="reason" required maxLength={500} /></ActionForm></details>}</div>}
      <div className="g-two">
        <section className="panel"><h2>Le don</h2><DonationSummary d={d} />
          <Facts rows={[["Fréquence souhaitée", FREQUENCIES[d.frequency as Frequency]], ["Message du donateur", d.message], ["Compte crédité", d.account], ["Référence de transaction", d.tx_ref], ["Vérifié par", d.verified_by_name && `${d.verified_by_name}, ${stamp(d.verified_at!)}`], ["Message affiché au donateur", d.status_note]]} />
          {d.receipt_id && (d.receipt_file ? <p className="actions"><a className="btn btn-gold btn-sm" href={`/api/fichiers/${d.receipt_file}`}>Télécharger la décharge</a><a className="btn btn-outline btn-sm" href={`/api/fichiers/${d.receipt_file}?voir`} target="_blank">Ouvrir ou imprimer</a></p>
            : !d.receipt_revoked && <div className="note note-warn"><p>Le PDF de la décharge {d.receipt_number} n&apos;est pas encore créé.</p>{verify && <ActionForm action={retryReceipt.bind(null, d.receipt_id)} submit="Créer le PDF" className="" button="btn btn-outline btn-sm" />}</div>)}
        </section>
        <section className="panel"><h2>Le donateur</h2>
          <Facts rows={[["Nom", <Link key="n" href={`/gestion/donateurs/${d.donor_id}`}>{d.name}</Link>], ["Type", DONOR_TYPES[d.donor_type as DonorType]], ["Organisation", d.organization], ["E-mail", d.email && <a href={`mailto:${d.email}?subject=${encodeURIComponent(`Votre don ${d.ref}`)}`}>{d.email}</a>], ["Téléphone", d.phone && <a href={`tel:${d.phone.replace(/[^\d+]/g, "")}`}>{d.phone}</a>], ["Lieu", [d.city, d.country].filter(Boolean).join(", ")], ["Discrétion", d.anonymous && "Ne jamais citer son nom publiquement"], ["Compte partenaire", d.user_id ? "Rattaché" : "Pas encore rattaché"]]} />
          <p className="actions">{phone.length >= 8 && <a className="btn btn-green btn-sm" href={`https://wa.me/${phone}?text=${text}`} target="_blank" rel="noopener noreferrer">Écrire par WhatsApp</a>}<Link className="btn btn-outline btn-sm" href={trackingPath(d.ref)}>Page de suivi du donateur</Link></p>
        </section>
      </div>

      <h2>Preuves de paiement</h2>
      {proofs.length ? <ul className="proofs">{proofs.map((p) => <li key={p.id} className="panel"><Badge status={p.status}>{PROOF_STATUSES[p.status]}</Badge> {formatMoney(p.amount, p.currency)}, payé le {day(p.paid_on)} par {p.channel}{p.tx_ref && `, transaction ${p.tx_ref}`}<p className="meta">Envoyée le {stamp(p.created_at)}{p.reviewer && `. Traitée par ${p.reviewer}`}{p.reason && `. Motif : ${p.reason}`}</p><p className="actions"><a href={`/api/fichiers/${p.file_id}?voir`} target="_blank">Voir</a><a href={`/api/fichiers/${p.file_id}`}>Télécharger</a></p></li>)}</ul> : <p className="panel meta">Aucune preuve envoyée.</p>}

      {open && verify && (
        <section className="panel"><h2>Vérifier la réception</h2>
          <p>Contrôlez le compte Mobile Money, la banque ou la caisse avant de valider. Une capture d&apos;écran seule ne prouve pas que l&apos;argent est arrivé. Le don entre dans les comptes, et la décharge est créée, après les trois signatures.</p>
          {accounts.length ? (
            <ActionForm action={verifyDonation.bind(null, d.id)} submit="Demander la validation du don" confirm="Envoyer ce don aux trois signataires ?">
              <div className="two">
                <Field label="Montant réellement reçu" name="amount" required inputMode="decimal" defaultValue={toInput(last?.amount ?? d.amount, last?.currency ?? d.currency)} />
                <Select label="Devise reçue" name="currency" options={currencyOptions(currencies)} defaultValue={last?.currency ?? d.currency} />
                <Field label="Date de réception" name="date" type="date" required max={today()} defaultValue={last?.paid_on ?? today()} />
                <Select label="Compte qui a reçu l'argent" name="account_id" required empty="Choisir" options={accounts.map((a) => [a.id, `${a.name} (${a.currency})`] as const)} />
                <Field label="Moyen de paiement" name="channel" required maxLength={80} defaultValue={last?.channel} placeholder="Wave, espèces, virement…" />
                <Field label="Référence de la transaction" name="tx_ref" maxLength={80} defaultValue={last?.tx_ref} />
              </div>
              <Check name="received" required label="J'ai constaté que cet argent est bien arrivé sur ce compte." />
            </ActionForm>
          ) : <p>Créez d&apos;abord un compte d&apos;argent dans le plan comptable.</p>}
        </section>
      )}
      {open && !verify && <p className="note note-warn">Vous pouvez suivre ce don, mais la vérification revient aux personnes autorisées par le super administrateur.</p>}

      <div className="g-two">
        {open && d.status === "proof_submitted" && verify && <Fold title="Refuser la preuve"><ActionForm action={rejectProof.bind(null, d.id)} submit="Refuser la preuve" button="btn btn-orange btn-sm" clear><Area label="Motif envoyé au donateur" name="reason" required maxLength={500} /></ActionForm></Fold>}
        {open && manage && <Fold title="Demander une précision au donateur"><ActionForm action={askInfo.bind(null, d.id)} submit="Demander" button="btn btn-outline btn-sm" clear><Area label="Question affichée au donateur" name="reason" required maxLength={500} /></ActionForm></Fold>}
        {d.status !== "cancelled" && !request && verify && <Fold title="Annuler ce don"><p>{d.status === "verified" ? "Il faut trois signatures. La décharge sera ensuite marquée annulée et une contre-écriture sera ajoutée. Rien n'est effacé." : "L'intention sera classée. Rien n'est effacé."}</p><ActionForm action={cancelGift.bind(null, d.id)} submit={d.status === "verified" ? "Demander l'annulation du don" : "Annuler le don"} button="btn btn-orange btn-sm" confirm={d.status === "verified" ? "Demander l'annulation de ce don ?" : "Annuler définitivement ce don ?"}><Area label="Motif" name="reason" required maxLength={500} /></ActionForm></Fold>}
      </div>
      <section className="panel"><h2>Notes internes</h2><p className="meta">Visibles seulement par l&apos;équipe.</p>
        {manage && <ActionForm action={addNote.bind(null, d.id)} submit="Ajouter la note" button="btn btn-outline btn-sm" clear><Area label="Nouvelle note" name="body" required /></ActionForm>}
        {notes.length > 0 && <ul className="history">{notes.map((n) => <li key={n.id}>{n.body} <span className="meta">{n.name}, {stamp(n.created_at)}</span></li>)}</ul>}
      </section>
      <Fold title="Historique des actions"><History logs={logs} /></Fold>
    </>
  );
}
