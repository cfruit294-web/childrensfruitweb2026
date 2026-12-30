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
  await db.query(`insert into receipts (number, donation_id, data, issued_by) values ('CF-1', ${d}, '{}', 1)`);
  await assert.rejects(db.query("update receipts set number = 'CF-2'"), /définitive/);
  await assert.rejects(db.query("delete from receipts"), /définitif/);
  await assert.rejects(db.query(`insert into receipts (number, donation_id, data, issued_by) values ('CF-3', ${d}, '{}', 1)`), /donation_id/);
  await db.query("update receipts set revoked_at = now()");
  await assert.rejects(db.query("update receipts set revoked_at = null"), /définitive/);
});
test("un don vérifié et une dépense payée ne changent plus, une table protégée ne se vide pas", async () => {
  const gift = async (status) => id(`insert into donations (ref, request_key, donor_id, name, email, donor_type, amount, currency, project_id) values ('R${++n}', 'q${++n}', (select id from donors limit 1), 'x', '', 'individual', 100, 'XOF', 1) returning id`).then(async (d) => {
    const e = await entry([["571", 100, 0], ["701", 0, 100, 1]]);
    if (status) await db.query("update donations set status = 'verified', received_amount = 100, received_currency = 'XOF', received_on = '2026-03-10', account_id = (select id from accounts where code = '571'), verified_by = 1, verified_at = now(), entry_id = $2 where id = $1", [d, e]);
    return d;
  });
  await db.exec("insert into donors (email, name, type) values ('garde@b.c', 'x', 'individual')");
  const d = await gift(true);
  await assert.rejects(db.query("update donations set received_amount = 5 where id = $1", [d]), /définitif/);
  await assert.rejects(db.query("update donations set status = 'pending' where id = $1", [d]), /définitif/);
  await db.query("update donations set status = 'cancelled' where id = $1", [d]);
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
  await assert.rejects(confirm(db, a, 1), /rôle incorrect/);
  await assert.rejects(confirm(db, a, 2), /rôle incorrect/);
  await confirm(db, a);
  await assert.rejects(entry(lines, { approval: a }), /trois signatures/);
  await assert.rejects(validate(db, a, 3), /rôle incorrect/);
  await assert.rejects(db.query("update approvals set fields = '{\"amount\":\"9\"}' where id = $1", [a]), /définitif/);
  await assert.rejects(db.query("update approvals set submitted_by = 1 where id = $1", [a]), /refusée/);
  await validate(db, a);
  await assert.rejects(entry(lines, { approval: a }), /trois signatures/, "une demande déjà utilisée ne sert pas une deuxième fois");
  await assert.rejects(db.query("update approvals set status = 'prepared' where id = $1", [a]), /définitif/);
  await assert.rejects(db.query("delete from approvals"), /définitif/);
  await assert.rejects(db.query("insert into approvals (request_key, op, title, status, created_by, submitted_by, confirmed_by, validated_by) values ('z', 'manual', 'x', 'done', 1, 2, 3, 1)"), /ordre incorrect/);
});
test("changer de rôle ne permet pas de signer deux fois", async () => {
  const a = await request(db, "manual");
  await db.query("update users set role = 'president' where id = 2");
  await assert.rejects(confirm(db, a, 2), /trois personnes différentes/);
  await db.query("update users set role = 'finance' where id = 2");
});
test("un moyen de paiement ne s'affiche pas sans les trois signatures", async () => {
  const show = "update payment_methods set active = true, recipient = 'x', approved_by = 1, approved_at = now() where id = 1";
  await assert.rejects(db.query(show), /trois signatures/);
  await db.transaction(async (t) => { await signed(t, "method", [1]); await t.query(show); });
  await db.query("update payment_methods set active = false where id = 1");
});
