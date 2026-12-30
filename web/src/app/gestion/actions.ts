"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { after } from "next/server";
import { fundBalance, generalFund, getAccount, lockBooks, post, reverse, systemAccount, accountBalance, today, type Account, type Project } from "@/lib/accounting";
import { attempt, staff } from "@/lib/action";
import { audit } from "@/lib/audit";
import { closeAllSessions, getUser, hashPassword, newToken, sha256, trackingPath } from "@/lib/auth";
import { one, tx, type Q } from "@/lib/db";
import { DONOR_TYPES, type DonorType, type ExpenseStatus } from "@/lib/donation-labels";
import { askDonor, cancelDonation, createIntention, verify } from "@/lib/donations";
import { UserError } from "@/lib/errors";
import { readUpload, saveFile } from "@/lib/files";
import { reader } from "@/lib/form";
import { decimalsOf, formatMoney, parseMoney } from "@/lib/money";
import { flushMail, mailOnly, mailReady, notifyDonor, notifyMember, notifyStaff } from "@/lib/notify";
import { CLEAR_TOTP } from "@/lib/login";
import { can, isRole, isStaff, type Role, type User } from "@/lib/permissions";
import { issuePdf, issuePending } from "@/lib/receipts";
import { getSetting, nextNumber, saveSetting, type Settings } from "@/lib/settings";

/** Adresse affichée à l'écran seulement. Les e-mails utilisent SITE_URL. */
const origin = async () => { const h = await headers(), host = h.get("host") ?? ""; return `${/^(localhost|127\.)/.test(host) ? "http" : "https"}://${host}`; };
const reasonOf = (fd: FormData, label = "Motif") => reader(fd).text("reason", label, { max: 500, required: true });
const document = async (run: Q, fd: FormData) => { const f = await readUpload(fd.get("file")); return f ? saveFile(run, "document", f) : null; };
async function activeProject(run: Q, id: number) {
  const p = await one<Project>("select * from projects where id = $1 and status <> 'closed'", [id], run);
  if (!p) throw new UserError("Ce fonds n'existe pas ou est fermé.");
  return p;
}

// ─── Dons ───
export async function addIntention(fd: FormData) {
  return staff("donations.manage", async (user) => {
    const { id } = await tx((run) => createIntention(run, reader(fd), user, false));
    after(flushMail);
    return { ok: "Intention enregistrée.", go: `/gestion/dons/${id}` };
  });
}
export async function verifyDonation(id: number, fd: FormData) {
  return staff("donations.verify", async (user) => {
    const f = reader(fd);
    if (!f.checked("received")) throw new UserError("Confirmez d'abord que l'argent est réellement arrivé.");
    const currency = f.raw("currency");
    const receipt = await tx((run) => verify(run, user, id, {
      amount: f.amount("amount", currency, "Montant reçu"), currency, date: f.date("date", "Date de réception"), accountId: f.id("account_id", "Compte qui a reçu l'argent"),
      channel: f.text("channel", "Moyen de paiement", { max: 80, required: true }), txRef: f.text("tx_ref", "Référence de la transaction", { max: 80 }),
    }));
    // Le don est acquis : un souci de PDF ou d'e-mail se reprend sans toucher aux comptes.
    try { await issuePdf(receipt); after(flushMail); return "Don vérifié, écriture enregistrée et décharge créée."; }
    catch (e) {
      after(flushMail);
      if (!(e instanceof UserError)) console.error("PDF de décharge :", e);
      return `Don vérifié et écriture enregistrée. Le PDF reste à créer : ${e instanceof UserError ? e.message : "réessayez depuis cette page."}`;
    }
  });
}
export async function rejectProof(id: number, fd: FormData) {
  return staff("donations.verify", async (user) => { await tx((run) => askDonor(run, user, id, "reject", reasonOf(fd))); after(flushMail); return "Preuve refusée. Le donateur peut en envoyer une autre."; });
}
export async function askInfo(id: number, fd: FormData) {
  return staff("donations.manage", async (user) => { await tx((run) => askDonor(run, user, id, "info", reasonOf(fd, "Question"))); after(flushMail); return "Demande enregistrée sur la page de suivi du donateur."; });
}
export async function addNote(id: number, fd: FormData) {
  return staff("donations.manage", async (user) => {
    const body = reader(fd).text("body", "Note", { max: 1000, required: true });
    await tx(async (run) => { await run("insert into donation_notes (donation_id, user_id, body) values ($1, $2, $3)", [id, user.id, body]); await audit(run, user, "Note interne ajoutée", "donation", id); });
    return "Note ajoutée.";
  });
}
export async function cancelGift(id: number, fd: FormData) {
  return staff("donations.verify", async (user) => { await tx((run) => cancelDonation(run, user, id, reasonOf(fd))); after(flushMail); return "Don annulé. L'historique est conservé."; });
}
export async function retryReceipt(id: number) {
  return staff("donations.verify", async () => { await issuePdf(id); after(flushMail); return "Décharge créée."; });
}
export async function retryReceipts() {
  return staff("donations.verify", async () => { const n = await issuePending(); after(flushMail); return n ? `${n} décharge(s) créée(s).` : "Aucune décharge en attente."; });
}
export async function saveDonor(id: number, fd: FormData) {
  return staff("donations.manage", async (user) => {
    const f = reader(fd);
    const next = { name: f.text("name", "Nom", { max: 120, required: true }), email: f.email("email", false), organization: f.text("organization", "Organisation", { max: 150 }), type: f.pick("type", "Type", Object.keys(DONOR_TYPES) as DonorType[]), phone: f.text("phone", "Téléphone", { max: 30 }), country: f.text("country", "Pays", { max: 80 }), city: f.text("city", "Ville", { max: 80 }), notes: f.text("notes", "Notes", { max: 1000 }) };
    await tx(async (run) => {
      const before = await one<typeof next>("select name, email, organization, type, phone, country, city, notes from donors where id = $1 for update", [id], run);
      if (!before) throw new UserError("Donateur introuvable.");
      await run("update donors set name=$2, email=$3, organization=$4, type=$5, phone=$6, country=$7, city=$8, notes=$9 where id=$1", [id, next.name, next.email, next.organization, next.type, next.phone, next.country, next.city, next.notes]);
      await audit(run, user, "Donateur modifié", "donor", id, before, next);
    });
    return "Fiche enregistrée.";
  });
}

