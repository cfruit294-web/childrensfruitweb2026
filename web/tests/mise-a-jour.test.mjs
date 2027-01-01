// Mise à jour d'une base déjà remplie : les anciennes données restent intactes. npm test
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { PGlite } from "@electric-sql/pglite";

const dir = new URL("../src/db/migrations/", import.meta.url), files = readdirSync(dir).filter((f) => f.endsWith(".sql")).sort();
const run = async (db, from, to) => { for (const f of files.filter((f) => f >= from && f < to)) await db.transaction((t) => t.exec(readFileSync(new URL(f, dir), "utf8"))); };
const rows = async (db, sql) => (await db.query(sql)).rows;

test("De la version en ligne (012) à la dernière", async () => {
  const db = await PGlite.create();
  await run(db, "001", "013");
  await db.exec("insert into users (email, name, password_hash, role) values ('s@b.c', 'Super', 'x', 'super_admin'), ('p@b.c', 'Président', 'x', 'president'), ('f@b.c', 'Finance', 'x', 'finance'), ('v@b.c', 'Bénévole', 'x', 'volunteer')");
  // Une écriture signée par les trois rôles d'avant, et une demande encore en route.
  await db.transaction(async (t) => {
    const a = (await t.query("insert into approvals (request_key, op, args, title, status, created_by, submitted_by, submitted_at) values ('a', 'manual', '[]', 'x', 'submitted', 3, 3, now()) returning id")).rows[0].id;
    await t.query("update approvals set status = 'confirmed', confirmed_by = 2, confirmed_at = now() where id = $1", [a]);
    await t.query("update approvals set status = 'done', validated_by = 1, validated_at = now() where id = $1", [a]);
    const e = (await t.query("insert into journal_entries (number, entry_date, description, kind, currency, source_key, created_by, approval_id) values ('N1', '2026-03-10', 'x', 'manual', 'XOF', 'k1', 1, $1) returning id", [a])).rows[0].id;
    for (const [code, debit, credit] of [["571", 1000, 0], ["701", 0, 1000]]) await t.query("insert into journal_lines (entry_id, account_id, project_id, debit, credit) select $1, id, $2, $3, $4 from accounts where code = $5", [e, code === "701" ? 1 : null, debit, credit, code]);
  });
  await db.query("insert into approvals (request_key, op, args, title, status, created_by, submitted_by, submitted_at) values ('b', 'manual', '[]', 'x', 'submitted', 3, 3, now())");
  const tables = (await rows(db, "select tablename t from pg_tables where schemaname = 'public'")).map((r) => r.t), count = async () => Object.fromEntries(await Promise.all(tables.map(async (t) => [t, (await rows(db, `select count(*)::int n from "${t}"`))[0].n])));
  const before = await count(), signed = await rows(db, "select id, status, submitted_by, confirmed_by, validated_by from approvals order by id"), books = await rows(db, "select * from journal_lines order by id");
  await run(db, "013", "999");
  const after = await count();
  for (const t of tables) assert.ok(after[t] >= before[t], t);
  for (const t of ["users", "approvals", "journal_entries", "journal_lines", "audit_logs"]) assert.equal(after[t], before[t], t);
  assert.deepEqual(await rows(db, "select id, status, submitted_by, confirmed_by, validated_by from approvals order by id"), signed);
  assert.deepEqual(await rows(db, "select * from journal_lines order by id"), books);
  // La demande en route continue, mais avec les personnes désignées.
  const go = () => db.query("update approvals set status = 'confirmed', confirmed_by = 2, confirmed_at = now() where request_key = 'b'");
  await assert.rejects(go(), /fonction incorrecte/);
  await db.exec("insert into user_functions (user_id, function, granted_by) values (2, 'vice_president', 1), (1, 'founder', 1)");
  await go();
  await db.query("update approvals set status = 'done', validated_by = 1, validated_at = now() where request_key = 'b'");
});

test("Un certificat délivré avant le numéro de vérification en reçoit un", async () => {
  const db = await PGlite.create();
  await run(db, "001", "021");
  await db.exec(`set session_replication_role = replica;
    insert into certificates (enrollment_id, user_id, course_id, attempt_id, name, course_title, score, achieved_on, status, number, issued_at)
      select n, n, 1, n, 'A', 'B', 100, '2026-12-31', 'issued', 'CF-CERT-2026-00000' || n, now() from generate_series(1, 3) n;
    set session_replication_role = origin;`);
  await run(db, "021", "999");
  const codes = (await rows(db, "select code from certificates")).map((r) => r.code);
  assert.equal(new Set(codes).size, 3); for (const c of codes) assert.match(c, /^[0-9A-F]{4}(-[0-9A-F]{4}){3}$/);
});
