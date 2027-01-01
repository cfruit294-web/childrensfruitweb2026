// Pays autorisés pour l'administration, avec et sans Cloudflare. npm test
import assert from "node:assert/strict";
import { test } from "node:test";
import { adminCountries, adminOpen, throughCloudflare, visitorCountry, visitorIp } from "../src/lib/place.ts";

const KEY = "k".repeat(40), h = (o) => new Headers(o), online = { VERCEL: "1", ADMIN_COUNTRIES: "ci, FR" }, cloud = { ...online, CLOUDFLARE_KEY: KEY };
test("sans Cloudflare : le pays vient de Vercel", () => {
  assert.deepEqual(adminCountries(online), ["CI", "FR"]);
  assert.equal(adminOpen(h({ "x-vercel-ip-country": "CI" }), online), true);
  assert.equal(adminOpen(h({ "x-vercel-ip-country": "US" }), online), false);
  assert.equal(adminOpen(h({}), online), false);
  // Un en-tête Cloudflare écrit par le visiteur ne compte pas.
  assert.equal(adminOpen(h({ "x-vercel-ip-country": "US", "cf-ipcountry": "CI" }), online), false);
  assert.equal(visitorIp(h({ "x-real-ip": "1.1.1.1", "cf-connecting-ip": "9.9.9.9" }), online), "1.1.1.1");
});
test("avec Cloudflare : la clé prouve l'origine, l'adresse Vercel directe est refusée", () => {
  const via = (c, key = KEY) => h({ "x-cloudflare-key": key, "cf-ipcountry": c, "cf-connecting-ip": "9.9.9.9", "x-real-ip": "1.1.1.1", "x-vercel-ip-country": "CI" });
  assert.equal(adminOpen(via("CI"), cloud), true);
  for (const c of ["US", "T1", "XX", ""]) assert.equal(adminOpen(via(c), cloud), false, c);
  assert.equal(adminOpen(via("CI", "fausse"), cloud), false);
  assert.equal(adminOpen(h({ "x-vercel-ip-country": "CI" }), cloud), false);
  assert.equal(visitorIp(via("CI"), cloud), "9.9.9.9");
  assert.equal(visitorCountry(via("US"), cloud), "US");
  assert.equal(throughCloudflare(h({ "x-cloudflare-key": "court" }), { CLOUDFLARE_KEY: "court" }), false);
});
test("réglage vide : Côte d'Ivoire, Libéria, États-Unis ; « * » : tous les pays ; réglage faux : personne ; en local : ouvert", () => {
  assert.equal(adminOpen(h({ "x-vercel-ip-country": "US" }), { VERCEL: "1", ADMIN_COUNTRIES: "*" }), true);
  for (const e of [{ VERCEL: "1" }, { VERCEL: "1", ADMIN_COUNTRIES: " " }]) { for (const c of ["CI", "LR", "US"]) assert.equal(adminOpen(h({ "x-vercel-ip-country": c }), e), true, c); for (const c of ["FR", "RU", "GH", ""]) assert.equal(adminOpen(h({ "x-vercel-ip-country": c }), e), false, c); }
  assert.equal(adminOpen(h({ "x-vercel-ip-country": "CI" }), { VERCEL: "1", ADMIN_COUNTRIES: "Ivoire" }), false);
  assert.equal(adminOpen(h({}), { ADMIN_COUNTRIES: "CI" }), true);
});
