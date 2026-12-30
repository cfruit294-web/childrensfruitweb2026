import assert from "node:assert/strict";
import { X509Certificate } from "node:crypto";
import { test } from "node:test";
import { connection } from "../src/db/connection.mjs";

const url = "postgresql://postgres.ref:m%40t@aws-1-eu-west-1.pooler.supabase.com:6543/postgres";

test("Supabase : connexion chiffrée et serveur vérifié, même si l'adresse dit le contraire", () => {
  const c = connection(`${url}?sslmode=disable&ssl=false`);
  assert.equal(c.connectionString, url);
  assert.equal(c.ssl.rejectUnauthorized, true);
  assert.match(new X509Certificate(c.ssl.ca).subject, /Supabase Root 2021 CA/);
});
test("les mises à jour passent par le port de session", () => {
  assert.equal(new URL(connection(url, { session: true }).connectionString).port, "5432");
});
test("une autre base garde son adresse", () => {
  assert.deepEqual(connection("postgresql://a:b@127.0.0.1:5433/cf"), { connectionString: "postgresql://a:b@127.0.0.1:5433/cf" });
});
test("mot de passe oublié ou adresse mal écrite : message clair, sans secret", () => {
  assert.throws(() => connection(url.replace("m%40t", "[YOUR-DATABASE-PASSWORD]")), /remplacez/);
  assert.throws(() => connection("postgresql://a:sec/ret@h:99999/x"), (e) => /mal écrite/.test(e.message) && !/sec/.test(e.message));
});
