// Règles tenues par la base et montants en lettres : npm test
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { before, test } from "node:test";
import { PGlite } from "@electric-sql/pglite";
import { amountInWords, numberToWords } from "../src/lib/words.ts";

const dir = new URL("../src/db/migrations/", import.meta.url);
let db, n = 0;
const id = async (sql) => Number((await db.query(sql)).rows[0].id);
before(async () => {
  db = await PGlite.create();
  for (const f of readdirSync(dir).sort()) await db.exec(readFileSync(new URL(f, dir), "utf8"));
  await db.exec("insert into users (email, name, password_hash, role) values ('a@b.c', 'Test', 'x', 'super_admin'), ('f@b.c', 'F', 'x', 'finance'), ('p@b.c', 'P', 'x', 'president')");
  await db.exec("insert into user_functions (user_id, function, granted_by) values (1, 'founder', 1), (2, 'accounting', 1), (3, 'vice_president', 1)");
});
// Une demande signée par les trois personnes : 2 soumet, 3 confirme, 1 valide.
const request = async (t, op, args = []) => (await t.query("insert into approvals (request_key, op, args, title, status, created_by, submitted_by, submitted_at) values ($1, $2, $3::jsonb, 'x', 'submitted', 2, 2, now()) returning id", [`a${++n}`, op, JSON.stringify(args)])).rows[0].id;
const confirm = (t, a, who = 3) => t.query("update approvals set status = 'confirmed', confirmed_by = $2, confirmed_at = now() where id = $1", [a, who]);
const validate = (t, a, who = 1) => t.query("update approvals set status = 'done', validated_by = $2, validated_at = now() where id = $1", [a, who]);
const signed = async (t, op, args) => { const a = await request(t, op, args); await confirm(t, a); await validate(t, a); return a; };
const entry = (lines, { date = "2026-03-10", key = `k${++n}`, currency = "XOF", approval } = {}) =>
  db.transaction(async (t) => {
    const a = approval === undefined ? await signed(t, "manual") : approval;
    const e = (await t.query("insert into journal_entries (number, entry_date, description, kind, currency, source_key, created_by, approval_id) values ($1, $2::date, 'x', 'manual', $3, $4, 1, $5) returning id", [`N${++n}`, date, currency, key, a])).rows[0].id;
    for (const [code, debit, credit, project] of lines) await t.query("insert into journal_lines (entry_id, account_id, project_id, debit, credit) select $1, id, $2, $3, $4 from accounts where code = $5", [e, project ?? null, debit, credit, code]);
    return e;
  });

