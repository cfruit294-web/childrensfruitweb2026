import "server-only";
import { randomUUID } from "node:crypto";
import { linkApproval } from "@/lib/accounting";
import { audit } from "@/lib/audit";
import { one, type Q } from "@/lib/db";
import { UserError } from "@/lib/errors";
import { readUpload, saveFile } from "@/lib/files";
import { reader } from "@/lib/form";
import { formatMoney, parseMoney } from "@/lib/money";
import { notifyMember, notifyStaff } from "@/lib/notify";
import { OPERATIONS, type Args, type OpId } from "@/lib/operations";
import { can, type Permission, type User } from "@/lib/permissions";
import { formatDate } from "@/lib/site";

export const APPROVAL_STATUSES = { prepared: "À soumettre", submitted: "À confirmer", confirmed: "À valider", done: "Validée", refused: "Refusée", cancelled: "Retirée" } as const;
export type ApprovalStatus = keyof typeof APPROVAL_STATUSES;
export type Approval = {
  id: number; op: OpId; args: Args; fields: Record<string, string>; file_id: string | null; title: string; facts: [string, string][]; status: ApprovalStatus; created_by: number; created_at: Date;
  submitted_by: number | null; submitted_at: Date | null; confirmed_by: number | null; confirmed_at: Date | null; validated_by: number | null; validated_at: Date | null; closed_at: Date | null; reason: string; result: string;
};
type Step = { permission: Permission; next: "submitted" | "confirmed" | "done"; who: string; verb: string; done: string };
export const STEPS: Partial<Record<ApprovalStatus, Step>> = {
  prepared: { permission: "approvals.submit", next: "submitted", who: "à la personne responsable de la comptabilité", verb: "Soumettre", done: "Opération soumise" },
  submitted: { permission: "approvals.confirm", next: "confirmed", who: "au Vice-président", verb: "Confirmer", done: "Opération confirmée" },
  confirmed: { permission: "approvals.validate", next: "done", who: "au Fondateur", verb: "Valider", done: "Opération validée" },
};
const LINK = "/gestion/validations";
/** Le responsable des dons ne voit pas les comptes : il suit sa demande sur la fiche du don. */
const linkFor = (a: Pick<Approval, "op" | "args">) => (a.op.startsWith("donation") ? `/gestion/dons/${a.args[0]}` : LINK);

/** Prépare une demande. L'opération est essayée puis défaite : une erreur se voit tout de suite, et rien n'entre dans les comptes. */
export async function propose(run: Q, user: User, op: OpId, args: Args, fd: FormData = new FormData()): Promise<string> {
  const def = OPERATIONS[op], fields: Record<string, string> = {};
  for (const [k, v] of fd) if (typeof v === "string" && !k.startsWith("$")) fields[k] = v.replace(/\u0000/g, "").slice(0, 5000);
  if (Object.keys(fields).length > 40) throw new UserError("Rechargez la page, puis recommencez.");
  const upload = await readUpload(fd.get("file")), file = upload ? await saveFile(run, "document", upload) : null;
  if (args[0] != null && (await one("select 1 from approvals where op = $1 and args = $2::jsonb and status in ('prepared','submitted','confirmed')", [op, JSON.stringify(args)], run))) throw new UserError("Une demande est déjà en cours pour cette opération. Voyez la page Validations.");
  // Les valeurs actuelles sont lues avant l'essai.
  const facts = [...(await def.facts?.(run, args) ?? []), ...(await describe(run, op, fields))];
  await run("savepoint essai");
  await def.run(run, user, args, reader(form(fields)), file, user);
  await run("rollback to savepoint essai");
  const direct = can(user, "approvals.submit");
  const a = await one<{ id: number }>(
    "insert into approvals (request_key, op, args, fields, file_id, title, facts, status, created_by, submitted_by, submitted_at) values ($1, $2, $3::jsonb, $4::jsonb, $5::uuid, $6, $7::jsonb, $8, $9, $10::bigint, case when $10::bigint is not null then now() end) returning id",
    [fields.form_key ? `${op}:${reader(fd).key()}` : `${op}:${randomUUID()}`, op, JSON.stringify(args), JSON.stringify(fields), file, def.title, JSON.stringify(facts), direct ? "submitted" : "prepared", user.id, direct ? user.id : null], run);
  await audit(run, user, direct ? "Opération soumise" : "Opération préparée", "approval", a!.id, null, { operation: def.title, ...Object.fromEntries(facts) });
  await tell(run, a!.id, def.title, direct ? "submitted" : "prepared", user);
  return `Demande enregistrée. Rien n'est encore écrit : elle doit être ${direct ? "confirmée par le Vice-président, puis validée par le Fondateur" : "soumise par la personne responsable de la comptabilité, confirmée par le Vice-président, puis validée par le Fondateur"}.`;
}
const form = (fields: Record<string, string>) => { const fd = new FormData(); for (const [k, v] of Object.entries(fields)) fd.set(k, v); return fd; };
const tell = (run: Q, id: number, title: string, status: "prepared" | "submitted" | "confirmed", from: User) =>
  notifyStaff(run, STEPS[status]!.permission, { title: `${STEPS[status]!.verb} une opération`, body: `N° ${id}, ${title}, par ${from.name}.`, link: LINK });

