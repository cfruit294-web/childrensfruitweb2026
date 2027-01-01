// Vidéos MP4 et PDF : signature, envoi, contrôle, accès et lecture. Le vrai code, sur une base jetable et un faux stockage. npm test
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, before, test } from "node:test";
import { setTimeout as wait } from "node:timers/promises";
import { fields } from "./site.mjs";
import { openStorage } from "./stockage.mjs";

process.env.DATABASE_URL = "";
const dir = (process.env.PGLITE_DIR = mkdtempSync(path.join(tmpdir(), "cf-fichiers-"))), store = await openStorage();
Object.assign(process.env, { R2_ENDPOINT: store.url, R2_ACCESS_KEY_ID: "cle", R2_SECRET_ACCESS_KEY: "secret", R2_BUCKET: "essai", R2_ACCOUNT_ID: "" });
after(() => { store.close(); try { rmSync(dir, { recursive: true, force: true }); } catch {} });
const { q, tx } = await import("../src/lib/db.ts"), storage = await import("../src/lib/storage.ts"), media = await import("../src/lib/media.ts"), courses = await import("../src/lib/courses.ts"), learning = await import("../src/lib/learning.ts"), types = await import("../src/lib/course-types.ts"), { reader } = await import("../src/lib/form.ts"), { storageConfig } = await import("../src/lib/storage-config.ts"), { csp } = await import("../src/lib/csp.ts");
const form = (o) => fields(reader, o), MP4 = Buffer.concat([Buffer.from([0, 0, 0, 24]), Buffer.from("ftypisom"), Buffer.alloc(500)]), PDF = Buffer.concat([Buffer.from("%PDF-1.7\n"), Buffer.alloc(300)]);
let admin, other;
const user = async (n, role) => (await q("insert into users (email, name, password_hash, role, email_verified_at, birth_date) values ($1, $1, 'x', $2, now(), '1990-01-01') returning id, name, email, role", [`${n}@essai.test`, role]))[0];
before(async () => { admin = await user("a", "super_admin"); other = await user("b", "super_admin"); });

async function course(title) {
  const id = await tx((r) => courses.createCourse(r, admin, form({ title }))), [v] = await courses.getVersions(id);
  await tx((r) => courses.saveVersion(r, admin, v.id, v.rev, form({ title, summary: "Résumé", level: "beginner", sequential: "on" })));
  const lessons = [];
  for (const t of ["Un", "Deux"]) { await tx((r) => courses.addChapter(r, admin, v.id, form({ title: t }))); const c = (await courses.getTree(v.id)).at(-1); lessons.push((await tx((r) => courses.addLesson(r, admin, c.id, form({ title: t })))).lesson); }
  return { id, version: v.id, lessons, slug: (await q("select slug from courses where id = $1", [id]))[0].slug, list: async () => (await courses.getTree(v.id)).flatMap((c) => c.lessons.flatMap((l) => l.resources)) };
}
const put = async (urls, data) => Promise.all(urls.map(async (u, i) => (await fetch(u, { method: "PUT", body: data.subarray(i * storage.PART, (i + 1) * storage.PART) })).headers.get("etag")));
async function add(lesson, kind, data, o = {}) {
  const b = await media.beginUpload(admin, lesson, kind, o.name ?? `cours.${kind}`, data.length);
  await media.endMedia(admin, lesson, b.media, await put(b.urls, data), form({ required: "on", ...(kind === "mp4" ? { seconds: "4" } : { pages: "3" }), ...o }), null);
  return b.media;
}

