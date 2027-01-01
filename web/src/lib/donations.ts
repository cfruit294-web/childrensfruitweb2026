import "server-only";
import { randomInt } from "node:crypto";
import { getAccount, lockBooks, post, reverse, systemAccount, today } from "@/lib/accounting";
import { audit } from "@/lib/audit";
import { trackingPath } from "@/lib/auth";
import { one, q, type Q } from "@/lib/db";
import { UserError } from "@/lib/errors";
import { saveFile, type Upload } from "@/lib/files";
import type { reader } from "@/lib/form";
import { amountInWords } from "@/lib/words";
import { decimalsOf, formatMoney } from "@/lib/money";
import type { Lang } from "@/lib/lang";
import { notifyDonor, notifyStaff } from "@/lib/notify";
import type { User } from "@/lib/permissions";
import { getSetting, nextNumber } from "@/lib/settings";
import { DONOR_TYPES, FREQUENCIES, type DonationStatus, type DonorType, type Frequency } from "@/lib/donation-labels";

export type Donation = {
  id: number; ref: string; donor_id: number; user_id: number | null; name: string; email: string; phone: string; country: string; city: string; organization: string; donor_type: DonorType;
  amount: number; currency: string; project_id: number; project: string; project_en: string; purpose: string; message: string; frequency: Frequency; anonymous: boolean;
  status: DonationStatus; status_note: string; received_amount: number | null; received_currency: string | null; received_on: string | null; account_id: number | null; account: string | null; channel: string; tx_ref: string;
  verified_by_name: string | null; verified_at: Date | null; entry_id: number | null; created_at: Date;
  receipt_id: number | null; receipt_number: string | null; receipt_file: string | null; receipt_revoked: Date | null;
  /** Une demande de vérification attend ses signatures. */ validating: boolean;
};
export const DONATION_SQL = `select d.*, p.name project, p.name_en project_en, a.name account, u.name verified_by_name, r.id receipt_id, r.number receipt_number, r.file_id receipt_file, r.revoked_at receipt_revoked,
  exists (select 1 from approvals q where q.op = 'donation' and q.args->>0 = d.id::text and q.status in ('prepared','submitted','confirmed')) validating
  from donations d join projects p on p.id = d.project_id left join accounts a on a.id = d.account_id left join users u on u.id = d.verified_by left join receipts r on r.donation_id = d.id`;
export const getDonation = (field: "id" | "ref", value: number | string, run: Q = q) => one<Donation>(`${DONATION_SQL} where d.${field} = $1`, [value], run);
export type Proof = { id: number; file_id: string; tx_ref: string; paid_on: string; amount: number; currency: string; channel: string; status: "submitted" | "accepted" | "rejected"; reason: string; reviewer: string | null; created_at: Date };
export const getProofs = (donationId: number) => q<Proof>("select p.*, u.name reviewer from donation_proofs p left join users u on u.id = p.reviewed_by where p.donation_id = $1 order by p.id desc", [donationId]);

const ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";
const newRef = () => `CF-INT-${today().slice(0, 4)}-${Array.from({ length: 7 }, () => ALPHABET[randomInt(ALPHABET.length)]).join("")}`;

export async function lockDonation(run: Q, id: number): Promise<Donation> {
  if (!(await one("select id from donations where id = $1 for update", [id], run))) throw new UserError("Don introuvable.");
  return (await getDonation("id", id, run))!;
}

export async function findOrCreateDonor(run: Q, d: { email: string; name: string; organization: string; type: DonorType; phone: string; country: string; city: string }): Promise<number> {
  // Une fiche existante n'est jamais modifiée par un visiteur : seule l'équipe la corrige.
  const known = d.email ? await one<{ id: number }>("select id from donors where email = $1", [d.email], run) : undefined;
  if (known) return known.id;
  const row = await one<{ id: number }>(
    "insert into donors (email, name, organization, type, phone, country, city) values ($1, $2, $3, $4, $5, $6, $7) on conflict (email) where email <> '' do update set email = excluded.email returning id",
    [d.email, d.name, d.organization, d.type, d.phone, d.country, d.city], run,
  );
  return row!.id;
}