async function invite(run: Q, user: User, i: { email: string; name: string; role: string; canVerify: boolean; donor: number | null; reset?: number }) {
  const token = newToken(), link = `/invitation/${token}`;
  await run("insert into invites (token_hash, kind, email, name, role, can_verify, donor_id, user_id, expires_at, created_by) values ($1,$2,$3,$4,$5,$6,$7,$8, now() + $9::int * interval '1 hour', $10)", [sha256(token), i.reset ? "reset" : "invite", i.email, i.name, i.role, i.canVerify, i.donor, i.reset ?? null, i.reset ? 24 : 24 * 7, user.id]);
  // Un lien à remettre soi-même n'est pas recopié dans la base.
  if (mailReady()) await mailOnly(run, i.email, { title: i.reset ? "Choisir un nouveau mot de passe" : "Votre invitation", body: `Ce lien personnel est valable ${i.reset ? "24 heures" : "7 jours"}.`, link });
  return { ok: `${mailReady() ? "L'e-mail va partir. Vous pouvez aussi remettre ce lien" : "Les e-mails ne sont pas activés. Remettez ce lien"} à ${i.email} (affiché une seule fois) :`, link: (await origin()) + link };
}
export async function inviteDonor(id: number) {
  return staff("donations.manage", async (user) => {
    const r = await tx(async (run) => {
      const d = await one<{ name: string; email: string }>("select name, email from donors where id = $1", [id], run);
      if (!d?.email) throw new UserError("Ajoutez d'abord l'adresse e-mail du donateur.");
      await audit(run, user, "Donateur invité", "donor", id);
      return invite(run, user, { ...d, role: "partner", canVerify: false, donor: id });
    });
    after(flushMail);
    return r;
  });
}

