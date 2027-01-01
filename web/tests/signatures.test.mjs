// Comptabilité : Responsable de la comptabilité, Vice-président, Fondateur. Le vrai code, sur une base jetable. npm test
import assert from "node:assert/strict";
import { before, test } from "node:test";
import { openBase } from "./site.mjs";

const { close, propose, sign } = await import("../src/lib/approvals.ts");
let q, tx;
const U = {}, status = async (id) => (await q("select status from approvals where id = $1", [id]))[0].status;
before(async () => {
  ({ q, tx } = await openBase());
  for (const [k, role, fn] of [["admin", "super_admin"], ["amelia", "team", "accounting"], ["moses", "super_admin", "vice_president"], ["founder", "team", "founder"], ["clerk", "accountant"]]) {
    const [u] = await q("insert into users (email, name, password_hash, role, email_verified_at) values ($1, $2, 'x', $3, now()) returning id, name, email, role", [`${k}@essai.test`, k, role]);
    U[k] = { ...u, can_verify: false, functions: fn ? [fn] : [] };
    if (fn) await q("insert into user_functions (user_id, function, granted_by) values ($1, $2, 1)", [u.id, fn]);
  }
});
const ask = async (user, month) => { await tx((r) => propose(r, user, "period", [month, true])); return (await q("select max(id) id from approvals"))[0].id; };
const go = (user, id, seen) => tx((r) => sign(r, user, id, seen)), closed = async () => (await q("select 1 from closed_periods")).length;

test("les trois personnes signent dans l'ordre, et rien n'est écrit avant la dernière", async () => {
  const id = await ask(U.clerk, "2026-01-01");
  assert.equal(await status(id), "prepared");
  for (const u of [U.admin, U.moses, U.founder, U.clerk]) await assert.rejects(go(u, id, "prepared"), /revient à la personne responsable/);
  await go(U.amelia, id, "prepared");
  for (const u of [U.admin, U.amelia, U.founder]) await assert.rejects(go(u, id, "submitted"), /revient au Vice-président/);
  await go(U.moses, id, "submitted");
  for (const u of [U.admin, U.amelia, U.moses]) await assert.rejects(go(u, id, "confirmed"), /revient au Fondateur/);
  assert.equal(await closed(), 0);
  await go(U.founder, id, "confirmed");
  assert.deepEqual([await status(id), await closed()], ["done", 1]);
  const told = (await q("select u.name from notifications n join users u on u.id = n.user_id where n.title like '%une opération' order by n.id")).map((x) => x.name);
  assert.deepEqual(told, ["amelia", "moses", "founder"]);
});
test("une demande préparée par la première signataire est déjà soumise ; un refus arrête tout", async () => {
  const id = await ask(U.amelia, "2026-02-01");
  assert.equal(await status(id), "submitted");
  await assert.rejects(tx((r) => close(r, U.founder, id, true, "Non")), /revient au Vice-président/);
  await tx((r) => close(r, U.moses, id, true, "Erreur"));
  assert.equal(await status(id), "refused");
});