/** Une intention est une promesse : elle ne touche jamais la comptabilité. */
export async function createIntention(run: Q, f: ReturnType<typeof reader>, by: User | null, own: boolean, lang: Lang = "fr"): Promise<{ ref: string; id: number }> {
  const currency = f.raw("currency");
  if (!(await one("select 1 from currencies where code = $1 and active", [currency], run))) throw new UserError("Devise : choisissez une option de la liste.");
  const project = f.id("project_id", "Projet soutenu");
  const p = await one<{ name: string }>("select name from projects where id = $1 and status = 'active' and (public or $2::boolean)", [project, Boolean(by && !own)], run);
  if (!p) throw new UserError("Ce projet n'accepte pas de don en ce moment. Choisissez-en un autre.");
  const email = own && by ? by.email : f.email("email", !(by && !own)); // l'équipe peut enregistrer un donateur sans e-mail
  const d = {
    email, name: f.text("name", "Nom complet", { max: 120, required: true }), phone: f.text("phone", "Téléphone", { max: 30, required: !(by && !own) }),
    country: f.text("country", "Pays", { max: 80, required: true }), city: f.text("city", "Ville", { max: 80, required: !(by && !own) }),
    type: f.pick("donor_type", "Vous donnez en tant que", Object.keys(DONOR_TYPES) as DonorType[]), organization: f.text("organization", "Organisation", { max: 150 }),
  };
  if (d.phone && !/^[+\d][\d\s().-]{5,}$/.test(d.phone)) throw new UserError("Vérifiez le numéro de téléphone, par exemple +225 01 02 03 04 05.");
  if (d.type !== "individual" && d.type !== "sponsor" && !d.organization) throw new UserError("Indiquez le nom de votre organisation.");
  const amount = f.amount("amount", currency);
  const donor = await findOrCreateDonor(run, d);
  const ref = newRef();
  const row = await one<{ id: number }>(
    `insert into donations (ref, request_key, donor_id, user_id, name, email, phone, country, city, organization, donor_type, amount, currency, project_id, purpose, message, frequency, anonymous, created_by, lang)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20) returning id`,
    [ref, f.key(), donor, own && by ? by.id : null, d.name, email, d.phone, d.country, d.city, d.organization, d.type, amount, currency, project,
      f.text("purpose", "Précision", { max: 200 }), f.text("message", "Message", { max: 1000 }), f.pick("frequency", "Fréquence", Object.keys(FREQUENCIES) as Frequency[]), f.checked("anonymous"), by?.id ?? null, lang], run,
  );
  const id = row!.id;
  await audit(run, by, "Intention de don créée", "donation", id, null, { ref, amount, currency, project: p.name });
  const donation = { id, user_id: own && by ? by.id : null, email };
  const hasMethod = await one("select 1 from payment_methods where active and currency = $1", [currency], run);
  await notifyDonor(run, donation, (say, l) => ({
    title: say("Votre intention de don est enregistrée", "Your pledge has been recorded"), link: trackingPath(ref),
    body: `${say("Référence :", "Reference:")} ${ref}. ${say("Montant annoncé :", "Amount pledged:")} ${formatMoney(amount, currency, l)}. ${hasMethod ? say("Les moyens de paiement disponibles sont sur votre page de suivi.", "The available payment methods are on your tracking page.") : say("Notre équipe vous contactera avec les moyens de paiement disponibles.", "Our team will contact you with the available payment methods.")}`,
  }));
  await notifyStaff(run, "donations.manage", { title: "Nouvelle intention de don", body: `${d.name}, ${formatMoney(amount, currency)}, ${p.name}`, link: `/gestion/dons/${id}`, donationId: id });
  return { ref, id };
}

/** Ce que les signataires ont lu ne change pas pendant qu'ils signent. */
const notDuringRequest = (d: Donation) => { if (d.validating) throw new UserError("Ce don attend ses signatures. Retirez d'abord la demande de validation."); };
const OPEN: DonationStatus[] = ["pending", "info_requested", "proof_submitted", "proof_rejected"];