/** Combien de demandes attendent la signature de cette personne. */
export async function waitingFor(user: User): Promise<number> {
  const mine = (Object.keys(STEPS) as ApprovalStatus[]).filter((s) => can(user, STEPS[s]!.permission));
  return mine.length ? (await one<{ n: number }>("select count(*)::int n from approvals where status = any($1::text[]) and submitted_by is distinct from $2 and confirmed_by is distinct from $2", [`{${mine.join()}}`, user.id]))!.n : 0;
}

async function lock(run: Q, id: number): Promise<Approval> {
  const a = await one<Approval>("select * from approvals where id = $1 for update", [id], run);
  if (!a) throw new UserError("Demande introuvable.");
  if (!STEPS[a.status]) throw new UserError("Cette demande a déjà changé d'état. Rechargez la page.");
  return a;
}
function mustSign(a: Approval, user: User): Step {
  const step = STEPS[a.status]!;
  if (!can(user, step.permission)) throw new UserError(`Cette étape revient ${step.who}.`);
  if (user.id === a.submitted_by || user.id === a.confirmed_by) throw new UserError("Vous avez déjà signé cette demande. Une autre personne doit signer cette étape.");
  return step;
}
/** « seen » : l'étape affichée à l'écran. Un double clic ne signe pas deux étapes. */
export async function sign(run: Q, user: User, id: number, seen: string): Promise<string> {
  const a = await lock(run, id);
  if (a.status !== seen) throw new UserError("Cette demande a déjà changé d'état. Rechargez la page.");
  const step = mustSign(a, user), log = (after: object) => audit(run, user, step.done, "approval", id, { status: a.status }, { status: step.next, operation: a.title, ...after });
  if (step.next !== "done") {
    await run(step.next === "submitted" ? "update approvals set status = 'submitted', submitted_by = $2, submitted_at = now() where id = $1" : "update approvals set status = 'confirmed', confirmed_by = $2, confirmed_at = now() where id = $1", [id, user.id]);
    await log({});
    await tell(run, id, a.title, step.next, user);
    return `${step.done}. ${step.next === "submitted" ? "Le Vice-président doit maintenant la confirmer." : "Le Fondateur doit maintenant la valider."}`;
  }
  const author = await one<User>("select * from users where id = $1", [a.created_by], run);
  await linkApproval(run, id);
  const result = await OPERATIONS[a.op].run(run, author!, a.args, reader(form(a.fields)), a.file_id, user);
  await run("update approvals set status = 'done', validated_by = $2, validated_at = now(), result = $3 where id = $1", [id, user.id, result]);
  await log({ result });
  if (author!.id !== user.id) await notifyMember(run, author!, { title: "Opération validée", body: `N° ${id}, ${a.title}. ${result}`, link: linkFor(a) });
  return `Opération validée. ${result}`;
}
/** Refus par la personne qui doit signer, ou retrait par l'auteur et la personne responsable de la comptabilité. */
export async function close(run: Q, user: User, id: number, refuse: boolean, reason: string): Promise<string> {
  const a = await lock(run, id);
  if (refuse) mustSign(a, user);
  else if (a.created_by !== user.id && !can(user, "approvals.submit")) throw new UserError("Seuls l'auteur et la personne responsable de la comptabilité peuvent retirer cette demande.");
  await run("update approvals set status = $2, closed_by = $3, closed_at = now(), reason = $4 where id = $1", [id, refuse ? "refused" : "cancelled", user.id, reason]);
  if (a.op === "expense") await run("update expenses set status = $2, status_note = $3 where id = $1 and status = 'submitted'", [a.args[0], refuse ? "rejected" : "draft", reason]);
  await audit(run, user, refuse ? "Opération refusée" : "Demande retirée", "approval", id, { status: a.status }, { status: refuse ? "refused" : "cancelled", operation: a.title, reason });
  const author = await one<User>("select * from users where id = $1", [a.created_by], run);
  if (author!.id !== user.id) await notifyMember(run, author!, { title: refuse ? "Opération refusée" : "Demande retirée", body: `N° ${id}, ${a.title}. Motif : ${reason}`, link: linkFor(a) });
  return refuse ? "Opération refusée. Rien n'a été enregistré dans les comptes." : "Demande retirée.";
}