test("Signature : le résultat publié par Amazon, et une adresse modifiée ou sans clé est refusée", async () => {
  const url = storage.signUrl({ method: "GET", url: "https://examplebucket.s3.amazonaws.com/test.txt", key: "AKIAIOSFODNN7EXAMPLE", secret: "wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY", region: "us-east-1", seconds: 86400, at: new Date("2013-05-24T00:00:00Z") });
  assert.match(url, /X-Amz-Signature=aeeed9bbccd4d02ee5c0109b86d86835f995330da4c265957d157751f604d404$/);
  await storage.tryStorage();
  assert.equal(store.objects.size, 0);
  assert.equal((await fetch(storage.readUrl("a.pdf", "application/pdf").replace("a.pdf", "b.pdf"))).status, 403);
  assert.equal(storageConfig({ R2_ACCOUNT_ID: "abc", R2_ACCESS_KEY_ID: "k", R2_SECRET_ACCESS_KEY: "s", R2_BUCKET: "b" }).endpoint, "https://abc.r2.cloudflarestorage.com");
  assert.equal(storageConfig({ R2_ACCOUNT_ID: "abc" }), null);
  assert.ok(csp("n").includes(`connect-src 'self' ${store.url}`) && csp("n").includes(`media-src 'self' blob: ${store.url}`));
});

test("Envoi : le fichier arrive en morceaux, puis il est contrôlé et ajouté", async () => {
  const c = await course("Envoi"), big = Buffer.concat([PDF, Buffer.alloc(storage.PART + 5)]);
  await add(c.lessons[0], "pdf", big, { title: "Livret" });
  await add(c.lessons[0], "mp4", MP4, { name: "Ma vidéo.mp4" });
  const [a, b] = await c.list();
  assert.deepEqual([a.kind, a.title, a.pages, a.size, b.kind, b.title, b.seconds], ["pdf", "Livret", 3, big.length, "mp4", "Ma vidéo", 4]);
  assert.equal([...store.objects.values()][0].length, big.length);
  assert.equal(store.uploads.size, 0);
});