// ─── Moyens de paiement, projets, comptes ───
export async function saveMethod(id: number | null, fd: FormData) {
  return staff("methods.manage", async (user) => {
    const f = reader(fd), active = f.checked("active"), currency = f.raw("currency");
    const m = { name: f.text("name", "Nom", { max: 80, required: true }), description: f.text("description", "Description"), country: f.text("country", "Pays", { max: 80 }), recipient: f.text("recipient", "Bénéficiaire", { max: 120 }), identifier: f.text("identifier", "Numéro", { max: 80 }), instructions: f.text("instructions", "Instructions", { max: 1000 }), account: f.optionalId("account_id") };
    if (active && !m.recipient) throw new UserError("Avant d'activer ce moyen de paiement, indiquez le nom du bénéficiaire.");
    if (active && !m.account) throw new UserError("Avant d'activer ce moyen de paiement, choisissez le compte qui reçoit l'argent.");
    await tx(async (run) => {
      if (m.account) await getAccount(run, m.account, "money", currency);
      const before = id ? await one<object>("select * from payment_methods where id = $1 for update", [id], run) : null;
      if (id && !before) throw new UserError("Moyen de paiement introuvable.");
      const values = [m.name, m.description, m.country, currency, m.recipient, m.identifier, m.instructions, m.account, active, active ? user.id : null];
      const row = id
        ? await one<{ id: number }>("update payment_methods set name=$1, description=$2, country=$3, currency=$4, recipient=$5, identifier=$6, instructions=$7, account_id=$8, active=$9, approved_by=$10::bigint, approved_at=case when $9 then now() end where id=$11 returning id", [...values, id], run)
        : await one<{ id: number }>("insert into payment_methods (name, description, country, currency, recipient, identifier, instructions, account_id, active, approved_by, approved_at) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10::bigint, case when $9 then now() end) returning id", values, run);
      await audit(run, user, id ? "Moyen de paiement modifié" : "Moyen de paiement créé", "payment_method", row!.id, before, { ...m, currency, active });
      // Un numéro détourné serait grave : les super administrateurs sont prévenus de chaque changement.
      if (active) await notifyStaff(run, "settings.manage", { title: "Moyen de paiement affiché ou modifié", body: `${m.name}, ${m.identifier || "sans numéro"}, au nom de ${m.recipient}. Par ${user.name}. Contrôlez ces informations.`, link: "/gestion/moyens-paiement" });
      if (active && !(before as { active?: boolean } | null)?.active) {
        // Les donateurs en attente apprennent que les instructions sont disponibles.
        const waiting = await run<{ id: number; ref: string; user_id: number | null; email: string }>("select id, ref, user_id, email from donations where status in ('pending','info_requested') and currency = $1 and not exists (select 1 from notifications n where n.donation_id = donations.id and n.title = 'Les moyens de paiement sont disponibles')", [currency]);
        for (const d of waiting) await notifyDonor(run, d, { title: "Les moyens de paiement sont disponibles", body: `Référence : ${d.ref}. Ouvrez votre page de suivi pour les voir.`, link: trackingPath(d.ref) });
      }
    });
    after(flushMail);
    return "Moyen de paiement enregistré.";
  });
}
const ICONS = ["heart", "book", "child", "youth", "film", "calendar", "live", "gift"] as const;
export async function saveProject(id: number | null, fd: FormData) {
  return staff("projects.manage", async (user) => {
    const f = reader(fd), currency = f.raw("budget_currency") || "XOF";
    const p = { name: f.text("name", "Nom", { max: 100, required: true }), description: f.text("description", "Description", { max: 400 }), icon: f.pick("icon", "Icône", ICONS), restricted: f.checked("restricted"), public: f.checked("public"), status: f.pick("status", "État", ["active", "paused", "closed"] as const), budget: f.raw("budget") ? f.amount("budget", currency, "Budget", 0) : 0, position: Number(f.raw("position")) || 0 };
    await tx(async (run) => {
      const before = id ? await one<Project>("select * from projects where id = $1 for update", [id], run) : null;
      if (id && !before) throw new UserError("Projet introuvable.");
      if (before?.is_general && (p.status !== "active" || p.restricted)) throw new UserError("Le fonds général reste actif et non réservé.");
      if (before?.restricted && !p.restricted && (await one("select 1 from journal_lines where project_id = $1", [id], run))) throw new UserError("Ce fonds a déjà reçu de l'argent réservé : il doit le rester.");
      const slug = `${p.name.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 50)}-${newToken().slice(0, 4).toLowerCase()}`;
      const values = [p.name, p.description, p.icon, p.restricted, p.public, p.status, p.budget, currency, Math.trunc(p.position)];
      const row = id
        ? await one<{ id: number }>("update projects set name=$1, description=$2, icon=$3, restricted=$4, public=$5, status=$6, budget=$7, budget_currency=$8, position=$9 where id=$10 returning id", [...values, id], run)
        : await one<{ id: number }>("insert into projects (name, description, icon, restricted, public, status, budget, budget_currency, position, slug) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) returning id", [...values, slug], run);
      await audit(run, user, id ? "Projet modifié" : "Projet créé", "project", row!.id, before ?? null, p);
    });
    return "Projet enregistré.";
  });
}
export async function saveAccount(id: number | null, fd: FormData) {
  return staff("books.write", async (user) => {
    const f = reader(fd);
    const a = { code: f.text("code", "Code", { max: 12, required: true }), name: f.text("name", "Nom", { max: 100, required: true }), active: f.checked("active") };
    await tx(async (run) => {
      if (id) {
        const before = await one<Account>("select * from accounts where id = $1 for update", [id], run);
        if (!before) throw new UserError("Compte introuvable.");
        if (!a.active && before.system_key && !before.is_money) throw new UserError("Ce compte est utilisé par le système : il reste actif.");
        if (!a.active && before.is_money && (await accountBalance(run, id)) !== 0) throw new UserError("Ce compte contient encore de l'argent. Transférez-le avant de désactiver le compte.");
        await run("update accounts set code = $2, name = $3, active = $4 where id = $1", [id, a.code, a.name, a.active]);
        await audit(run, user, "Compte modifié", "account", id, before, a);
        return;
      }
      const type = f.pick("type", "Type", ["money", "asset", "income", "expense", "equity"] as const), isMoney = type === "money", currency = isMoney ? f.raw("currency") : null;
      const row = await one<{ id: number }>("insert into accounts (code, name, type, is_money, currency) values ($1, $2, $3, $4, $5) returning id", [a.code, a.name, isMoney ? "asset" : type, isMoney, currency], run);
      await audit(run, user, "Compte créé", "account", row!.id, null, { ...a, type, currency });
    });
    return "Compte enregistré.";
  });
}

