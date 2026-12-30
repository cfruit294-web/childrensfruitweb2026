import "server-only";
import { createHash, randomUUID } from "node:crypto";
import { lockBooks, today, type Account, type Project } from "@/lib/accounting";
import { audit } from "@/lib/audit";
import { one, q, type Q } from "@/lib/db";
import { ENTRY_KINDS } from "@/lib/donation-labels";
import { UserError } from "@/lib/errors";
import { toBook, type Sheet, type XCell } from "@/lib/export";
import { getYear, type Year } from "@/lib/fiscal";
import { decimalsOf, formatMoney, parseMoney } from "@/lib/money";
import type { User } from "@/lib/permissions";
import { formatDate } from "@/lib/site";
import { cellDate, readXlsx, type CellValue, type Row } from "@/lib/xlsx-read";

// Le fichier de travail Excel d'un exercice : on le télécharge, on le complète, on le renvoie.
// Rien n'est jamais effacé : une ligne ajoutée devient une écriture, une ligne changée devient une contre-écriture et une écriture corrigée.
const HEAD = ["Numéro", "Repère", "Date", "Description", "Devise", "Compte", "Nom du compte", "Fonds", "Débit", "Crédit", "Type"] as const;
const ID = "Identifiant du fichier", MAX_LINES = 3000;
type Kind = keyof typeof ENTRY_KINDS;
type Line = { account: number; project: number | null; debit: number; credit: number };
type Known = { id: number; number: string; entry_date: string; description: string; currency: string; kind: Kind; source_key: string; reversed: boolean; lines: Line[] };
export type PlanEntry = { key: string; kind: Kind; date: string; description: string; currency: string; reverses?: { id: number; number: string }; replaces?: string; lines: (Line & { name: string; fund: string })[] };
export type Plan = { entries: PlanEntry[]; added: number; corrected: number; same: number };

const LINES = "(select json_agg(json_build_object('account', l.account_id, 'project', l.project_id, 'debit', l.debit, 'credit', l.credit) order by l.id) from journal_lines l where l.entry_id = e.id) as lines";
const KNOWN = `select e.id, e.number, e.entry_date, e.description, e.currency, e.kind, e.source_key, exists (select 1 from journal_entries r where r.reversal_of = e.id) reversed, ${LINES} from journal_entries e`;