test("Refus : type, taille, faux fichier, morceau manquant, envoi d'un autre, stockage en panne", async () => {
  const c = await course("Refus"), l = c.lessons[0], begin = (k, n) => media.beginUpload(admin, l, k, "x", n), before = store.objects.size, quiet = console.error;
  await assert.rejects(begin("exe", 10), /Choisissez/);
  await assert.rejects(begin("pdf", 51 * 1024 * 1024), /limite de 50 Mo/);
  await assert.rejects(begin("mp4", 0), /vide/);
  await assert.rejects(add(l, "pdf", MP4), /n'est pas un PDF/);
  await assert.rejects(add(l, "mp4", PDF), /n'est pas une vidéo/);
  assert.equal(store.objects.size, before); // un faux fichier est effacé
  const b = await begin("pdf", PDF.length);
  await assert.rejects(media.endMedia(admin, l, b.media, [], form({ pages: "3" }), null), /en entier/);
  await assert.rejects(media.endMedia(other, l, b.media, ["x"], form({ pages: "3" }), null), /plus valable/);
  console.error = () => {};
  try {
    await assert.rejects(media.endMedia(admin, l, b.media, ["faux"], form({ pages: "3" }), null), /ne répond pas/);
    store.down = true;
    await assert.rejects(begin("pdf", 10), /ne répond pas/);
  } finally { store.down = false; console.error = quiet; }
  await media.abandonUpload(admin, b.media);
  assert.equal(store.uploads.size, 0);
  assert.deepEqual(await c.list(), []);
  // Un envoi dont la réponse s'est perdue : le deuxième essai aboutit.
  const again = await begin("pdf", PDF.length), tags = await put(again.urls, PDF), [m] = await q("select storage_key k, upload_id u from media_objects where id = $1::uuid", [again.media]);
  await storage.endUpload(m.k, m.u, tags);
  await media.endMedia(admin, l, again.media, tags, form({ pages: "3" }), null);
  assert.equal((await c.list()).length, 1);
});

test("Pages à lire : « 1-3, 7 »", () => {
  assert.deepEqual(types.readPages("1-3, 7", 9), [1, 2, 3, 7]);
  assert.equal(types.pagesText([1, 2, 3, 7]), "1-3, 7");
  assert.deepEqual(types.readPages("", 9), []);
  for (const bad of ["0", "4-2", "10", "a", "1--2"]) assert.equal(types.readPages(bad, 9), null, bad);
});

test("Accès et lecture : un inscrit seulement, chapitre ouvert, au rythme réel", async () => {
  const c = await course("Lecture"), awa = await user("awa", "student"), koffi = await user("koffi", "student");
  await add(c.lessons[0], "pdf", PDF); await add(c.lessons[1], "mp4", MP4);
  const [p, v] = await c.list();
  await assert.rejects(tx((r) => courses.saveResource(r, admin, p.id, p.rev, null, form({ title: "P", required: "on", required_pages: "2-9" }))), /3 pages/);
  await tx((r) => courses.saveResource(r, admin, p.id, p.rev, null, form({ title: "P", required: "on", required_pages: "1-2" })));
  await tx((r) => courses.publishVersion(r, admin, c.version));
  await tx((r) => learning.enroll(r, awa, c.slug));
  const see = (u, id, staff = false) => media.readable(u.id, staff, id);
  assert.ok(await see(awa, p.id)); assert.equal(await see(awa, v.id), undefined); // chapitre 2 verrouillé
  assert.equal(await see(koffi, p.id), undefined); assert.ok(await see(admin, v.id, true));
  assert.equal(Buffer.from(await (await fetch(storage.readUrl((await see(awa, p.id)).storage_key, "application/pdf"))).arrayBuffer()).subarray(0, 5).toString(), "%PDF-");
  const read = (pages, page = 1, u = awa) => tx((r) => learning.readDocument(r, u, p.id, 3, page, pages)), watch = (s) => tx((r) => learning.watch(r, awa, v.id, s, 4));
  await assert.rejects(read([1], 1, koffi), /pas inscrit/);
  await assert.rejects(watch(0), /Chapitre verrouillé/);
  await read([]);
  for (let i = 0; i < 5; i++) assert.deepEqual((await read([1, 2, 3])).seen, []); // tout d'un coup : refusé
  await wait(2100);
  let r = await read([1, 2, 99]);
  assert.deepEqual([r.seen, r.percent, r.done], [[1], 50, false]);
  await wait(2100);
  r = await read([2], 2);
  assert.deepEqual([r.seen, r.percent, r.done, r.lesson, r.course], [[1, 2], 100, true, true, false]);
  assert.equal((await learning.lessonItems(c.lessons[0], (await q("select id from enrollments where user_id = $1", [awa.id]))[0].id))[0].position, 2);
  assert.ok(await see(awa, v.id));
  await watch(0); await wait(2100);
  r = await watch(2);
  assert.deepEqual([r.done, r.course], [true, true]);
});

test("Ménage : un fichier s'efface seulement quand aucune leçon ne l'utilise", async () => {
  const c = await course("Ménage"), id = await add(c.lessons[0], "pdf", PDF), key = (await q("select storage_key k from media_objects where id = $1::uuid", [id]))[0].k;
  const copy = await tx((r) => courses.duplicateCourse(r, admin, c.id));
  await tx((r) => courses.deleteCourse(r, admin, c.id));
  await media.sweepMedia();
  assert.ok(store.objects.has(key));
  await tx((r) => courses.deleteCourse(r, admin, copy));
  await media.beginUpload(admin, (await course("Autre")).lessons[0], "pdf", "en-cours.pdf", 10);
  await media.sweepMedia();
  assert.ok(!store.objects.has(key));
  assert.equal(store.uploads.size, 1); // un envoi récent n'est pas touché
  await q("update media_objects set created_at = now() - interval '2 days' where status = 'pending'");
  await media.sweepMedia();
  assert.equal(store.uploads.size, 0);
  assert.deepEqual(await q("select status from media_objects m where not exists (select 1 from resources where media_id = m.id)"), []); // fichiers refusés compris
});