test("une écriture équilibrée passe, une autre non", async () => {
  await entry([["571", 1000, 0], ["701", 0, 1000, 1]]);
  await assert.rejects(entry([["571", 1000, 0], ["701", 0, 900, 1]]), /non équilibrée/);
  await assert.rejects(entry([["571", 1000, 0]]), /non équilibrée/);
  await assert.rejects(entry([]), /non équilibrée/);
});
test("journal, audit et fichiers sont définitifs", async () => {
  await assert.rejects(db.query("update journal_lines set debit = 5 where debit > 0"), /définitif/);
  await assert.rejects(db.query("delete from journal_entries"), /définitif/);
  await db.query("insert into audit_logs (actor, action, record_type, record_id) values ('x','x','x','1')");
  await assert.rejects(db.query("delete from audit_logs"), /définitif/);
  await assert.rejects(db.query("update audit_logs set actor = 'y'"), /définitif/);
});
test("la même opération ne s'écrit pas deux fois", async () => {
  await entry([["571", 1, 0], ["701", 0, 1, 1]], { key: "donation:1" });
  await assert.rejects(entry([["571", 1, 0], ["701", 0, 1, 1]], { key: "donation:1" }), /source_key/);
});
test("devise du compte, fonds obligatoire, mois clos", async () => {
  await assert.rejects(entry([["571", 1, 0], ["701", 0, 1, 1]], { currency: "EUR" }), /Devise différente/);
  await assert.rejects(entry([["571", 1, 0], ["701", 0, 1]]), /sans fonds/);
  await assert.rejects(db.query("insert into closed_periods (month, closed_by) values ('2026-02-01', 1)"), /trois signatures/);
  await db.transaction(async (t) => { await signed(t, "period", ["2026-02-01", true]); await t.query("insert into closed_periods (month, closed_by) values ('2026-02-01', 1)"); });
  await assert.rejects(db.query("delete from closed_periods"), /trois signatures/);
  await assert.rejects(entry([["571", 1, 0], ["701", 0, 1, 1]], { date: "2026-02-10" }), /PERIODE_CLOSE/);
});
test("un compte utilisé ne change pas de nature et ne se supprime pas", async () => {
  await assert.rejects(db.query("update accounts set type = 'expense' where code = '701'"), /déjà utilisé/);
  await assert.rejects(db.query("delete from accounts where code = '701'"), /définitif/);
  await db.query("update accounts set active = false where code = '758'");
});
test("un don vérifié exige une écriture, une décharge ne change plus", async () => {
  await db.query("insert into donors (email, name, type) values ('d@e.f', 'D', 'individual')");
  const d = await id("insert into donations (ref, request_key, donor_id, name, email, donor_type, amount, currency, project_id) values ('R1','R1',1,'D','d@e.f','individual',5000,'XOF',1) returning id");
  await assert.rejects(db.query(`update donations set status = 'verified' where id = ${d}`), /check constraint/);
  const receipt = `insert into receipts (number, donation_id, data, issued_by) values ('CF-1', ${d}, '{}', 1)`;
  await assert.rejects(db.query(receipt), /trois signatures/);
  await db.transaction(async (t) => { await signed(t, "donation", [d]); await t.query(receipt); });
  await assert.rejects(db.query("update receipts set number = 'CF-2'"), /définitive/);
  await assert.rejects(db.query("delete from receipts"), /définitif/);
  await assert.rejects(db.query(`insert into receipts (number, donation_id, data, issued_by) values ('CF-3', ${d}, '{}', 1)`), /donation_id/);
  await db.query("update receipts set revoked_at = now()");
  await assert.rejects(db.query("update receipts set revoked_at = null"), /définitive/);
});
test("un don vérifié et une dépense payée ne changent plus, une table protégée ne se vide pas", async () => {
  const gift = async (status) => id(`insert into donations (ref, request_key, donor_id, name, email, donor_type, amount, currency, project_id) values ('R${++n}', 'q${++n}', (select id from donors limit 1), 'x', '', 'individual', 100, 'XOF', 1) returning id`).then(async (d) => {
    if (status) await db.transaction(async (t) => { const a = await signed(t, "donation", [d]); await giftEntry(t, d, a); });
    return d;
  });
  const giftEntry = async (t, d, a) => {
    const e = (await t.query("insert into journal_entries (number, entry_date, description, kind, currency, source_key, created_by, approval_id) values ($1, '2026-03-10', 'x', 'donation', 'XOF', $2, 1, $3) returning id", [`N${++n}`, `donation:${d}`, a])).rows[0].id;
    for (const [code, debit, credit, project] of [["571", 100, 0], ["701", 0, 100, 1]]) await t.query("insert into journal_lines (entry_id, account_id, project_id, debit, credit) select $1, id, $2, $3, $4 from accounts where code = $5", [e, project ?? null, debit, credit, code]);
    await t.query("update donations set status = 'verified', received_amount = 100, received_currency = 'XOF', received_on = '2026-03-10', account_id = (select id from accounts where code = '571'), verified_by = 1, verified_at = now(), entry_id = $2 where id = $1", [d, e]);
  };
  await db.exec("insert into donors (email, name, type) values ('garde@b.c', 'x', 'individual')");
  const free = await gift(false), other = await gift(false);
  // Sans demande, avec la demande d'un autre don, avec une demande non terminée, ou d'un autre type : refusé.
  await assert.rejects(db.transaction((t) => giftEntry(t, free, null)), /trois signatures/);
  await assert.rejects(db.transaction(async (t) => giftEntry(t, free, await signed(t, "donation", [other]))), /trois signatures/);
  await assert.rejects(db.transaction(async (t) => { const a = await request(t, "donation", [free]); await confirm(t, a); await giftEntry(t, free, a); }), /trois signatures/);
  await assert.rejects(db.transaction(async (t) => giftEntry(t, free, await signed(t, "manual", [free]))), /trois signatures/);
  const d = await gift(true);
  await assert.rejects(db.query("update donations set received_amount = 5 where id = $1", [d]), /définitif/);
  await assert.rejects(db.query("update donations set status = 'pending' where id = $1", [d]), /définitif/);
  await assert.rejects(db.query("update donations set status = 'cancelled' where id = $1", [d]), /trois signatures/);
  await db.transaction(async (t) => { await signed(t, "donation_cancel", [d]); await t.query("update donations set status = 'cancelled' where id = $1", [d]); });
  await db.query("update donations set status = 'cancelled' where id = $1", [other]);
  await assert.rejects(db.query("update donations set status = 'verified' where id = $1", [d]), /définitif/);
  for (const t of ["audit_logs", "journal_entries", "files", "donations"]) await assert.rejects(db.exec(`truncate ${t} cascade`), /définitif/);
});
test("montants en lettres", () => {
  const cases = { 0: "zéro", 21: "vingt et un", 71: "soixante et onze", 80: "quatre-vingts", 81: "quatre-vingt-un", 91: "quatre-vingt-onze", 99: "quatre-vingt-dix-neuf", 100: "cent", 200: "deux cents", 201: "deux cent un", 1000: "mille", 1100: "mille cent", 80000: "quatre-vingt mille", 200000: "deux cent mille", 1234567: "un million deux cent trente-quatre mille cinq cent soixante-sept", 2000000: "deux millions" };
  for (const [k, v] of Object.entries(cases)) assert.equal(numberToWords(Number(k)), v);
  assert.equal(amountInWords(25000, "XOF", 0), "vingt-cinq mille francs CFA");
  assert.equal(amountInWords(2550, "EUR", 2), "vingt-cinq euros et cinquante centimes");
  assert.equal(amountInWords(1000000, "XOF", 0), "un million de francs CFA");
  assert.equal(amountInWords(100000000, "EUR", 2), "un million d'euros");
  assert.equal(amountInWords(100, "GHS", 2), "");
});
test("un seul engagement en cours par personne et par mission", async () => {
  const u = await id("insert into users (email, name, password_hash, role) values ('b@b.c', 'B', 'x', 'volunteer') returning id");
  const m = await id("insert into missions (title, description, places, due_on, created_by) values ('M', 'x', 2, '2030-01-01', 1) returning id");
  const take = () => id(`insert into commitments (mission_id, user_id, promised_on) values (${m}, ${u}, '2029-12-01') returning id`);
  const c = await take();
  await assert.rejects(take(), /unique|duplicate/);
  await db.query(`update commitments set status = 'withdrawn' where id = ${c}`);
  await take();
});
test("un rapport publié ne change plus, il se retire seulement", async () => {
  const r = await id("insert into published_reports (kind, title, date_from, date_to, message, data, created_by) values ('finance', 'R', '2026-01-01', '2026-03-31', '', '[]', 1) returning id");
  const publish = `update published_reports set status = 'published', published_at = now(), published_by = 1 where id = ${r}`;
  await assert.rejects(db.query(publish), /trois signatures/);
  await db.transaction(async (t) => { await signed(t, "report", [r]); await t.query(publish); });
  await assert.rejects(db.query(`update published_reports set data = '[1]' where id = ${r}`));
  await assert.rejects(db.query(`delete from published_reports where id = ${r}`));
  await db.query(`update published_reports set status = 'withdrawn' where id = ${r}`);
});
test("comptabilité : trois signatures, dans l'ordre, par trois personnes", async () => {
  const lines = [["571", 10, 0], ["701", 0, 10, 1]];
  await assert.rejects(entry(lines, { approval: null }), /trois signatures/);
  const a = await request(db, "manual");
  await assert.rejects(entry(lines, { approval: a }), /trois signatures/);
  await assert.rejects(validate(db, a), /ordre incorrect/);
  await assert.rejects(confirm(db, a, 1), /fonction incorrecte/);
  await assert.rejects(confirm(db, a, 2), /fonction incorrecte/);
  await confirm(db, a);
  await assert.rejects(entry(lines, { approval: a }), /trois signatures/);
  await assert.rejects(validate(db, a, 3), /fonction incorrecte/);
  await assert.rejects(db.query("update approvals set fields = '{\"amount\":\"9\"}' where id = $1", [a]), /définitif/);
  await assert.rejects(db.query("update approvals set submitted_by = 1 where id = $1", [a]), /refusée/);
  await validate(db, a);
  await assert.rejects(entry(lines, { approval: a }), /trois signatures/, "une demande déjà utilisée ne sert pas une deuxième fois");
  await assert.rejects(db.query("update approvals set status = 'prepared' where id = $1", [a]), /définitif/);
  await assert.rejects(db.query("delete from approvals"), /définitif/);
  await assert.rejects(db.query("insert into approvals (request_key, op, title, status, created_by, submitted_by, confirmed_by, validated_by) values ('z', 'manual', 'x', 'done', 1, 2, 3, 1)"), /ordre incorrect/);
});
test("comptabilité : la fonction donne le droit de signer, pas le rôle", async () => {
  await db.exec("insert into users (email, name, password_hash, role) values ('s@b.c', 'S', 'x', 'super_admin')");
  const other = await id("select id from users where email = 's@b.c'"), a = await request(db, "manual");
  await assert.rejects(confirm(db, a, other), /fonction incorrecte/);
  await assert.rejects(confirm(db, a, 1), /fonction incorrecte/); // le Fondateur ne signe pas à la place du Vice-président
  await confirm(db, a);
  await assert.rejects(validate(db, a, other), /fonction incorrecte/);
  await validate(db, a);
});
test("changer de fonction ne permet pas de signer deux fois", async () => {
  const a = await request(db, "manual");
  const swap = (from, to) => db.exec(`update user_functions set revoked_at = now() where revoked_at is null and function in ('accounting','vice_president'); insert into user_functions (user_id, function, granted_by) values (${from}, 'accounting', 1), (${to}, 'vice_president', 1)`);
  await swap(3, 2);
  await assert.rejects(confirm(db, a, 2), /trois personnes différentes/);
  await swap(2, 3);
});
test("un moyen de paiement ne s'affiche pas sans les trois signatures", async () => {
  const show = "update payment_methods set active = true, recipient = 'x', approved_by = 1, approved_at = now() where id = 1";
  await assert.rejects(db.query(show), /trois signatures/);
  await db.transaction(async (t) => { await signed(t, "method", [1]); await t.query(show); });
  await db.query("update payment_methods set active = false where id = 1");
});