export async function exportWorkbook(y: Year): Promise<Uint8Array> {
  const [entries, accounts, projects, opening] = await Promise.all([
    q<Known>(`${KNOWN} where e.entry_date between $1::date and $2::date order by e.entry_date, e.id`, [y.starts_on, y.ends_on]),
    q<Account>("select * from accounts order by code"), q<Project>("select * from projects order by position, id"),
    q<{ account_id: number; currency: string; amount: number }>("select l.account_id, e.currency, sum(l.debit - l.credit)::bigint amount from journal_lines l join journal_entries e on e.id = l.entry_id where e.entry_date < $1::date group by 1, 2", [y.starts_on]),
  ]);
  const t = (value: string, more: object = {}): XCell => ({ value, type: String, ...more }), head = (list: readonly string[]) => list.map((h) => t(h, { fontWeight: "bold", backgroundColor: "#DFF3E8" }));
  const num = (minor: number, currency: string): XCell => { const d = decimalsOf(currency); return { value: minor / 10 ** d, type: Number, format: d ? "#,##0.00" : "#,##0" }; };
  const code = new Map(accounts.map((a) => [a.id, a])), fund = new Map(projects.map((p) => [p.id, p.name]));
  const rows = entries.flatMap((e) => e.lines.map((l): XCell[] => [t(e.number), null, { value: new Date(`${e.entry_date}T00:00:00Z`), type: Date, format: "dd/mm/yyyy" }, t(e.description), t(e.currency), t(code.get(l.account)!.code), t(code.get(l.account)!.name), l.project ? t(fund.get(l.project)!) : null, l.debit ? num(l.debit, e.currency) : null, l.credit ? num(l.credit, e.currency) : null, t(`${ENTRY_KINDS[e.kind]}${e.reversed ? ", annulée" : ""}`)]));
  const currencies = [...new Set(["XOF", ...entries.map((e) => e.currency), ...opening.map((o) => o.currency)])];
  const check = accounts.flatMap((a) => (a.is_money ? [a.currency!] : currencies).map((currency) => ({ a, currency }))).map(({ a, currency }, i): XCell[] => {
    const n = i + 2, mine = entries.filter((e) => e.currency === currency).flatMap((e) => e.lines.filter((l) => l.account === a.id)), of = (k: "debit" | "credit") => mine.reduce((s, l) => s + l[k], 0);
    const start = a.type === "income" || a.type === "expense" ? 0 : opening.find((o) => o.account_id === a.id && o.currency === currency)?.amount ?? 0;
    const live = (column: string) => `SUMIFS('Écritures'!${column}:${column},'Écritures'!F:F,A${n},'Écritures'!E:E,C${n})`;
    return [t(a.code), t(a.name), t(currency), num(start, currency), { ...num(of("debit"), currency), formula: live("I") }, { ...num(of("credit"), currency), formula: live("J") }, { ...num(start + of("debit") - of("credit"), currency), formula: `D${n}+E${n}-F${n}` }];
  });
  const guide: [string, string][] = [
    [`Fichier de travail : ${y.name}`, `Du ${formatDate(y.starts_on)} au ${formatDate(y.ends_on)}`], [ID, `CF-${y.id}-${randomUUID()}`], ["", ""],
    ["Ajouter une écriture", "Feuille « Écritures », en bas. Laissez « Numéro » vide. Écrivez le même repère (par exemple A1) sur toutes les lignes de l'écriture. Il faut au moins deux lignes, et le total des débits doit être égal au total des crédits."],
    ["Corriger une écriture", "Changez directement la ligne, sans toucher au numéro. Le site annule l'ancienne écriture et en crée une nouvelle : les deux restent visibles."],
    ["Ne se corrige pas ici", "Un don vérifié se corrige depuis sa fiche, une dépense payée aussi."],
    ["Supprimer une ligne", "Effacer une écriture dans Excel ne supprime rien sur le site."],
    ["Comptes et fonds", "Utilisez les codes de la feuille « Comptes » et les noms de la feuille « Fonds ». Un compte d'argent n'a pas de fonds. Tous les autres comptes en ont un."],
    ["Contrôle", "La feuille « Contrôle » se recalcule quand vous changez les écritures."],
    ["Renvoyer le fichier", "Enregistrez au format .xlsx, puis importez-le dans Gestion, Exercices et bilan. Les comptes changent seulement après les trois signatures. Un même fichier importé deux fois n'est compté qu'une fois."],
  ];
  const sheets: Sheet[] = [
    { sheet: "Lisez-moi", data: guide.map(([a, b]) => (a ? [t(a, { fontWeight: "bold", wrap: true }), t(b, { wrap: true })] : [])), columns: [{ width: 32 }, { width: 100 }] },
    { sheet: "Écritures", data: [head(HEAD), ...rows], columns: [16, 10, 12, 46, 9, 10, 30, 28, 15, 15, 20].map((width) => ({ width })), stickyRowsCount: 1 },
    { sheet: "Comptes", data: [head(["Code", "Nom", "Type", "Devise"]), ...accounts.filter((a) => a.active).map((a) => [t(a.code), t(a.name), t(a.is_money ? "Compte d'argent" : { asset: "Autre actif", liability: "Dette ou emprunt", equity: "Fonds propres", income: "Recette", expense: "Dépense" }[a.type]), t(a.currency ?? "Toutes")])], columns: [12, 40, 22, 12].map((width) => ({ width })), stickyRowsCount: 1 },
    { sheet: "Fonds", data: [head(["Nom", "Argent réservé"]), ...projects.filter((p) => p.status !== "closed").map((p) => [t(p.name), t(p.restricted ? "Oui" : "Non")])], columns: [{ width: 44 }, { width: 18 }], stickyRowsCount: 1 },
    { sheet: "Contrôle", data: [head(["Compte", "Nom", "Devise", "Ouverture", "Débit", "Crédit", "Solde (débit − crédit)"]), ...check], columns: [12, 40, 10, 18, 18, 18, 24].map((width) => ({ width })), stickyRowsCount: 1 },
  ];
  return toBook(sheets);
}

