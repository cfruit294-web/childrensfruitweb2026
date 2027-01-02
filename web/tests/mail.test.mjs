// Réglage des e-mails. npm test
import assert from "node:assert/strict";
import { test } from "node:test";
import "./site.mjs";
const { mailConfig, mailFacts, mailProblem } = await import("../src/lib/mail-config.ts");

test("E-mails : l'adresse et le mot de passe suffisent", () => {
  const c = mailConfig({ MAIL_FROM: "contact@childrensfruit.org", SMTP_PASSWORD: "a#b@c:/é" });
  assert.deepEqual(c.server, { host: "mail.childrensfruit.org", port: 465, secure: true, auth: { user: "contact@childrensfruit.org", pass: "a#b@c:/é" } });
  assert.match(c.from, /Children's Fruit.*<contact@childrensfruit\.org>/);
  assert.equal(mailConfig({ MAIL_FROM: "Équipe <a@b.org>", SMTP_PASSWORD: "x", SMTP_HOST: "smtp.c.org" }).server.host, "smtp.c.org");
  assert.deepEqual(mailConfig({ MAIL_FROM: "a@b.org", SMTP_URL: "smtps://u:p@s:465" }).server, { url: "smtps://u:p@s:465" });
});
test("E-mails : un réglage incomplet laisse l'envoi désactivé", () => {
  for (const env of [{}, { MAIL_FROM: "a@b.org" }, { SMTP_PASSWORD: "x" }, { MAIL_FROM: "pas une adresse", SMTP_PASSWORD: "x" }]) assert.equal(mailConfig(env), null);
  assert.match(mailProblem({ code: "EAUTH" }), /mot de passe/);
});
test("E-mails : des apostrophes recopiées chez l'hébergeur ne comptent pas", () => {
  for (const q of ["'", '"', ""]) assert.deepEqual(mailConfig({ MAIL_FROM: `${q}a@b.org${q}`, SMTP_PASSWORD: `${q}x'y"z${q}\n` }).server.auth, { user: "a@b.org", pass: "x'y\"z" });
  assert.equal(mailConfig({ MAIL_FROM: "a@b.org", SMTP_PASSWORD: "'x" }).server.auth.pass, "'x");
  const facts = mailFacts({ MAIL_FROM: "a@b.org", SMTP_PASSWORD: "secret" });
  assert.match(facts, /a@b\.org.*mail\.b\.org/); assert.doesNotMatch(facts, /secret/);
  assert.doesNotMatch(mailFacts({ MAIL_FROM: "a@b.org", SMTP_URL: "smtps://u:secret@s:465" }), /secret/);
});
test("E-mails : signature avec logo, équipe et WhatsApp, sans code ajouté par un inconnu", async () => {
  const { mailBody, LOGO_CID } = await import("../src/lib/mail-body.ts"), { SITE_URL } = await import("../src/lib/site.ts");
  const m = mailBody({ body: `Votre code : 012345\n\nIci : ${SITE_URL}/espace\n\n<b>Jean</b> https://piege.test/x` });
  for (const s of ["L'équipe Children's Fruit", "+225 05 44 82 20 43", "+225 01 01 92 80 13", "012345"]) assert.ok(m.text.includes(s), s);
  for (const s of [`cid:${LOGO_CID}`, "https://wa.me/2250544822043", "https://wa.me/2250101928013", ">012345<", `href="${SITE_URL}/espace"`.replace(/'/g, "&#39;")]) assert.ok(m.html.includes(s), s);
  assert.ok(!m.html.includes("<b>Jean")); assert.ok(!m.html.includes('href="https://piege.test'));
  const en = mailBody({ title: "Hello", body: "Text", link: SITE_URL + "/en/espace", lang: "en" });
  assert.match(en.html, /The Children&#39;s Fruit team/); assert.match(en.html, />Open</); assert.match(en.text, /Contact our office on WhatsApp/);
});