test("exercices : mois entiers, sans chevauchement, clôture avec trois signatures", async () => {
  const year = (name, a, b) => id(`insert into fiscal_years (name, starts_on, ends_on, created_by) values ('${name}', '${a}', '${b}', 1) returning id`);
  await assert.rejects(year("x", "2024-01-02", "2024-12-31"), /check/);
  await assert.rejects(year("x", "2024-01-01", "2024-12-30"), /check/);
  await assert.rejects(year("x", "2022-01-01", "2024-12-31"), /check/);
  const y = await year("2024", "2024-01-01", "2024-12-31");
  await assert.rejects(year("x", "2024-12-01", "2025-11-30"), /exclu|conflict/i);
  const close = (t) => t.query("update fiscal_years set status = 'closed', closed_by = 1, closed_at = now() where id = $1", [y]);
  await assert.rejects(db.transaction(close), /trois signatures/);
  await assert.rejects(db.transaction(async (t) => { await signed(t, "year_close", [y + 1, true]); await close(t); }), /trois signatures/);
  await db.transaction(async (t) => { await signed(t, "year_close", [y, true]); await close(t); await t.query("insert into closed_periods (month, closed_by) values ('2024-05-01', 1)"); });
  await assert.rejects(db.query("update fiscal_years set ends_on = '2024-11-30' where id = $1", [y]), /clôturé/);
  await assert.rejects(db.query("delete from fiscal_years where id = $1", [y]), /clôturé/);
  await assert.rejects(entry([["571", 1, 0], ["701", 0, 1, 1]], { date: "2024-05-10" }), /PERIODE_CLOSE/);
  await assert.rejects(db.transaction(async (t) => { await signed(t, "period", ["2024-05-01", false]); await t.query("delete from closed_periods where month = '2024-05-01'"); }), /trois signatures/);
});
test("contenus : rien en ligne sans version publiée, photos supprimables, pièces non", async () => {
  const add = (extra) => db.query(`insert into contents (kind, slug, draft, author_id ${extra ? ", " + extra.k : ""}) values ('post', 's${++n}', '{}', 1 ${extra ? ", " + extra.v : ""})`);
  await add();
  await assert.rejects(add({ k: "online", v: "true" }), /check/);
  await assert.rejects(add({ k: "state", v: "'submitted'" }), /check/);
  const file = async (kind) => (await db.query("insert into files (kind, name, mime, size, sha256, data) values ($1, 'x', 'x', 1, 'x', 'x') returning id", [kind])).rows[0].id;
  const photo = await file("media"), proof = await file("proof");
  await assert.rejects(db.query("update files set name = 'y' where id = $1", [photo]), /définitif/);
  await db.query("delete from files where id = $1", [photo]);
  await assert.rejects(db.query("delete from files where id = $1", [proof]), /définitif/);
});