const simple = (s: unknown) => String(s ?? "").normalize("NFD").replace(/\p{Diacritic}/gu, "").replace(/\s+/g, " ").trim().toLowerCase();
const words = (v: CellValue | undefined) => String(v ?? "").replace(/\u0000/g, "").trim();
const sorted = (lines: Line[]) => lines.map((l) => [l.account, l.project, l.debit, l.credit].join("|")).sort().join(";");
type Draft = { row: number; date: string; description: string; currency: string; lines: PlanEntry["lines"] };
const equal = (k: Known, d: Draft) => k.entry_date === d.date && k.description.trim() === d.description && k.currency === d.currency && sorted(k.lines) === sorted(d.lines);

/** Compare le fichier aux comptes. Toutes les erreurs sont dites en une fois, avec leur ligne Excel. */
export async function planImport(run: Q, y: Year, data: Uint8Array): Promise<Plan> {
  if (y.status === "closed") throw new UserError("Cet exercice est clôturé. Il faut d'abord le rouvrir.");
  let rows: Row[] | null, guide: Row[] | null, date1904: boolean;
  try { const book = readXlsx(data); rows = book.sheet("Écritures"); guide = book.sheet("Lisez-moi"); date1904 = book.date1904; } catch { throw new UserError("Ce fichier ne se lit pas. Enregistrez-le au format Excel .xlsx, sans mot de passe, puis réessayez."); }
  const file = /^CF-(\d{1,15})-([0-9a-f-]{36})$/.exec(words(guide?.find((r) => words(r.cells[0]) === ID)?.cells[1]));
  if (!rows?.length || !file) throw new UserError("Utilisez le fichier de travail téléchargé depuis cette page. Gardez ses feuilles « Lisez-moi » et « Écritures ».");
  if (Number(file[1]) !== y.id) throw new UserError(`Ce fichier vient d'un autre exercice que « ${y.name} ».`);
  const at = new Map(rows[0].cells.map((c, i) => [simple(c), i])), col = (h: (typeof HEAD)[number]) => at.get(simple(h)) ?? -1;
  const lost = HEAD.filter((h) => !["Nom du compte", "Type"].includes(h) && col(h) < 0);
  if (lost.length) throw new UserError(`La feuille « Écritures » n'a plus sa colonne : ${lost.join(", ")}.`);

  const [accounts, projects, currencies, closed] = [await run<Account>("select * from accounts"), await run<Project>("select * from projects"), await run<{ code: string }>("select code from currencies where active"), await run<{ month: string }>("select month from closed_periods")];
  const byCode = new Map(accounts.map((a) => [a.code.toLowerCase(), a])), byName = new Map(projects.map((p) => [simple(p.name), p])), errors: string[] = [];
  const fail = (row: number, text: string) => { errors.push(`Ligne ${row} : ${text}`); };
  const groups = new Map<string, Draft & { number: string }>();
  for (const { n, cells } of rows.slice(1)) {
    const get = (h: (typeof HEAD)[number]) => cells[col(h)], number = words(get("Numéro")), mark = words(get("Repère")), description = words(get("Description")), currency = words(get("Devise")).toUpperCase() || "XOF", accountCode = words(get("Compte"));
    if (![number, mark, description, accountCode, words(get("Débit")), words(get("Crédit"))].some(Boolean)) continue;
    const date = cellDate(get("Date") ?? null, date1904), account = byCode.get(accountCode.toLowerCase()), fundName = words(get("Fonds")), project = byName.get(simple(fundName));
    const amount = (h: "Débit" | "Crédit") => {
      const v = get(h) ?? null;
      if (words(v) === "") return 0;
      const minor = typeof v === "number" ? v * 10 ** decimalsOf(currency) : parseMoney(words(v), currency);
      if (minor === null || !Number.isFinite(minor) || minor < 0 || minor > 1e14 || Math.abs(minor - Math.round(minor)) > 1e-4) { fail(n, `« ${h} » n'est pas un montant valide en ${currency}. Un montant s'écrit sans signe moins : utilisez l'autre colonne.`); return NaN; }
      return Math.round(minor);
    };
    const debit = amount("Débit"), credit = amount("Crédit");
    if (!date) fail(n, "la date ne se lit pas. Écrivez-la ainsi : 15/03/2027.");
    if (!description || description.length > 200) fail(n, "la description est obligatoire, avec 200 caractères au maximum.");
    if (!currencies.some((c) => c.code === currency)) fail(n, `la devise « ${currency} » n'est pas active sur le site.`);
    if (!account) fail(n, accountCode ? `le compte « ${accountCode} » n'existe pas. Ajoutez-le d'abord au plan comptable.` : "indiquez le code du compte.");
    else if (account.is_money && account.currency !== currency) fail(n, `le compte ${account.code} est en ${account.currency}, pas en ${currency}.`);
    else if (!account.is_money && !project) fail(n, fundName ? `le fonds « ${fundName} » n'existe pas. Voyez la feuille « Fonds ».` : `indiquez le fonds : le compte ${account.code} en a besoin.`);
    if (!Number.isNaN(debit + credit) && (debit > 0) === (credit > 0)) fail(n, "mettez un montant au débit ou au crédit, pas les deux.");
    const key = number ? `n:${number}` : mark ? `m:${simple(mark)}` : `d:${date}|${description}|${currency}`, line = { account: account?.id ?? 0, project: account?.is_money ? null : project?.id ?? null, debit: debit || 0, credit: credit || 0, name: account ? `${account.code} ${account.name}` : "", fund: account?.is_money ? "" : project?.name ?? "" };
    const g = groups.get(key);
    if (!g) groups.set(key, { row: n, number, date: date ?? "", description, currency, lines: [line] });
    else if (g.date !== date || g.description !== description || g.currency !== currency) fail(n, `la date, la description et la devise doivent être les mêmes que sur la ligne ${g.row}, qui a le même ${number ? "numéro" : "repère"}.`);
    else g.lines.push(line);
  }
  const stop = () => { if (errors.length) throw new UserError(`Rien n'a été importé. À corriger dans Excel :\n${errors.slice(0, 15).join("\n")}${errors.length > 15 ? `\nEt ${errors.length - 15} autre(s).` : ""}`); };
  stop();

  const keyOf = (k: string) => `import:${file[2]}:${createHash("sha256").update(k).digest("hex").slice(0, 24)}`;
  const names = [...groups].map(([k, g]) => (g.number ? g.number : keyOf(k)));
  const known = await run<Known>(`${KNOWN} where e.number in (select jsonb_array_elements_text($1::jsonb)) or e.source_key in (select jsonb_array_elements_text($1::jsonb))`, [JSON.stringify(names)]);
  const fixes = await run<Known>(`${KNOWN} where e.source_key like 'import:fix-%'`), byNumber = new Map(known.map((k) => [k.number, k])), byKey = new Map(known.map((k) => [k.source_key, k])), fixOf = new Map(fixes.map((k) => [k.source_key, k]));
  const plan: Plan = { entries: [], added: 0, corrected: 0, same: 0 }, shut = (d: string) => closed.some((c) => c.month.slice(0, 7) === d.slice(0, 7));
  for (const [key, g] of groups) {
    let old = g.number ? byNumber.get(g.number) : byKey.get(keyOf(key));
    if (g.number && !old) { fail(g.row, `le numéro « ${g.number} » n'existe pas. Pour une nouvelle écriture, laissez cette case vide.`); continue; }
    if (old && equal(old, g)) { plan.same++; continue; }
    // Une écriture déjà corrigée par un import précédent : on compare à sa dernière version.
    let moved = false;
    while (old?.reversed && fixOf.has(`import:fix-${old.id}`)) { old = fixOf.get(`import:fix-${old.id}`)!; moved = true; }
    if (old && moved && equal(old, g)) { plan.same++; continue; }
    if (old && moved) { fail(g.row, `${g.number || "cette écriture"} a déjà été corrigée sous le numéro ${old.number}. Téléchargez un fichier à jour.`); continue; }
    if (old?.kind === "donation") { fail(g.row, `${old.number} est un don vérifié. Corrigez-le depuis la fiche du don.`); continue; }
    if (old?.kind === "expense") { fail(g.row, `${old.number} est une dépense payée. Corrigez-la depuis la fiche de la dépense.`); continue; }
    if (old && (old.kind === "reversal" || old.reversed)) { fail(g.row, `${old.number} est annulée ou est une contre-écriture : elle ne se change plus.`); continue; }
    if (old?.kind === "transfer" && /:[12]$/.test(old.source_key)) { fail(g.row, `${old.number} est un change entre deux devises. Annulez-le depuis le journal.`); continue; }
    const debit = g.lines.reduce((s, l) => s + l.debit, 0), credit = g.lines.reduce((s, l) => s + l.credit, 0);
    if (debit !== credit) fail(g.row, `le total des débits (${formatMoney(debit, g.currency)}) doit être égal au total des crédits (${formatMoney(credit, g.currency)}).`);
    if (g.date < y.starts_on || g.date > y.ends_on) fail(g.row, `la date doit être dans l'exercice, du ${formatDate(y.starts_on)} au ${formatDate(y.ends_on)}.`);
    else if (g.date > today()) fail(g.row, "la date est dans le futur.");
    for (const d of new Set([g.date, ...(old ? [old.entry_date] : [])])) if (shut(d)) fail(g.row, `le mois ${d.slice(5, 7)}/${d.slice(0, 4)} est clôturé.`);
    for (const l of g.lines) {
      if (!accounts.find((a) => a.id === l.account)!.active) fail(g.row, `le compte ${l.name} n'est plus actif.`);
      if (projects.find((p) => p.id === l.project)?.status === "closed") fail(g.row, `le fonds « ${l.fund} » est fermé.`);
    }
    const entry = { date: g.date, description: g.description, currency: g.currency, lines: g.lines };
    if (!old) { plan.entries.push({ key: keyOf(key), kind: "manual", ...entry }); plan.added++; continue; }
    const label = (l: Line) => { const a = accounts.find((x) => x.id === l.account)!; return { ...l, name: `${a.code} ${a.name}`, fund: projects.find((p) => p.id === l.project)?.name ?? "" }; };
    plan.entries.push({ key: `reversal:${old.id}`, kind: "reversal", date: old.entry_date, description: `Annulation de ${old.number} : corrigée dans Excel`, currency: old.currency, reverses: { id: old.id, number: old.number }, lines: old.lines.map((l) => label({ ...l, debit: l.credit, credit: l.debit })) },
      { key: `import:fix-${old.id}`, kind: old.kind, ...entry, replaces: old.number });
    plan.corrected++;
  }
  stop();
  if (!plan.entries.length) throw new UserError("Aucun changement à importer : ce fichier correspond déjà aux comptes.");
  if (plan.entries.reduce((n, e) => n + e.lines.length, 0) > MAX_LINES) throw new UserError(`Ce fichier contient trop de changements : ${MAX_LINES} lignes au maximum par import. Faites-le en plusieurs fois.`);
  return plan;
}
export const planHash = (p: Plan) => createHash("sha256").update(JSON.stringify(p.entries)).digest("hex");

