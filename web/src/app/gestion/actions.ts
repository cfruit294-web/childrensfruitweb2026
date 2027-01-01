"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { getAccount, linkApproval, post } from "@/lib/accounting";
import { attempt, staff } from "@/lib/action";
import { close, propose, sign } from "@/lib/approvals";
import { audit } from "@/lib/audit";
import { closeAllSessions, getUser, hashPassword, newToken, sha256, limit } from "@/lib/auth";
import { one, tx, type Q } from "@/lib/db";
import { DONOR_TYPES, type DonorType } from "@/lib/donation-labels";
import { askDonor, cancelDonation, createIntention, lockDonation } from "@/lib/donations";
import { UserError } from "@/lib/errors";
import { readExcel, readUpload, saveFile } from "@/lib/files";
import { getYear } from "@/lib/fiscal";
import { storageReady, tryStorage } from "@/lib/storage";
import { reader } from "@/lib/form";
import { decimalsOf, parseMoney } from "@/lib/money";
import { flushMail, mailOnly, mailReady, notifyMember, notifyStaff, trySend } from "@/lib/notify";
import { mailFacts } from "@/lib/mail-config";
import { CLEAR_TOTP } from "@/lib/login";
import { can, FUNCTIONS, isFn, isRole, isStaff, type Role, type User } from "@/lib/permissions";
import { activeProject, lockExpense, needDocument, writeMethod } from "@/lib/operations";
import { issuePdf, issuePending } from "@/lib/receipts";
import { getSetting, nextNumber, saveSetting, type Settings } from "@/lib/settings";
import { planHash, planImport } from "@/lib/workbook";

/** Adresse affichée à l'écran seulement. Les e-mails utilisent SITE_URL. */
const origin = async () => { const h = await headers(), host = h.get("host") ?? ""; return `${/^(localhost|127\.)/.test(host) ? "http" : "https"}://${host}`; };
const reasonOf = (fd: FormData, label = "Motif") => reader(fd).text("reason", label, { max: 500, required: true });
const document = async (run: Q, fd: FormData) => { const f = await readUpload(fd.get("file")); return f ? saveFile(run, "document", f) : null; };