const LABELS: Record<string, string> = {
  date: "Date", description: "Description", amount: "Montant", received: "Montant reçu après change", actual: "Solde réel", currency: "Devise", reason: "Motif", explanation: "Explication", tx_ref: "Référence", notes: "Notes", name: "Nom", code: "Code",
  channel: "Moyen de paiement", account_id: "Compte", money_account_id: "Compte d'argent", from_id: "Départ", to_id: "Arrivée", debit_id: "Compte débité", credit_id: "Compte crédité", project_id: "Fonds", donor_id: "Donateur", adjust: "Ajuster les comptes", agree: "Accord des donateurs ou de la direction",
  type: "Type", active: "Actif", recipient: "Bénéficiaire", identifier: "Numéro", instructions: "Instructions", country: "Pays", restricted: "Argent réservé", public: "Visible du public", status: "État", budget: "Budget", budget_currency: "Devise du budget", position: "Position",
};
/** Ce que les signataires lisent : des noms et des montants, pas des numéros internes. */
const TYPES: Record<string, string> = { money: "Compte d'argent", asset: "Actif", liability: "Dette ou emprunt", equity: "Fonds propres", income: "Recette", expense: "Dépense" };
async function describe(run: Q, op: OpId, f: Record<string, string>): Promise<[string, string][]> {
  const label = async (table: "accounts" | "projects" | "donors", id: string) => (/^\d{1,15}$/.test(id) ? await one<{ name: string; currency: string | null }>(`select name, ${table === "accounts" ? "currency" : "null as currency"} from ${table} where id = $1`, [Number(id)], run) : undefined);
  const out: [string, string][] = [], funds = op === "fund_transfer", source = funds ? undefined : await label("accounts", f.from_id ?? f.account_id ?? ""), target = funds ? undefined : await label("accounts", f.to_id ?? "");
  const money = (k: string, v: string) => { const c = (k === "budget" ? f.budget_currency : k === "received" ? target?.currency : f.currency || source?.currency) || "XOF", n = parseMoney(v, c); return n === null ? v : formatMoney(n, c); };
  for (const [k, text] of Object.entries(LABELS)) {
    const v = f[k]?.trim();
    if (!v) continue;
    if (k === "received" && op === "donation") { out.push(["Argent constaté sur le compte", "Oui"]); continue; }
    const table = k === "project_id" || (funds && /^(from|to)_id$/.test(k)) ? "projects" : k === "donor_id" ? "donors" : k.endsWith("_id") ? "accounts" : null;
    out.push([text, table ? (await label(table, v))?.name ?? "Introuvable" : ["amount", "received", "actual", "budget"].includes(k) ? money(k, v) : v === "on" ? "Oui" : k === "type" ? TYPES[v] ?? v : /^\d{4}-\d\d-\d\d$/.test(v) ? formatDate(v) : v]);
  }
  return out;
}