/** Recalcule le plan depuis le fichier signé. S'il a changé depuis la demande, rien n'est écrit. */
export async function plannedImport(run: Q, args: (string | number | boolean | null)[]): Promise<Plan & { year: Year }> {
  const file = await one<{ data: Uint8Array }>("select data from files where id = $1::uuid and kind = 'document'", [String(args[0])], run), year = await getYear(Number(args[1]), run);
  if (!file) throw new UserError("Le fichier de cet import est introuvable.");
  const plan = await planImport(run, year, file.data);
  if (planHash(plan) !== args[2]) throw new UserError("Les comptes ont changé depuis cette demande. Refusez-la, puis importez de nouveau le fichier.");
  return { ...plan, year };
}

/** Écrit tout le plan d'un coup : tout passe, ou rien. */
export async function applyImport(run: Q, user: User, args: (string | number | boolean | null)[]): Promise<string> {
  await lockBooks(run);
  const plan = await plannedImport(run, args), next = new Map<string, number>();
  for (const e of plan.entries) next.set(e.date.slice(0, 4), (next.get(e.date.slice(0, 4)) ?? 0) + 1);
  for (const [year, n] of next) next.set(year, (await one<{ value: number }>("insert into counters as c (key, value) values ($1, $2::bigint) on conflict (key) do update set value = c.value + $2::bigint returning value", [`journal-${year}`, n], run))!.value - n);
  const list = plan.entries.map((e) => { const year = e.date.slice(0, 4), n = next.get(year)! + 1; next.set(year, n); return { number: `J-${year}-${String(n).padStart(6, "0")}`, entry_date: e.date, description: e.description, kind: e.kind, currency: e.currency, source_key: e.key, reversal_of: e.reverses?.id ?? null }; });
  const ids = await run<{ id: number; source_key: string }>(`insert into journal_entries (number, entry_date, description, kind, currency, source_key, reversal_of, file_id, created_by, approval_id)
    select x.number, x.entry_date, x.description, x.kind, x.currency, x.source_key, x.reversal_of, $2::uuid, $3, nullif(current_setting('cf.approval', true), '')::bigint from jsonb_to_recordset($1::jsonb) as x(number text, entry_date date, description text, kind text, currency text, source_key text, reversal_of bigint) order by x.number returning id, source_key`, [JSON.stringify(list), String(args[0]), user.id]);
  const idOf = new Map(ids.map((r) => [r.source_key, r.id])), lines = plan.entries.flatMap((e) => e.lines.map((l) => ({ entry: idOf.get(e.key)!, account: l.account, project: l.project, debit: l.debit, credit: l.credit })));
  await run("insert into journal_lines (entry_id, account_id, project_id, debit, credit) select x.entry, x.account, x.project, x.debit, x.credit from jsonb_to_recordset($1::jsonb) as x(entry bigint, account bigint, project bigint, debit bigint, credit bigint) order by x.entry", [JSON.stringify(lines)]);
  await checkBalances(run, plan);
  await audit(run, user, "Fichier Excel importé", "journal", String(args[0]), null, { year: plan.year.name, added: plan.added, corrected: plan.corrected, numbers: `${list[0].number} à ${list.at(-1)!.number}` });
  return `${plan.added} écriture(s) ajoutée(s), ${plan.corrected} corrigée(s). Le bilan et les rapports sont à jour.`;
}
/** L'import ne peut pas vider un compte ou un fonds plus bas que zéro. */
async function checkBalances(run: Q, plan: Plan) {
  const money = new Map<number, number>(), funds = new Map<string, number>();
  for (const e of plan.entries) for (const l of e.lines) {
    if (l.project) funds.set(`${l.project}|${e.currency}`, (funds.get(`${l.project}|${e.currency}`) ?? 0) + l.credit - l.debit);
    else money.set(l.account, (money.get(l.account) ?? 0) + l.debit - l.credit);
  }
  const a = await run<{ id: number; name: string; currency: string; amount: number }>("select a.id, a.name, a.currency, coalesce(sum(l.debit - l.credit), 0)::bigint amount from accounts a join journal_lines l on l.account_id = a.id where a.is_money group by a.id");
  for (const x of a) if (x.amount < 0 && (money.get(x.id) ?? 0) < 0) throw new UserError(`Solde insuffisant sur « ${x.name} » après cet import : il manque ${formatMoney(-x.amount, x.currency)}.`);
  const f = await run<{ id: number; name: string; currency: string; amount: number }>("select p.id, p.name, e.currency, sum(l.credit - l.debit)::bigint amount from journal_lines l join journal_entries e on e.id = l.entry_id join accounts a on a.id = l.account_id join projects p on p.id = l.project_id where not a.is_money group by p.id, e.currency");
  for (const x of f) if (x.amount < 0 && (funds.get(`${x.id}|${x.currency}`) ?? 0) < 0) throw new UserError(`Le fonds « ${x.name} » n'a pas assez d'argent après cet import : il manque ${formatMoney(-x.amount, x.currency)}.`);
}
