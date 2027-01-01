// Réglage des e-mails. npm test
import assert from "node:assert/strict";
import { test } from "node:test";
import "./site.mjs";
const { mailConfig, mailProblem } = await import("../src/lib/mail-config.ts");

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