export async function submitProof(run: Q, donationId: number, f: ReturnType<typeof reader>, file: Upload, by: User | null) {
  const d = await lockDonation(run, donationId);
  if (!OPEN.includes(d.status)) throw new UserError("Ce don n'attend plus de preuve.");
  if (d.validating) throw new UserError("Votre paiement est déjà en cours de validation. Vous n'avez rien d'autre à envoyer.");
  const { n } = (await one<{ n: number }>("select count(*)::int n from donation_proofs where donation_id = $1", [d.id], run))!;
  if (n >= 10) throw new UserError("Le nombre maximal de preuves est atteint. Contactez notre équipe.");
  const currency = f.raw("currency");
  if (!(await one("select 1 from currencies where code = $1", [currency], run))) throw new UserError("Devise : choisissez une option de la liste.");
  const amount = f.amount("amount", currency, "Montant envoyé"), paidOn = f.date("paid_on", "Date du paiement");
  const channel = f.text("channel", "Moyen de paiement", { max: 80, required: true }), txRef = f.text("tx_ref", "Référence de la transaction", { max: 80 });
  const fileId = await saveFile(run, "proof", file);
  await run("insert into donation_proofs (donation_id, file_id, tx_ref, paid_on, amount, currency, channel) values ($1, $2::uuid, $3, $4::date, $5, $6, $7)", [d.id, fileId, txRef, paidOn, amount, currency, channel]);
  await run("update donations set status = 'proof_submitted', status_note = '' where id = $1", [d.id]);
  await audit(run, by, "Preuve de paiement envoyée", "donation", d.id, { status: d.status }, { status: "proof_submitted", amount, currency, txRef });
  await notifyDonor(run, d, (say) => ({ title: say("Nous avons reçu votre preuve de paiement", "We have received your proof of payment"), body: say(`Référence : ${d.ref}. Notre équipe va vérifier que l'argent est bien arrivé.`, `Reference: ${d.ref}. Our team will check that the money has arrived.`), link: trackingPath(d.ref) }));
  await notifyStaff(run, "donations.manage", { title: "Preuve de paiement à vérifier", body: `${d.name}, ${formatMoney(amount, currency)} (${d.ref})`, link: `/gestion/dons/${d.id}`, donationId: d.id });
}

/** Refus de la preuve ou demande d'informations : rien n'est effacé, le donateur peut renvoyer une preuve. */
export async function askDonor(run: Q, user: User, id: number, kind: "reject" | "info", reason: string) {
  const d = await lockDonation(run, id);
  if (!OPEN.includes(d.status)) throw new UserError("Ce don est déjà traité.");
  notDuringRequest(d);
  if (kind === "reject" && d.status !== "proof_submitted") throw new UserError("Il n'y a pas de preuve à refuser.");
  const status: DonationStatus = kind === "reject" ? "proof_rejected" : "info_requested";
  if (kind === "reject") await run("update donation_proofs set status = 'rejected', reason = $2, reviewed_by = $3, reviewed_at = now() where donation_id = $1 and status = 'submitted'", [id, reason, user.id]);
  await run("update donations set status = $2, status_note = $3 where id = $1", [id, status, reason]);
  await audit(run, user, kind === "reject" ? "Preuve refusée" : "Informations demandées", "donation", id, { status: d.status }, { status, reason });
  await notifyDonor(run, d, (say) => ({ title: kind === "reject" ? say("Votre preuve de paiement n'a pas pu être acceptée", "Your proof of payment could not be accepted") : say("Nous avons besoin d'une précision sur votre don", "We need more information about your donation"), body: `${reason} (${say("référence", "reference")} ${d.ref})`, link: trackingPath(d.ref) }));
}

export type Verification = { amount: number; currency: string; date: string; accountId: number; channel: string; txRef: string };

/** user : la personne qui a constaté l'argent. by : la dernière signature.
    Vérification, écriture comptable et décharge numérotée : tout, ou rien. */