// ─── Recettes et dépenses ───
export async function addIncome(fd: FormData) {
  return staff("books.write", async (user) => {
    const f = reader(fd), currency = f.raw("currency"), amount = f.amount("amount", currency), date = f.date("date", "Date"), description = f.text("description", "Description", { max: 200, required: true }), txRef = f.text("tx_ref", "Référence", { max: 80 });
    await tx(async (run) => {
      const category = await getAccount(run, f.id("account_id", "Catégorie"), "income"), money = await getAccount(run, f.id("money_account_id", "Compte"), "money", currency), project = await activeProject(run, f.id("project_id", "Fonds"));
      await lockBooks(run);
      if (txRef && (await one("select 1 from donations where status = 'verified' and account_id = $1 and lower(tx_ref) = lower($2) union all select 1 from incomes i where i.money_account_id = $1 and lower(i.tx_ref) = lower($2) and not exists (select 1 from journal_entries r where r.reversal_of = i.entry_id)", [money.id, txRef], run))) throw new UserError("Cette transaction est déjà enregistrée. L'ajouter la compterait deux fois.");
      const file = await document(run, fd);
      const entry = await post(run, user, { date, kind: "income", currency, key: `income:${f.key()}`, description, fileId: file, lines: [{ account: money.id, debit: amount }, { account: category.id, project: project.id, credit: amount }] });
      const ref = `REC-${date.slice(0, 4)}-${String(await nextNumber(run, `income-${date.slice(0, 4)}`)).padStart(5, "0")}`;
      const row = await one<{ id: number }>("insert into incomes (ref, income_date, description, amount, currency, account_id, money_account_id, project_id, donor_id, tx_ref, notes, file_id, entry_id, created_by) values ($1,$2::date,$3,$4,$5,$6,$7,$8,$9::bigint,$10,$11,$12::uuid,$13,$14) returning id", [ref, date, description, amount, currency, category.id, money.id, project.id, f.optionalId("donor_id"), txRef, f.text("notes", "Notes", { max: 1000 }), file, entry, user.id], run);
      await audit(run, user, "Recette enregistrée", "income", row!.id, null, { ref, amount, currency, fund: project.name });
    });
    return "Recette enregistrée.";
  });
}

type Expense = { id: number; ref: string; description: string; amount: number; currency: string; account_id: number; project_id: number; status: ExpenseStatus; file_id: string | null; entry_id: number | null };
async function lockExpense(run: Q, id: number, from: ExpenseStatus[]) {
  const x = await one<Expense>("select * from expenses where id = $1 for update", [id], run);
  if (!x) throw new UserError("Dépense introuvable.");
  if (!from.includes(x.status)) throw new UserError("Cette dépense a déjà changé d'état. Rechargez la page.");
  return x;
}
async function needDocument(run: Q, x: { amount: number; currency: string; file_id: string | null }) {
  const { documentFrom } = await getSetting("expenses", run);
  // Le seuil est fixé en FCFA ; dans une autre devise, la pièce est toujours demandée.
  if (documentFrom !== null && !x.file_id && (x.currency !== "XOF" || x.amount >= documentFrom)) throw new UserError("Ajoutez la facture ou le reçu : il est obligatoire pour cette dépense.");
}
export async function saveExpense(id: number | null, fd: FormData) {
  return staff("expenses.write", async (user) => {
    const f = reader(fd), currency = f.raw("currency");
    const e = { date: f.date("date", "Date"), description: f.text("description", "Description", { max: 200, required: true }), amount: f.amount("amount", currency), currency, supplier: f.text("supplier", "Fournisseur ou bénéficiaire", { max: 150, required: true }), responsible: f.text("responsible", "Responsable", { max: 120, required: true }), notes: f.text("notes", "Notes", { max: 1000 }) };
    const newId = await tx(async (run) => {
      if (!(await one("select 1 from currencies where code = $1", [currency], run))) throw new UserError("Devise : choisissez une option de la liste.");
      const account = await getAccount(run, f.id("account_id", "Catégorie"), "expense"), project = await activeProject(run, f.id("project_id", "Fonds")), file = await document(run, fd);
      if (id) {
        const before = await lockExpense(run, id, ["draft", "rejected"]);
        await run("update expenses set expense_date=$2::date, description=$3, amount=$4, currency=$5, account_id=$6, project_id=$7, supplier=$8, responsible=$9, notes=$10, file_id=coalesce($11::uuid, file_id), status='draft' where id=$1", [id, e.date, e.description, e.amount, e.currency, account.id, project.id, e.supplier, e.responsible, e.notes, file]);
        await audit(run, user, "Dépense modifiée", "expense", id, before, { ...e, category: account.name, fund: project.name });
        return id;
      }
      const ref = `DEP-${e.date.slice(0, 4)}-${String(await nextNumber(run, `expense-${e.date.slice(0, 4)}`)).padStart(5, "0")}`;
      const row = await one<{ id: number }>("insert into expenses (ref, request_key, expense_date, description, amount, currency, account_id, project_id, supplier, responsible, notes, file_id, created_by) values ($1,$2,$3::date,$4,$5,$6,$7,$8,$9,$10,$11,$12::uuid,$13) returning id", [ref, f.key(), e.date, e.description, e.amount, e.currency, account.id, project.id, e.supplier, e.responsible, e.notes, file, user.id], run);
      await audit(run, user, "Dépense créée", "expense", row!.id, null, { ref, ...e, category: account.name, fund: project.name });
      return row!.id;
    });
    return { ok: "Brouillon enregistré.", go: `/gestion/depenses/${newId}` };
  });
}
export async function submitExpense(id: number) {
  return staff("expenses.write", (user) => tx(async (run) => {
    const x = await lockExpense(run, id, ["draft"]);
    await needDocument(run, x);
    const { approval } = await getSetting("expenses", run);
    await run("update expenses set status = $2, status_note = '' where id = $1", [id, approval ? "submitted" : "approved"]);
    await audit(run, user, approval ? "Dépense soumise" : "Dépense soumise (approbation non exigée)", "expense", id, { status: x.status }, { status: approval ? "submitted" : "approved" });
    await notifyStaff(run, approval ? "expenses.approve" : "expenses.pay", { title: approval ? "Dépense à approuver" : "Dépense à payer", body: `${x.ref}, ${x.description}, ${formatMoney(x.amount, x.currency)}`, link: `/gestion/depenses/${id}` });
    after(flushMail);
    return approval ? "Dépense soumise à approbation." : "Dépense prête à être payée.";
  }));
}
export async function decideExpense(id: number, approve: boolean, fd: FormData) {
  return staff("expenses.approve", (user) => tx(async (run) => {
    const x = await lockExpense(run, id, ["submitted"]);
    const reason = approve ? "" : reasonOf(fd);
    await run("update expenses set status = $2, status_note = $3, approved_by = $4::bigint, approved_at = case when $4::bigint is null then null else now() end where id = $1", [id, approve ? "approved" : "rejected", reason, approve ? user.id : null]);
    await audit(run, user, approve ? "Dépense approuvée" : "Dépense refusée", "expense", id, { status: x.status }, { status: approve ? "approved" : "rejected", reason });
    if (approve) await notifyStaff(run, "expenses.pay", { title: "Dépense à payer", body: `${x.ref}, ${formatMoney(x.amount, x.currency)}`, link: `/gestion/depenses/${id}` });
    after(flushMail);
    return approve ? "Dépense approuvée." : "Dépense refusée.";
  }));
}
export async function payExpense(id: number, fd: FormData) {
  return staff("expenses.pay", (user) => tx(async (run) => {
    const f = reader(fd), date = f.date("date", "Date du paiement"), x = await lockExpense(run, id, ["approved"]);
    await needDocument(run, x);
    const money = await getAccount(run, f.id("money_account_id", "Compte utilisé"), "money", x.currency);
    const entry = await post(run, user, { date, kind: "expense", currency: x.currency, key: `expense:${id}`, description: `${x.ref} ${x.description}`, fileId: x.file_id, lines: [{ account: x.account_id, project: x.project_id, debit: x.amount }, { account: money.id, credit: x.amount }] });
    await run("update expenses set status = 'paid', paid_on = $2::date, money_account_id = $3, paid_by = $4, entry_id = $5 where id = $1", [id, date, money.id, user.id, entry]);
    await audit(run, user, "Dépense payée", "expense", id, { status: x.status }, { status: "paid", date, account: money.name });
    return "Paiement enregistré.";
  }));
}
export async function cancelExpense(id: number, fd: FormData) {
  return staff("expenses.approve", (user) => tx(async (run) => {
    const x = await lockExpense(run, id, ["draft", "submitted", "approved", "rejected", "paid"]), reason = reasonOf(fd);
    if (x.entry_id) await reverse(run, user, x.entry_id, reason);
    await run("update expenses set status = 'cancelled', status_note = $2 where id = $1", [id, reason]);
    await audit(run, user, "Dépense annulée", "expense", id, { status: x.status }, { status: "cancelled", reason });
    return x.entry_id ? "Dépense annulée par une contre-écriture." : "Dépense annulée.";
  }));
}