// ─── Dons ───
export async function addIntention(fd: FormData) {
  return staff("donations.manage", async (user) => {
    const { id } = await tx((run) => createIntention(run, reader(fd), user, false));
    after(flushMail);
    return { ok: "Intention enregistrée.", go: `/gestion/dons/${id}` };
  });
}
export async function verifyDonation(id: number, fd: FormData) {
  return staff("donations.verify", async (user) => { const r = await tx((run) => propose(run, user, "donation", [id], fd)); after(flushMail); return r; });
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
/** Une simple intention se classe tout de suite. Un don vérifié est dans les comptes : trois signatures. */
export async function cancelGift(id: number, fd: FormData) {
  return staff("donations.verify", async (user) => {
    const r = await tx(async (run) => {
      if ((await lockDonation(run, id)).status === "verified") return propose(run, user, "donation_cancel", [id], fd);
      await cancelDonation(run, user, id, reasonOf(fd));
      return "Don annulé. L'historique est conservé.";
    });
    after(flushMail);
    return r;
  });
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
/** Retirer un moyen de paiement est immédiat. L'afficher, ou changer un numéro affiché, demande les trois signatures. */
export async function saveMethod(id: number | null, fd: FormData) {
  return staff("methods.manage", async (user) => {
    const f = reader(fd), r = await tx((run) => (f.checked("active") ? propose(run, user, "method", [id], fd) : writeMethod(run, user, user, id, f)));
    after(flushMail);
    return r;
  });
}
export async function saveProject(id: number | null, fd: FormData) {
  return staff("projects.manage", async (user) => { const r = await tx((run) => propose(run, user, "project", [id], fd)); after(flushMail); return r; });
}
export async function saveAccount(id: number | null, fd: FormData) {
  return staff("books.write", async (user) => { const r = await tx((run) => propose(run, user, "account", [id], fd)); after(flushMail); return r; });
}

// ─── Recettes et dépenses ───
export async function addIncome(fd: FormData) {
  return staff("books.write", async (user) => { const r = await tx((run) => propose(run, user, "income", [], fd)); after(flushMail); return r; });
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
  return staff("expenses.write", async (user) => {
    const r = await tx(async (run) => {
      const x = await lockExpense(run, id, ["draft"]);
      await needDocument(run, x);
      await run("update expenses set status = 'submitted', status_note = '' where id = $1", [id]);
      await audit(run, user, "Dépense soumise", "expense", id, { status: x.status }, { status: "submitted" });
      return propose(run, user, "expense", [id]);
    });
    after(flushMail);
    return r;
  });
}
export async function payExpense(id: number, fd: FormData) {
  return staff("expenses.pay", (user) => tx(async (run) => {
    const f = reader(fd), date = f.date("date", "Date du paiement"), x = await lockExpense(run, id, ["approved"]);
    await needDocument(run, x);
    const money = await getAccount(run, f.id("money_account_id", "Compte utilisé"), "money", x.currency);
    // Le paiement s'appuie sur la dépense déjà signée trois fois.
    const signed = await one<{ id: number }>("select id from approvals where op = 'expense' and args->>0 = $1::text and status = 'done' order by id desc limit 1", [String(id)], run);
    if (!signed) throw new UserError("Cette dépense n'a pas ses trois signatures. Annulez-la, puis recréez-la.");
    await linkApproval(run, signed.id);
    const entry = await post(run, user, { date, kind: "expense", currency: x.currency, key: `expense:${id}`, description: `${x.ref} ${x.description}`, fileId: x.file_id, lines: [{ account: x.account_id, project: x.project_id, debit: x.amount }, { account: money.id, credit: x.amount }] });
    await run("update expenses set status = 'paid', paid_on = $2::date, money_account_id = $3, paid_by = $4, entry_id = $5 where id = $1", [id, date, money.id, user.id, entry]);
    await audit(run, user, "Dépense payée", "expense", id, { status: x.status }, { status: "paid", date, account: money.name });
    return "Paiement enregistré.";
  }));
}
export async function cancelExpense(id: number, fd: FormData) {
  return staff("expenses.approve", async (user) => {
    const r = await tx(async (run) => {
      const x = await lockExpense(run, id, ["draft", "submitted", "approved", "rejected", "paid"]), reason = reasonOf(fd);
      if (x.status === "paid") return propose(run, user, "expense_cancel", [id], fd);
      await run("update approvals set status = 'cancelled', closed_by = $2, closed_at = now(), reason = $3 where op = 'expense' and args->>0 = $1::text and status in ('prepared','submitted','confirmed')", [String(id), user.id, reason]);
      await run("update expenses set status = 'cancelled', status_note = $2 where id = $1", [id, reason]);
      await audit(run, user, "Dépense annulée", "expense", id, { status: x.status }, { status: "cancelled", reason });
      return "Dépense annulée.";
    });
    after(flushMail);
    return r;
  });
}

// ─── Les trois signatures ───
export async function signRequest(id: number, seen: string) {
  return staff("books.view", async (user) => {
    let r = await tx((run) => sign(run, user, id, seen));
    // Le don est acquis : un souci de PDF se reprend depuis sa fiche, sans toucher aux comptes.
    const receipt = await one<{ id: number }>("select r.id from approvals a join receipts r on r.donation_id::text = a.args->>0 where a.id = $1 and a.op = 'donation' and a.status = 'done' and r.file_id is null", [id]);
    if (receipt) try { await issuePdf(receipt.id); } catch (e) {
      if (!(e instanceof UserError)) console.error("PDF de décharge :", e);
      r += ` Le PDF reste à créer : ${e instanceof UserError ? e.message : "réessayez depuis la fiche du don."}`;
    }
    after(flushMail);
    return r;
  });
}
export async function closeRequest(id: number, refuse: boolean, fd: FormData) {
  return staff("approvals.propose", async (user) => { const r = await tx((run) => close(run, user, id, refuse === true, reasonOf(fd))); after(flushMail); return r; });
}

// ─── Trésorerie et journal ───
export async function addOpening(fd: FormData) {
  return staff("books.write", async (user) => { const r = await tx((run) => propose(run, user, "opening", [], fd)); after(flushMail); return r; });
}
export async function addTransfer(fd: FormData) {
  return staff("books.write", async (user) => { const r = await tx((run) => propose(run, user, "transfer", [], fd)); after(flushMail); return r; });
}
export async function moveFund(fd: FormData) {
  return staff("projects.manage", async (user) => { const r = await tx((run) => propose(run, user, "fund_transfer", [], fd)); after(flushMail); return r; });
}
export async function reconcile(fd: FormData) {
  return staff("books.write", async (user) => { const r = await tx((run) => propose(run, user, "reconcile", [], fd)); after(flushMail); return r; });
}
export async function addManualEntry(fd: FormData) {
  return staff("books.write", async (user) => { const r = await tx((run) => propose(run, user, "manual", [], fd)); after(flushMail); return r; });
}
export async function reverseEntry(id: number, fd: FormData) {
  return staff("books.write", async (user) => { const r = await tx((run) => propose(run, user, "reversal", [id], fd)); after(flushMail); return r; });
}
export async function setPeriod(month: string, close: boolean, fd: FormData) {
  return staff(close ? "books.write" : "settings.manage", async (user) => { const r = await tx((run) => propose(run, user, "period", [month, close], fd)); after(flushMail); return r; });
}

// ─── Exercices comptables ───
export async function saveYear(id: number | null, fd: FormData) {
  return staff("years.manage", async (user) => {
    const f = reader(fd), y = { name: f.text("name", "Nom", { max: 60, required: true }), starts_on: f.date("starts_on", "Début", true), ends_on: f.date("ends_on", "Fin", true) };
    const next = new Date(Date.parse(y.ends_on) + 86_400_000).toISOString().slice(0, 10), limit = new Date(`${y.starts_on}T00:00:00Z`);
    limit.setUTCMonth(limit.getUTCMonth() + 18);
    if (!y.starts_on.endsWith("-01") || !next.endsWith("-01")) throw new UserError("Un exercice commence le premier jour d'un mois et finit le dernier jour d'un mois.");
    if (y.ends_on <= y.starts_on || next > limit.toISOString().slice(0, 10)) throw new UserError("Un exercice dure de 1 à 18 mois. D'habitude, il dure 12 mois.");
    await tx(async (run) => {
      const before = id === null ? null : await getYear(id, run);
      if (before?.status === "closed") throw new UserError("Cet exercice est clôturé : il ne se modifie plus.");
      const clash = await one<{ name: string }>("select name from fiscal_years where id is distinct from $1::bigint and (lower(name) = lower($4) or (starts_on <= $3::date and ends_on >= $2::date)) limit 1", [id, y.starts_on, y.ends_on, y.name], run);
      if (clash) throw new UserError(`L'exercice « ${clash.name} » a déjà ce nom ou couvre déjà une partie de ces dates.`);
      const row = id === null ? await one<{ id: number }>("insert into fiscal_years (name, starts_on, ends_on, created_by) values ($1, $2::date, $3::date, $4) returning id", [y.name, y.starts_on, y.ends_on, user.id], run) : await one<{ id: number }>("update fiscal_years set name = $2, starts_on = $3::date, ends_on = $4::date where id = $1 returning id", [id, y.name, y.starts_on, y.ends_on], run);
      await audit(run, user, id === null ? "Exercice défini" : "Exercice modifié", "period", row!.id, before && { name: before.name, starts_on: before.starts_on, ends_on: before.ends_on }, y);
    });
    return "Exercice enregistré.";
  });
}
export async function closeYear(id: number, close: boolean, fd: FormData) {
  return staff(close ? "books.write" : "settings.manage", async (user) => { const r = await tx((run) => propose(run, user, "year_close", [id, close], fd)); after(flushMail); return r; });
}
/** Le fichier est contrôlé en entier, puis gardé avec la demande. Rien n'entre dans les comptes avant la troisième signature. */
export async function importBook(yearId: number, fd: FormData) {
  return staff("books.write", async (user) => {
    const file = await readExcel(fd.get("file"));
    const r = await tx(async (run) => {
      const plan = await planImport(run, await getYear(yearId, run), file.data), hash = planHash(plan);
      if (await one("select 1 from approvals where op = 'import' and args->>2 = $1 and status in ('prepared','submitted','confirmed')", [hash], run)) throw new UserError("Ces changements attendent déjà les signatures. Voyez la page Validations.");
      const args = [await saveFile(run, "document", file), yearId, hash], form = new FormData();
      form.set("form_key", reader(fd).key());
      const ok = await propose(run, user, "import", args, form), a = await one<{ id: number }>("select id from approvals where op = 'import' and args->>0 = $1", [args[0]], run);
      return { ok: `${plan.added} écriture(s) à ajouter, ${plan.corrected} à corriger. ${ok}`, link: `/gestion/exercices/import/${a!.id}` };
    });
    after(flushMail);
    return r;
  });
}

// ─── Équipe et réglages ───
/** Changer une personne qui signe affaiblirait le contrôle en silence : les trois signataires et les super administrateurs sont prévenus. */
/** Cette personne signe des comptes ou des certificats. */
const isSigner = async (run: Q, id: number) => Boolean(await one("select 1 from user_functions where user_id = $1 and revoked_at is null and function <> 'courses'", [id], run));
async function warnSigners(run: Q, user: User, name: string, roles: Role[], signer = false) {
  if (!signer && !roles.some((r) => r === "finance" || r === "president" || r === "super_admin")) return;
  await notifyStaff(run, ["approvals.submit", "approvals.confirm", "approvals.validate", "users.manage"], { title: "Accès d'un signataire modifié", body: `${name}, par ${user.name}. Si ce changement n'est pas normal, réagissez vite.`, link: "/gestion/notifications" });
}
export async function inviteUser(fd: FormData) {
  return staff("users.manage", async (user) => {
    const f = reader(fd), email = f.email(), role = f.raw("role"), name = f.text("name", "Nom", { max: 120, required: true });
    if (!isRole(role) || role === "student") throw new UserError("Choisissez un rôle.");
    const r = await tx(async (run) => {
      if (await one("select 1 from users where email = $1", [email], run)) throw new UserError("Cette personne a déjà un compte : changez son rôle dans la liste.");
      await audit(run, user, "Membre invité", "user", email, null, { role, canVerify: f.checked("can_verify") });
      await warnSigners(run, user, name, [role]);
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
    if (role === "student" && before.role !== "student") throw new UserError("Un étudiant s'inscrit lui-même à une formation.");
    const held = await isSigner(run, id); // quitter l'équipe les retire
    await run("update users set role = $2, active = $3, can_verify = $4, approved_at = case when $5 then coalesce(approved_at, now()) else approved_at end where id = $1", [id, role, active, verifyRight, isStaff({ role })]);
    if (id !== user.id) await closeAllSessions(id, run);
    await audit(run, user, "Droits modifiés", "user", id, { role: before.role, active: before.active, can_verify: before.can_verify }, { role, active, can_verify: verifyRight });
    if (role !== before.role || active !== before.active) await warnSigners(run, user, before.name, [role, before.role], held);
    // L'adresse d'un compte partenaire n'a jamais été contrôlée : son mot de passe actuel ne doit pas ouvrir la gestion.
    if (isStaff(before) || !isStaff({ role })) return "Droits enregistrés.";
    await run(`update users set password_hash = $2, ${CLEAR_TOTP} where id = $1`, [id, await hashPassword(newToken())]);
    if (!active) return "Droits enregistrés. Créez un lien de mot de passe quand vous activerez ce compte.";
    const link = await invite(run, user, { email: before.email, name: before.name, role: "partner", canVerify: false, donor: null, reset: id });
    return { ...link, ok: `Droits enregistrés. Par sécurité, l'ancien mot de passe ne marche plus. ${link.ok}` };
  }); after(flushMail); return r; });
}
/** Fondateur, protection de l'enfance, administrateur signataire, responsable des formations. */
export async function setFunction(id: number, grant: boolean, fd: FormData) {
  return staff("users.manage", async (user) => {
    const fn = reader(fd).raw("function");
    if (!isFn(fn)) throw new UserError("Choisissez une fonction.");
    await tx(async (run) => {
      const u = await one<{ id: number; email: string; name: string; role: Role; active: boolean }>("select id, email, name, role, active from users where id = $1 for update", [id], run);
      if (!u) throw new UserError("Compte introuvable.");
      if (grant) {
        if (!u.active || !isStaff(u)) throw new UserError("Donnez d'abord à cette personne un rôle dans l'équipe, par exemple « Membre de l'équipe ».");
        const holder = await one<{ name: string }>("select p.name from user_functions x join users p on p.id = x.user_id where x.function = $1 and x.revoked_at is null and (x.user_id = $2 or $1 <> 'courses')", [fn, id], run);
        if (holder) throw new UserError(`${holder.name} a déjà la fonction « ${FUNCTIONS[fn]} ». Retirez-la d'abord.`);
        await run("insert into user_functions (user_id, function, granted_by) values ($1, $2, $3)", [id, fn, user.id]);
      } else if (!(await one("update user_functions set revoked_at = now(), revoked_by = $3 where user_id = $1 and function = $2 and revoked_at is null returning id", [id, fn, user.id], run))) throw new UserError("Cette personne n'a pas cette fonction.");
      await audit(run, user, grant ? "Fonction attribuée" : "Fonction retirée", "user", id, null, { fonction: FUNCTIONS[fn] });
      if (fn !== "courses") await warnSigners(run, user, `${u.name} (${FUNCTIONS[fn]})`, [], true);
      // Un lien de mot de passe créé avant ne doit pas ouvrir le compte d'un signataire.
      if (grant && fn !== "courses") await run("update invites set used_at = now() where user_id = $1 and kind = 'reset' and used_at is null", [id]);
      if (id !== user.id) await notifyMember(run, u, { title: grant ? "Nouvelle fonction" : "Fonction retirée", body: FUNCTIONS[fn], link: "/gestion" });
    });
    after(flushMail);
    return grant ? "Fonction attribuée." : "Fonction retirée.";
  });
}
/** Téléphone et codes de secours perdus. À faire seulement après avoir reconnu la personne. */
export async function dropTwofa(id: number) {
  return staff("users.manage", async (user) => {
    if (id === user.id) throw new UserError("Pour votre compte, passez par « Mon profil ».");
    await tx(async (run) => {
      const u = await one<{ id: number; email: string; name: string; role: Role }>(`update users set ${CLEAR_TOTP} where id = $1 and totp_enabled_at is not null returning id, email, name, role`, [id], run);
      if (!u) throw new UserError("La double authentification n'est pas active sur ce compte.");
      await closeAllSessions(id, run);
      await audit(run, user, "Double authentification retirée par l'équipe", "user", id);
      await warnSigners(run, user, u.name, [u.role], await isSigner(run, id));
      await notifyMember(run, u, (say) => ({ title: say("Double authentification retirée", "Two-step verification removed"), body: say("Notre équipe l'a retirée de votre compte. Si vous ne l'avez pas demandé, contactez-nous vite.", "Our team removed it from your account. If you did not ask for this, contact us right away.") }));
    });
    after(flushMail);
    return "Double authentification retirée. La personne peut l'activer à nouveau dans son profil.";
  });
}
export async function resetUser(id: number) {
  return staff("users.manage", async (user) => {
    const r = await tx(async (run) => {
      const u = await one<{ email: string; name: string; role: Role }>("select email, name, role from users where id = $1 and active", [id], run);
      if (!u) throw new UserError("Ce compte n'est pas actif.");
      await audit(run, user, "Lien de mot de passe créé", "user", id);
      const signer = await isSigner(run, id);
      // Sinon, la personne qui crée le lien pourrait entrer dans le compte et signer à la place d'un autre.
      if (signer && !mailReady()) throw new UserError("Cette personne signe des documents : son lien part seulement à son adresse e-mail. Activez d'abord l'envoi d'e-mails.");
      await warnSigners(run, user, u.name, [u.role], signer);
      const made = await invite(run, user, { ...u, role: "partner", canVerify: false, donor: null, reset: id });
      return signer ? { ok: `Le lien part à ${u.email}. Il n'est pas affiché ici, car cette personne signe des documents.` } : made;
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
    await change(user, run, "expenses", { approval: true, documentFrom: f.raw("document_from") === "" ? null : f.amount("document_from", "XOF", "Seuil", 0) });
    return "Règles enregistrées.";
  }));
}
export async function saveMediaSettings(fd: FormData) {
  return staff("settings.manage", (user) => tx(async (run) => {
    const f = reader(fd), size = (k: string, label: string, max: number) => { const n = Number(f.raw(k)); if (!Number.isInteger(n) || n < 1 || n > max) throw new UserError(`${label} : indiquez un nombre entre 1 et ${max}.`); return n; };
    await change(user, run, "media", { video: size("video", "Vidéo MP4", 5000), pdf: size("pdf", "PDF", 500) });
    return "Limites enregistrées.";
  }));
}
export async function testStorage() {
  return staff("settings.manage", async () => {
    if (!storageReady()) throw new UserError("Le stockage des fichiers n'est pas réglé sur le serveur.");
    try { await tryStorage(); } catch (e) { console.error("[stockage]", (e as Error).message); throw new UserError("Le stockage a refusé l'essai. Vérifiez le nom du bucket et les clés Cloudflare R2."); }
    return "Le stockage marche : un petit fichier a été écrit, relu puis effacé.";
  });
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
/** Un message d'essai, seulement à l'adresse de la personne connectée. */
export async function testMail() {
  return staff("settings.manage", async (user) => {
    await limit("essai-mail", String(user.id), 5, 15);
    const problem = await trySend(user.email, "Essai d'envoi", "Ce message confirme que le site peut envoyer des e-mails.");
    if (problem) throw new UserError(`${problem} ${mailFacts(process.env)}`.trim());
    return `Message accepté par le serveur, pour ${user.email}. Regardez aussi dans les indésirables.`;
  });
}
/** Marque une notification comme lue, puis ouvre la page concernée. */
export async function openNote(id: number) {
  const user = await getUser();
  if (!user) redirect("/gestion/connexion");
  const link = Number.isSafeInteger(id) ? (await tx((run) => run<{ link: string }>("update notifications set read_at = coalesce(read_at, now()) where id = $1 and user_id = $2 and not for_donor returning link", [id, user.id])))[0]?.link : "";
  revalidatePath("/gestion", "layout");
  redirect(link && /^\/(?![/\\])/.test(link) ? link : "/gestion/notifications");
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