export async function verify(run: Q, user: User, id: number, v: Verification, by: User): Promise<number> {
  const d = await lockDonation(run, id);
  if (d.status === "verified") throw new UserError(`Ce don est déjà vérifié (décharge ${d.receipt_number}).`);
  if (!OPEN.includes(d.status)) throw new UserError("Ce don est annulé : il ne peut plus être vérifié.");
  const account = await getAccount(run, v.accountId, "money", v.currency);
  await lockBooks(run); // avant le contrôle de doublon, pour que deux saisies ne se croisent pas
  if (v.txRef && (await one("select 1 from incomes i where i.money_account_id = $1 and lower(i.tx_ref) = lower($2) and not exists (select 1 from journal_entries r where r.reversal_of = i.entry_id)", [v.accountId, v.txRef], run))) {
    throw new UserError("Cette transaction est déjà enregistrée dans les recettes. La vérifier ici la compterait deux fois.");
  }
  const income = await systemAccount(run, d.donor_type === "individual" ? "individual" : d.donor_type === "sponsor" ? "sponsor" : "organization");
  const entry = await post(run, user, {
    date: v.date, kind: "donation", currency: v.currency, key: `donation:${id}`, description: `Don ${d.ref}, ${d.name}`,
    lines: [{ account: account.id, debit: v.amount }, { account: income, project: d.project_id, credit: v.amount }],
  });
  await run("update donation_proofs set status = 'accepted', reviewed_by = $2, reviewed_at = now() where donation_id = $1 and status = 'submitted'", [id, user.id]);
  await run(
    `update donations set status = 'verified', status_note = '', received_amount = $2, received_currency = $3, received_on = $4::date, account_id = $5, channel = $6, tx_ref = $7, verified_by = $8, verified_at = now(), entry_id = $9 where id = $1`,
    [id, v.amount, v.currency, v.date, account.id, v.channel, v.txRef, user.id, entry],
  );
  await audit(run, user, "Don vérifié", "donation", id, { status: d.status }, { status: "verified", ...v });

  const [org, settings] = [await getSetting("org", run), await getSetting("receipt", run)];
  const year = today().slice(0, 4);
  const n = await nextNumber(run, `receipt-${year}`);
  const number = formatReceiptNumber(settings.format, year, n);
  const data = {
    org, ref: d.ref, name: d.name, organization: d.organization, amount: v.amount, currency: v.currency, words: amountInWords(v.amount, v.currency, decimalsOf(v.currency)),
    receivedOn: v.date, channel: v.channel, txRef: v.txRef, project: d.project, purpose: d.purpose, issuedBy: by.name,
  };
  const receipt = await one<{ id: number }>("insert into receipts (number, donation_id, data, issued_by) values ($1, $2, $3::jsonb, $4) returning id", [number, id, JSON.stringify(data), by.id], run);
  await audit(run, by, "Décharge émise", "receipt", receipt!.id, null, { number, ref: d.ref });
  await notifyDonor(run, d, (say, l) => ({ title: say("Votre don est confirmé", "Your donation is confirmed"), body: say(`Nous avons bien reçu ${formatMoney(v.amount, v.currency)}. Merci ! Votre décharge porte le numéro ${number}.`, `We have received ${formatMoney(v.amount, v.currency, l)}. Thank you! Your receipt number is ${number}.`), link: trackingPath(d.ref) }));
  return receipt!.id;
}
export type ReceiptData = { org: { name: string; address: string; phone: string; email: string }; ref: string; name: string; organization: string; amount: number; currency: string; words: string; receivedOn: string; channel: string; txRef: string; project: string; purpose: string; issuedBy: string };

export const formatReceiptNumber = (format: string, year: string, n: number) => format.replace("{AAAA}", year).replace(/\{(0+)\}/, (_, zeros: string) => String(n).padStart(zeros.length, "0"));

/** Vérification faite par erreur : contre-écriture, décharge annulée, historique conservé. */
export async function cancelDonation(run: Q, user: User, id: number, reason: string) {
  const d = await lockDonation(run, id);
  if (d.status === "cancelled") throw new UserError("Ce don est déjà annulé.");
  notDuringRequest(d);
  if (d.status === "verified") {
    await reverse(run, user, d.entry_id!, reason);
    await run("update receipts set revoked_at = now(), revoked_reason = $2 where donation_id = $1", [id, reason]);
    await audit(run, user, "Décharge annulée", "receipt", d.receipt_id!, { number: d.receipt_number }, { reason });
  }
  await run("update donations set status = 'cancelled', status_note = $2 where id = $1", [id, reason]);
  await audit(run, user, "Don annulé", "donation", id, { status: d.status }, { status: "cancelled", reason });
  await notifyDonor(run, d, (say) => ({ title: say("Votre don a été annulé", "Your donation has been cancelled"), body: `${reason} (${say("référence", "reference")} ${d.ref})`, link: trackingPath(d.ref) }));
}