// ─── Trésorerie et journal ───
export async function addOpening(fd: FormData) {
  return staff("books.write", (user) => tx(async (run) => {
    const f = reader(fd), account = await getAccount(run, f.id("account_id", "Compte"), "money"), project = await activeProject(run, f.id("project_id", "Fonds")), amount = f.amount("amount", account.currency!);
    const id = await post(run, user, { date: f.date("date", "Date"), kind: "opening", currency: account.currency!, key: `opening:${f.key()}`, description: `Solde d'ouverture, ${account.name}`, lines: [{ account: account.id, debit: amount }, { account: await systemAccount(run, "opening"), project: project.id, credit: amount }] });
    await audit(run, user, "Solde d'ouverture enregistré", "journal", id);
    return "Solde d'ouverture enregistré.";
  }));
}
export async function addTransfer(fd: FormData) {
  return staff("books.write", (user) => tx(async (run) => {
    const f = reader(fd), date = f.date("date", "Date"), from = await getAccount(run, f.id("from_id", "Compte de départ"), "money"), to = await getAccount(run, f.id("to_id", "Compte d'arrivée"), "money");
    if (from.id === to.id) throw new UserError("Choisissez deux comptes différents.");
    const amount = f.amount("amount", from.currency!, "Montant envoyé"), note = f.text("reason", "Motif", { max: 200, required: true }), description = `${from.name} → ${to.name} : ${note}`, key = f.key();
    if (from.currency === to.currency) {
      await post(run, user, { date, kind: "transfer", currency: from.currency!, key: `transfer:${key}`, description, lines: [{ account: to.id, debit: amount }, { account: from.id, credit: amount }] });
      return "Transfert enregistré.";
    }
    // Deux devises : une écriture par devise, reliées par le compte de change. Le taux est écrit dans le journal.
    const received = f.amount("received", to.currency!, "Montant reçu après change"), project = (await activeProject(run, f.optionalId("project_id") ?? (await generalFund(run)))).id, exchange = await systemAccount(run, "exchange");
    const text = `${description} (change : ${formatMoney(amount, from.currency!)} = ${formatMoney(received, to.currency!)})`;
    await post(run, user, { date, kind: "transfer", currency: from.currency!, key: `transfer:${key}:1`, description: text, lines: [{ account: exchange, project, debit: amount }, { account: from.id, credit: amount }] });
    await post(run, user, { date, kind: "transfer", currency: to.currency!, key: `transfer:${key}:2`, description: text, lines: [{ account: to.id, debit: received }, { account: exchange, project, credit: received }] });
    return "Change enregistré, avec son taux.";
  }));
}
export async function moveFund(fd: FormData) {
  return staff("projects.manage", (user) => tx(async (run) => {
    const f = reader(fd), currency = f.raw("currency"), amount = f.amount("amount", currency), from = await activeProject(run, f.id("from_id", "Fonds de départ")), to = await activeProject(run, f.id("to_id", "Fonds d'arrivée")), reason = reasonOf(fd, "Justification");
    if (from.id === to.id) throw new UserError("Choisissez deux fonds différents.");
    if (from.restricted && !f.checked("agree")) throw new UserError(`L'argent du fonds « ${from.name} » est réservé. Confirmez que les donateurs ou la direction ont donné leur accord.`);
    if ((await fundBalance(run, from.id, currency)) < amount) throw new UserError(`Le fonds « ${from.name} » n'a pas assez d'argent.`);
    const account = await systemAccount(run, "fund_transfer");
    const id = await post(run, user, { date: today(), kind: "fund_transfer", currency, key: `fund:${f.key()}`, description: `${from.name} → ${to.name} : ${reason}`, lines: [{ account, project: from.id, debit: amount }, { account, project: to.id, credit: amount }] });
    await audit(run, user, "Transfert entre fonds", "journal", id, null, { from: from.name, to: to.name, amount, currency, reason, restricted: from.restricted });
    return "Transfert entre fonds enregistré.";
  }));
}
export async function reconcile(fd: FormData) {
  return staff("books.write", (user) => tx(async (run) => {
    const f = reader(fd), account = await getAccount(run, f.id("account_id", "Compte"), "money"), date = f.date("date", "Date du relevé"), actual = f.amount("actual", account.currency!, "Solde réel", 0);
    await lockBooks(run);
    const book = await accountBalance(run, account.id, date), diff = actual - book, explanation = f.text("explanation", "Explication", { max: 500, required: diff !== 0 });
    let entry: number | null = null;
    if (diff && f.checked("adjust")) {
      const project = (await activeProject(run, f.optionalId("project_id") ?? (await generalFund(run)))).id, gap = await systemAccount(run, "difference"), size = Math.abs(diff);
      entry = await post(run, user, { date, kind: "adjustment", currency: account.currency!, key: `reconcile:${f.key()}`, force: true, description: `Écart constaté sur ${account.name} : ${explanation}`, lines: diff > 0 ? [{ account: account.id, debit: size }, { account: gap, project, credit: size }] : [{ account: gap, project, debit: size }, { account: account.id, credit: size }] });
    }
    const row = await one<{ id: number }>("insert into reconciliations (account_id, as_of, book_balance, actual_balance, explanation, entry_id, created_by) values ($1, $2::date, $3, $4, $5, $6::bigint, $7) returning id", [account.id, date, book, actual, explanation, entry, user.id], run);
    await audit(run, user, "Rapprochement enregistré", "reconciliation", row!.id, null, { account: account.name, date, book, actual, adjusted: Boolean(entry) });
    return diff === 0 ? "Les comptes sont justes : aucun écart." : `Écart de ${diff > 0 ? "+" : "−"}${formatMoney(Math.abs(diff), account.currency!)} enregistré${entry ? " et ajusté" : ", sans ajustement"}.`;
  }));
}
export async function addManualEntry(fd: FormData) {
  return staff("books.write", (user) => tx(async (run) => {
    const f = reader(fd), currency = f.raw("currency"), debit = await getAccount(run, f.id("debit_id", "Compte débité"), "any", currency), credit = await getAccount(run, f.id("credit_id", "Compte crédité"), "any", currency), project = await activeProject(run, f.id("project_id", "Fonds")), amount = f.amount("amount", currency);
    if (debit.id === credit.id) throw new UserError("Choisissez deux comptes différents.");
    await post(run, user, { date: f.date("date", "Date"), kind: "manual", currency, key: `manual:${f.key()}`, description: f.text("description", "Description", { max: 200, required: true }), fileId: await document(run, fd), lines: [{ account: debit.id, project: debit.is_money ? null : project.id, debit: amount }, { account: credit.id, project: credit.is_money ? null : project.id, credit: amount }] });
    return "Écriture enregistrée.";
  }));
}
export async function reverseEntry(id: number, fd: FormData) {
  return staff("books.write", (user) => tx(async (run) => {
    const e = await one<{ kind: string }>("select kind from journal_entries where id = $1", [id], run);
    if (e?.kind === "donation") throw new UserError("Annulez ce don depuis sa fiche : la décharge doit être annulée en même temps.");
    if (e?.kind === "expense") throw new UserError("Annulez cette dépense depuis sa fiche.");
    const pair = await one<{ key: string }>("select left(source_key, -2) key from journal_entries where id = $1 and kind = 'transfer' and source_key ~ ':[12]$'", [id], run);
    const ids = pair ? await run<{ id: number }>("select id from journal_entries where source_key in ($1::text || ':1', $1::text || ':2') order by id", [pair.key]) : [{ id }];
    for (const x of ids) await reverse(run, user, x.id, reasonOf(fd));
    return "Écriture annulée par une contre-écriture.";
  }));
}
export async function setPeriod(month: string, close: boolean, fd: FormData) {
  return staff(close ? "books.write" : "settings.manage", (user) => tx(async (run) => {
    if (!/^\d{4}-(0[1-9]|1[0-2])-01$/.test(month) || month > today()) throw new UserError("Mois incorrect.");
    if (close && month.slice(0, 7) === today().slice(0, 7)) throw new UserError("Le mois en cours ne peut pas encore être clôturé.");
    await lockBooks(run);
    if (close) await run("insert into closed_periods (month, closed_by) values ($1::date, $2) on conflict do nothing", [month, user.id]);
    else await run("delete from closed_periods where month = $1::date", [month]);
    await audit(run, user, close ? "Mois clôturé" : "Mois rouvert", "period", month.slice(0, 7), null, close ? null : { reason: reasonOf(fd) });
    return close ? "Mois clôturé." : "Mois rouvert.";
  }));
}

// ─── Équipe et réglages ───
export async function inviteUser(fd: FormData) {
  return staff("users.manage", async (user) => {
    const f = reader(fd), email = f.email(), role = f.raw("role"), name = f.text("name", "Nom", { max: 120, required: true });
    if (!isRole(role)) throw new UserError("Choisissez un rôle.");
    const r = await tx(async (run) => {
      if (await one("select 1 from users where email = $1", [email], run)) throw new UserError("Cette personne a déjà un compte : changez son rôle dans la liste.");
      await audit(run, user, "Membre invité", "user", email, null, { role, canVerify: f.checked("can_verify") });
      return invite(run, user, { email, name, role, canVerify: f.checked("can_verify"), donor: null });
    });
    after(flushMail);
    return r;
  });
}
export async function updateUser(id: number, fd: FormData) {
  return staff("users.manage", async (user) => { const r = await tx(async (run) => {
    const f = reader(fd), role = f.raw("role"), active = f.checked("active"), verifyRight = f.checked("can_verify");
    if (!isRole(role)) throw new UserError("Choisissez un rôle.");
    if (id === user.id && (role !== "super_admin" || !active)) throw new UserError("Vous ne pouvez pas retirer vos propres droits.");
    const before = await one<{ role: Role; active: boolean; can_verify: boolean; email: string; name: string }>("select role, active, can_verify, email, name from users where id = $1 for update", [id], run);
    if (!before) throw new UserError("Compte introuvable.");
    await run("update users set role = $2, active = $3, can_verify = $4, approved_at = case when $5 then coalesce(approved_at, now()) else approved_at end where id = $1", [id, role, active, verifyRight, isStaff({ role })]);
    if (id !== user.id) await closeAllSessions(id, run);
    await audit(run, user, "Droits modifiés", "user", id, { role: before.role, active: before.active, can_verify: before.can_verify }, { role, active, can_verify: verifyRight });
    // L'adresse d'un compte partenaire n'a jamais été contrôlée : son mot de passe actuel ne doit pas ouvrir la gestion.
    if (isStaff(before) || !isStaff({ role })) return "Droits enregistrés.";
    await run(`update users set password_hash = $2, ${CLEAR_TOTP} where id = $1`, [id, await hashPassword(newToken())]);
    if (!active) return "Droits enregistrés. Créez un lien de mot de passe quand vous activerez ce compte.";
    const link = await invite(run, user, { email: before.email, name: before.name, role: "partner", canVerify: false, donor: null, reset: id });
    return { ...link, ok: `Droits enregistrés. Par sécurité, l'ancien mot de passe ne marche plus. ${link.ok}` };
  }); after(flushMail); return r; });
}
/** Téléphone et codes de secours perdus. À faire seulement après avoir reconnu la personne. */
export async function dropTwofa(id: number) {
  return staff("users.manage", async (user) => {
    if (id === user.id) throw new UserError("Pour votre compte, passez par « Mon profil ».");
    await tx(async (run) => {
      const u = await one<{ id: number; email: string }>(`update users set ${CLEAR_TOTP} where id = $1 and totp_enabled_at is not null returning id, email`, [id], run);
      if (!u) throw new UserError("La double authentification n'est pas active sur ce compte.");
      await closeAllSessions(id, run);
      await audit(run, user, "Double authentification retirée par l'équipe", "user", id);
      await notifyMember(run, u, { title: "Double authentification retirée", body: "Notre équipe l'a retirée de votre compte. Si vous ne l'avez pas demandé, contactez-nous vite." });
    });
    after(flushMail);
    return "Double authentification retirée. La personne peut l'activer à nouveau dans son profil.";
  });
}
export async function resetUser(id: number) {
  return staff("users.manage", async (user) => {
    const r = await tx(async (run) => {
      const u = await one<{ email: string; name: string }>("select email, name from users where id = $1 and active", [id], run);
      if (!u) throw new UserError("Ce compte n'est pas actif.");
      await audit(run, user, "Lien de mot de passe créé", "user", id);
      return invite(run, user, { ...u, role: "partner", canVerify: false, donor: null, reset: id });
    });
    after(flushMail);
    return r;
  });
}
async function change<K extends keyof Settings>(user: User, run: Q, key: K, value: Settings[K]) {
  const before = await getSetting(key, run);
  await saveSetting(run, key, value);
  await audit(run, user, "Réglage modifié", "setting", key, before as object, value as object);
}
export async function saveOrg(fd: FormData) {
  return staff("settings.manage", (user) => tx(async (run) => {
    const f = reader(fd);
    await change(user, run, "org", { name: f.text("name", "Nom officiel", { max: 150, required: true }), address: f.text("address", "Adresse", { max: 200 }), phone: f.text("phone", "Téléphone", { max: 40 }), email: f.email("email", false) });
    return "Informations enregistrées.";
  }));
}
export async function saveReceiptSettings(fd: FormData) {
  return staff("settings.manage", async (user) => {
    const f = reader(fd), format = f.text("format", "Format", { max: 50, required: true });
    if (!/^[A-Z0-9/_.-]*\{AAAA\}[A-Z0-9/_.-]*\{0{4,8}\}$/.test(format)) throw new UserError("Le format doit contenir l'année {AAAA}, puis finir par le compteur {000000}. Exemple : CF-DON-{AAAA}-{000000}.");
    await tx(async (run) => {
      const old = await getSetting("receipt", run);
      const [signature, stamp] = [await readUpload(fd.get("signature"), { images: true }), await readUpload(fd.get("stamp"), { images: true })];
      await change(user, run, "receipt", { format, signatory: f.text("signatory", "Nom du signataire", { max: 100 }), title: f.text("title", "Fonction", { max: 100 }), signature: signature ? await saveFile(run, "signature", signature) : old.signature, stamp: stamp ? await saveFile(run, "stamp", stamp) : old.stamp });
    });
    return "Réglages des décharges enregistrés.";
  });
}
export async function savePublicSettings(fd: FormData) {
  return staff("settings.manage", (user) => tx(async (run) => {
    const f = reader(fd), show = (k: string) => f.checked(k);
    await change(user, run, "indicators", { total: show("total"), donors: show("donors"), projects: show("projects"), allocated: show("allocated") });
    const active = await run<{ code: string }>("select code from currencies where active");
    const suggested: Record<string, number[]> = {};
    for (const { code } of active) suggested[code] = f.raw(`s_${code}`).split(";").map((x) => x.trim()).filter(Boolean).slice(0, 6).map((x) => {
      const v = parseMoney(x, code);
      if (!v) throw new UserError(`Montants proposés en ${code} : écrivez par exemple 2000 ; 5000 ; 10000.`);
      return v;
    });
    await change(user, run, "donation", { suggested });
    return "Page de don mise à jour.";
  }));
}
export async function saveExpenseSettings(fd: FormData) {
  return staff("settings.manage", (user) => tx(async (run) => {
    const f = reader(fd);
    await change(user, run, "expenses", { approval: f.checked("approval"), documentFrom: f.raw("document_from") === "" ? null : f.amount("document_from", "XOF", "Seuil", 0) });
    return "Règles enregistrées.";
  }));
}
export async function saveCurrency(fd: FormData) {
  return staff("settings.manage", (user) => tx(async (run) => {
    const f = reader(fd), code = f.raw("code").toUpperCase(), active = f.checked("active");
    if (!/^[A-Z]{3}$/.test(code)) throw new UserError("Le code d'une devise a trois lettres, par exemple CAD.");
    try { new Intl.NumberFormat("fr", { style: "currency", currency: code }); } catch { throw new UserError("Code de devise inconnu."); }
    if (!active && !(await one("select 1 from currencies where active and code <> $1", [code], run))) throw new UserError("Gardez au moins une devise active.");
    await run("insert into currencies (code, name, decimals, active) values ($1, $2, $3, $4) on conflict (code) do update set name = excluded.name, active = excluded.active", [code, f.text("name", "Nom", { max: 60, required: true }), decimalsOf(code), active]);
    await audit(run, user, "Devise enregistrée", "currency", code, null, { active });
    return "Devise enregistrée.";
  }));
}
export async function retryMail() {
  return staff("donations.manage", async (user) => {
    if (!mailReady()) throw new UserError("Les e-mails ne sont pas activés sur le serveur.");
    if (can(user, "settings.manage")) await tx((run) => run("update notifications set attempts = 0, email_at = null, email_status = 'pending' where email_status = 'failed'"));
    const r = await flushMail();
    return `${r.sent} e-mail(s) envoyé(s), ${r.failed} échec(s).`;
  });
}
export async function markStaffRead() {
  return attempt(async () => {
    const user = await getUser();
    if (!user) throw new UserError("Votre session a expiré. Reconnectez-vous.");
    await tx((run) => run("update notifications set read_at = now() where user_id = $1 and not for_donor and read_at is null", [user.id]));
    revalidatePath("/gestion", "layout");
    return "Notifications lues.";
  });
}
