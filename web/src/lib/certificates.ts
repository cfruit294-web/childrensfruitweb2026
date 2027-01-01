import "server-only";
import { audit } from "@/lib/audit";
import { DECIDED, DECISIONS, SLOT_TITLES, SLOTS, type CertificateStatus, type Slot } from "@/lib/certificate-types";
import { one, q, type Q } from "@/lib/db";
import { UserError } from "@/lib/errors";
import { saveFile, type Upload } from "@/lib/files";
import type { reader } from "@/lib/form";
import type { Lang } from "@/lib/learn-text";
import { inCourse, notifyMember, notifyStaff } from "@/lib/notify";
import type { User } from "@/lib/permissions";

type Form = ReturnType<typeof reader>;
type Me = Pick<User, "id" | "name" | "email">;
const page = (id: number) => `/gestion/certificats/${id}`;

// ─── Nom officiel ───
export type OfficialName = { first_names: string; last_name: string; official_name: string; confirmed: boolean; /** Un dossier est en cours ou délivré : seule l'équipe change le nom. */ locked: boolean };
export const getName = async (user: number, run: Q = q) => (await one<OfficialName>(
  "select first_names, last_name, official_name, name_confirmed_at is not null confirmed, exists (select 1 from certificates where user_id = u.id and status not in ('rejected','correction')) locked from users u where id = $1", [user], run))!;
/** Seulement des lettres : le nom s'imprime sur un document officiel. */
function readName(f: Form) {
  const part = (k: string, label: string, max: number) => {
    const v = f.text(k, label, { max, required: true }).normalize("NFC").replace(/\s+/g, " ").replace(/’/g, "'");
    if (!/^\p{Script=Latin}[\p{Script=Latin}\p{M}' .-]*$/u.test(v)) throw new UserError(`${label} : utilisez seulement des lettres, des espaces, des tirets et des apostrophes.`);
    return v;
  };
  return { first: part("first_names", "Prénoms", 80), last: part("last_name", "Nom de famille", 60), official: part("official_name", "Nom sur le certificat", 100) };
}
/** L'étudiant confirme lui-même son nom. Les certificats qui l'attendaient sont alors demandés. */
export async function confirmName(run: Q, user: Me, f: Form): Promise<number> {
  const n = readName(f);
  if (!f.checked("sure")) throw new UserError("Cochez la case pour confirmer l'orthographe de votre nom.");
  await run("select 1 from users where id = $1 for update", [user.id]);
  const before = await getName(user.id, run);
  if (before.locked) throw new UserError("Un certificat porte déjà votre nom. Pour le corriger, contactez notre équipe.");
  await run("update users set first_names = $2, last_name = $3, official_name = $4, name_confirmed_at = now() where id = $1", [user.id, n.first, n.last, n.official]);
  await audit(run, user, "Nom officiel confirmé", "user", user.id, before.confirmed ? { nom: before.official_name } : null, { nom: n.official });
  let opened = 0;
  for (const e of await run<{ id: number }>("select e.id from enrollments e where e.user_id = $1 and e.status = 'completed' order by e.id", [user.id])) if (await requestCertificate(run, user, e.id)) opened++;
  if (before.official_name !== n.official) for (const c of await run<{ id: number }>("select id from certificates where user_id = $1 and status = 'correction'", [user.id]))
    await notifyStaff(run, "courses.manage", { title: "Nom corrigé par l'étudiant", body: `${n.official} : vous pouvez renvoyer le dossier au Fondateur.`, link: page(c.id) }, user.id);
  return opened;
}
/** Procédure administrative : après une demande de certificat, seule l'équipe change le nom, avec une raison. */
export async function changeName(run: Q, staff: User, student: number, f: Form) {
  if (student === staff.id) throw new UserError("Une autre personne de l'équipe doit corriger votre nom.");
  const n = readName(f), reason = f.text("reason", "Raison", { max: 300, required: true });
  const u = await one<Me & { official_name: string; confirmed: boolean }>("select id, name, email, official_name, name_confirmed_at is not null confirmed from users where id = $1 for update", [student], run);
  if (!u?.confirmed) throw new UserError("L'étudiant doit d'abord confirmer lui-même son nom.");
  await run("update users set first_names = $2, last_name = $3, official_name = $4 where id = $1", [student, n.first, n.last, n.official]);
  await audit(run, staff, "Nom officiel modifié par l'équipe", "user", student, { nom: u.official_name }, { nom: n.official, raison: reason });
  await notifyMember(run, u, (say) => ({ title: say("Votre nom officiel a été corrigé", "Your official name has been corrected"), body: say(`Nouveau nom : ${n.official}. Si ce n'est pas exact, contactez notre équipe.`, `New name: ${n.official}. If it is not right, contact our team.`), link: "/espace/certificats" }));
}

// ─── Demande automatique ───
/** Crée le dossier quand tout est rempli. La base revérifie chaque condition. Un certificat révoqué ne revient jamais tout seul. */
export async function requestCertificate(run: Q, user: Me, enrollment: number, by: User | null = null): Promise<number | null> {
  const e = await one<{ title: string; language: Lang; named: boolean }>(
    `select v.title, v.language, u.name_confirmed_at is not null named from enrollments e join course_versions v on v.id = e.version_id join users u on u.id = e.user_id
     where e.id = $1 and e.user_id = $2 and e.status = 'completed' and v.certified and not exists (select 1 from certificates where enrollment_id = e.id and ($3::boolean is false or status <> 'revoked')) for update of e`, [enrollment, user.id, Boolean(by)], run);
  if (!e) return null;
  if (!e.named) {
    if (by) throw new UserError("L'étudiant doit d'abord confirmer son nom.");
    await notifyMember(run, user, inCourse(e.language, (say) => ({ title: say("Confirmez votre nom pour votre certificat", "Confirm your name for your certificate"), body: say(`Vous avez réussi « ${e.title} ». Vérifiez l'orthographe de votre nom : votre certificat sera ensuite demandé.`, `You have passed “${e.title}”. Check the spelling of your name: your certificate will then be requested.`), link: "/espace/certificats" })));
    return null;
  }
  const c = (await one<{ id: number; name: string }>("insert into certificates (enrollment_id) values ($1) returning id, name", [enrollment], run))!;
  await audit(run, by ?? user, by ? "Nouveau dossier de certificat ouvert" : "Certificat demandé", "certificate", c.id, null, { nom: c.name, formation: e.title });
  await notifyStaff(run, "certificates.found", { title: "Un certificat attend votre décision", body: `${c.name}, « ${e.title} ».`, link: page(c.id) }, user.id);
  await notifyMember(run, user, inCourse(e.language, (say) => ({ title: say("Certificat demandé", "Certificate requested"), body: say(`« ${e.title} » : votre certificat sera délivré après l'accord du Fondateur, puis du Vice-président.`, `“${e.title}”: your certificate will be issued once the Founder, then the Vice-President, have approved it.`), link: "/espace/certificats" })));
  return c.id;
}

// ─── Dossiers ───
export type Certificate = {
  id: number; public_id: string; code: string; enrollment_id: number; user_id: number; course_id: number; revision: number; name: string; course_title: string; score: number; achieved_on: string; status: CertificateStatus;
  number: string | null; issued_at: Date | null; file_id: string | null; created_at: Date; account: string; email: string; slug: string; language: Lang; total: number;
  /** Nom officiel actuel, s'il a changé depuis la demande. */ renamed: string | null;
};
const CERTIFICATE = `select c.id, c.public_id, c.code, c.enrollment_id, c.user_id, c.course_id, c.revision, c.name, c.course_title, c.score::float score, c.achieved_on::text achieved_on, c.status, c.number, c.issued_at, c.file_id, c.created_at,
    u.name account, u.email, k.slug, v.language, nullif(u.official_name, c.name) renamed, count(*) over ()::int total
  from certificates c join users u on u.id = c.user_id join courses k on k.id = c.course_id join enrollments e on e.id = c.enrollment_id join course_versions v on v.id = e.version_id`;
export type CertificateFilter = { search?: string; state?: string; course?: string; user?: number | null; page?: number; size?: number };
export const listCertificates = ({ search = "", state = "", course = "", user = null, page = 1, size = 30 }: CertificateFilter, run: Q = q) => run<Certificate>(
  `${CERTIFICATE} where ($1 = '' or concat_ws(' ', c.name, u.name, u.email, c.number, c.code) ilike '%' || $1 || '%') and ($2 = '' or c.status = $2) and ($3 = '' or c.course_id::text = $3) and ($4::bigint is null or c.user_id = $4)
   order by c.id desc limit ${size} offset ${(page - 1) * size}`, [search.replace(/[\\%_]/g, "\\$&"), state, course, user]);
export const getCertificate = (id: number, run: Q = q) => one<Certificate>(`${CERTIFICATE} where c.id = $1`, [id], run);
export type Decision = { id: number; user_id: number; revision: number; step: "founder" | "president" | "revocation"; decision: keyof typeof DECIDED; actor: string; capacity: string; comment: string; decided_at: Date };
export const getDecisions = (id: number, run: Q = q) => run<Decision>("select id, user_id, revision, step, decision, actor, capacity, comment, decided_at from certificate_decisions where certificate_id = $1 order by id", [id]);
export const getSigned = (id: number, run: Q = q) => run<{ slot: Slot; name: string; file_id: string }>("select x.slot, x.name, s.file_id from certificate_signatures x join signatures s on s.id = x.signature_id where x.certificate_id = $1", [id]);
/** Dossiers qui attendent cette personne. */
export const certificatesWaiting = async (founds: boolean, presides: boolean, user: number, run: Q = q) => !founds && !presides ? 0 : (await one<{ n: number }>("select count(*)::int n from certificates where user_id <> $3 and (status = 'pending_founder' and $1::boolean or status = 'pending_president' and $2::boolean)", [founds, presides, user], run))!.n;

type Row = Pick<Certificate, "id" | "user_id" | "name" | "course_title" | "status" | "revision" | "email" | "language" | "enrollment_id">;
async function hold(run: Q, id: number): Promise<Row> {
  const c = await one<Row>("select c.id, c.user_id, c.name, c.course_title, c.status, c.revision, u.email, v.language, c.enrollment_id from certificates c join users u on u.id = c.user_id join enrollments e on e.id = c.enrollment_id join course_versions v on v.id = e.version_id where c.id = $1 for update of c", [id], run);
  if (!c) throw new UserError("Certificat introuvable.");
  return c;
}
const STALE = "Ce dossier a changé depuis l'affichage. Rechargez la page.";
/** Une décision du Fondateur, puis du Vice-président. La base contrôle l'ordre, la fonction et la personne. */
export async function decide(run: Q, staff: User, id: number, revision: number, f: Form): Promise<CertificateStatus> {
  const c = await hold(run, id), step = c.status === "pending_founder" ? "founder" : c.status === "pending_president" ? "president" : null;
  if (!step || c.revision !== revision || f.raw("step") !== step) throw new UserError(STALE);
  const decision = f.pick("decision", "Décision", Object.keys(DECISIONS) as (keyof typeof DECISIONS)[]), comment = f.text("comment", "Commentaire", { max: 1000 });
  if (decision !== "approve" && comment.length < 5) throw new UserError("Expliquez votre décision dans le commentaire, en quelques mots.");
  await record(run, staff, c, step, decision, comment);
  const who = `${c.name}, « ${c.course_title} »`, student = { id: c.user_id, name: c.name, email: c.email };
  if (decision === "approve") {
    if (step === "founder") { await notifyStaff(run, "certificates.preside", { title: "Un certificat attend votre décision", body: `${who}. Le Fondateur a approuvé.`, link: page(id) }, c.user_id); return "pending_president"; }
    return "approved";
  }
  await notifyStaff(run, "courses.manage", { title: decision === "reject" ? "Certificat refusé" : "Correction demandée sur un certificat", body: `${who} : ${comment}`, link: page(id) }, c.user_id);
  await notifyMember(run, student, inCourse(c.language, (say) => (decision === "reject" ? { title: say("Certificat refusé", "Certificate refused"), body: say(`« ${c.course_title} » : contactez notre équipe pour en connaître la raison.`, `“${c.course_title}”: please contact our team to know why.`), link: "/espace/certificats" }
    : { title: say("Correction demandée pour votre certificat", "Correction requested for your certificate"), body: say(`« ${c.course_title} » : vérifiez l'orthographe de votre nom. Notre équipe s'occupe de la suite.`, `“${c.course_title}”: check the spelling of your name. Our team will do the rest.`), link: "/espace/certificats" })));
  return decision === "reject" ? "rejected" : "correction";
}
async function record(run: Q, staff: User, c: Row, step: Decision["step"], decision: keyof typeof DECIDED, comment: string) {
  const d = (await one<{ capacity: string }>("insert into certificate_decisions (certificate_id, revision, step, decision, user_id, actor, capacity, comment) values ($1, $2, $3, $4, $5, $6, '', $7) returning capacity", [c.id, c.revision, step, decision, staff.id, staff.name, comment], run))!;
  await audit(run, staff, `Certificat : ${DECIDED[decision].toLowerCase()}`, "certificate", c.id, null, { fonction: d.capacity, version: c.revision, ...(comment && { commentaire: comment }) });
}
/** Après un refus ou une correction : nouvelle version, avec le nom officiel actuel. Les deux accords sont à redonner. */
export async function resubmit(run: Q, staff: User, id: number, f: Form) {
  const c = await hold(run, id), note = f.text("note", "Ce qui a été corrigé", { max: 500, required: true });
  if (c.user_id === staff.id) throw new UserError("Vous ne pouvez pas renvoyer votre propre dossier.");
  if (c.status !== "rejected" && c.status !== "correction") throw new UserError(STALE);
  const n = (await one<{ name: string; revision: number }>("update certificates set status = 'pending_founder' where id = $1 returning name, revision", [id], run))!;
  await audit(run, staff, "Dossier de certificat corrigé et renvoyé", "certificate", id, { nom: c.name, version: c.revision }, { nom: n.name, version: n.revision, correction: note });
  await notifyStaff(run, "certificates.found", { title: "Un certificat corrigé attend votre décision", body: `${n.name}, « ${c.course_title} » : ${note}`, link: page(id) }, c.user_id);
}
export async function revoke(run: Q, staff: User, id: number, f: Form) {
  const c = await hold(run, id), reason = f.text("comment", "Motif", { max: 1000, required: true });
  if (reason.length < 5) throw new UserError("Expliquez le motif en quelques mots.");
  if (c.status !== "issued") throw new UserError(STALE);
  await record(run, staff, c, "revocation", "revoke", reason);
  await notifyMember(run, { id: c.user_id, email: c.email }, inCourse(c.language, (say) => ({ title: say("Certificat révoqué", "Certificate revoked"), body: say(`« ${c.course_title} » : ce certificat n'est plus valable. Contactez notre équipe.`, `“${c.course_title}”: this certificate is no longer valid. Please contact our team.`), link: "/espace/certificats" })));
  for (const p of ["certificates.found", "certificates.preside", "courses.manage"] as const) await notifyStaff(run, p, { title: "Certificat révoqué", body: `${c.name}, « ${c.course_title} », par ${staff.name} : ${reason}`, link: page(id) }, staff.id);
}
/** Après une révocation seulement, sur demande de l'équipe. */
export async function reopen(run: Q, staff: User, id: number): Promise<number> {
  const c = await hold(run, id);
  if (c.user_id === staff.id) throw new UserError("Vous ne pouvez pas ouvrir votre propre dossier.");
  if (c.status !== "revoked") throw new UserError(STALE);
  const next = await requestCertificate(run, { id: c.user_id, name: c.name, email: c.email }, c.enrollment_id, staff);
  if (!next) throw new UserError("Un nouveau dossier est déjà ouvert pour cette formation.");
  return next;
}

// ─── Signatures ───
export const SIGN_CONSENT = "J'autorise Children's Fruit à placer cette signature, la mienne, sur les certificats approuvés par le Fondateur puis par le Vice-président. Je peux retirer cette autorisation à tout moment.";
export type SlotState = { slot: Slot; holder: string | null; holder_id: number | null; signature: string | null; authorized_at: Date | null };
/** Les trois emplacements. Une signature ne compte que si son auteur a encore la fonction. L'image n'est jamais montrée aux autres. */
export async function getSlots(run: Q = q): Promise<SlotState[]> {
  const rows = await run<SlotState>(`select x.function slot, u.name holder, u.id holder_id, s.id::text signature, s.authorized_at from user_functions x join users u on u.id = x.user_id
    left join signatures s on s.slot = x.function and s.user_id = u.id and s.withdrawn_at is null where x.revoked_at is null and u.active and x.function in ('founder','child_protection','administrator')`);
  return SLOTS.map((slot) => rows.find((r) => r.slot === slot) ?? { slot, holder: null, holder_id: null, signature: null, authorized_at: null });
}
export async function authorizeSignature(run: Q, user: User, slot: Slot, image: Upload, f: Form) {
  if (!f.checked("consent")) throw new UserError("Cochez l'autorisation pour enregistrer votre signature.");
  // L'ancienne image, ou celle de la personne qui avait la fonction avant, ne sert plus.
  await run("update signatures set withdrawn_at = now() where slot = $1 and withdrawn_at is null", [slot]);
  const s = (await one<{ id: number }>("insert into signatures (user_id, slot, title, file_id) values ($1, $2, $3, $4::uuid) returning id", [user.id, slot, SLOT_TITLES[slot].fr, await saveFile(run, "signature", image)], run))!;
  await audit(run, user, "Signature autorisée", "signature", s.id, null, { emplacement: SLOT_TITLES[slot].fr, texte: SIGN_CONSENT });
}
export async function withdrawSignature(run: Q, user: User, slot: Slot) {
  const s = await one<{ id: number }>("update signatures set withdrawn_at = now() where slot = $1 and user_id = $2 and withdrawn_at is null returning id", [slot, user.id], run);
  if (!s) throw new UserError("Cette signature n'est plus active. Rechargez la page.");
  await audit(run, user, "Signature retirée", "signature", s.id, null, { emplacement: SLOT_TITLES[slot].fr });
}
/** Ce qui manque pour qu'un certificat aille jusqu'au bout. */
export async function getMissing(run: Q = q): Promise<string[]> {
  const [slots, team] = await Promise.all([getSlots(run), one<{ founder: boolean; vice: boolean }>("select exists (select 1 from users u where holds(u.id, 'founder')) founder, exists (select 1 from users u where holds(u.id, 'vice_president') or u.active and u.role = 'president') vice", [], run)]);
  return [...(team!.founder ? [] : ["Personne n'a la fonction « Fondateur »."]), ...(team!.vice ? [] : ["Personne n'a la fonction « Vice-président »."]),
    ...slots.filter((s) => !s.signature && !(s.slot === "founder" && !team!.founder)).map((s) => s.holder ? `${s.holder} doit autoriser sa signature (${SLOT_TITLES[s.slot].fr}).` : `Personne n'a la fonction pour signer : ${SLOT_TITLES[s.slot].fr}.`)];
}

// ─── Vérification publique ───
export type PublicCertificate = { status: CertificateStatus; number: string | null; code: string; name: string; course: string; language: Lang; achieved_on: string; issued_at: Date | null; revoked_at: Date | null };
/** Ni la note, ni l'e-mail, ni l'âge, ni le motif d'une révocation. */
export const checkCertificate = (field: "number" | "public_id", value: string, run: Q = q) => one<PublicCertificate>(
  `select c.status, c.number, c.code, c.name, c.course_title course, v.language, c.achieved_on::text achieved_on, c.issued_at, (select decided_at from certificate_decisions where certificate_id = c.id and step = 'revocation') revoked_at
   from certificates c join enrollments e on e.id = c.enrollment_id join course_versions v on v.id = e.version_id where c.${field}::text = $1`, [value], run);
/** Le numéro de vérification tel qu'on le recopie : avec ou sans tirets, en minuscules, O pour zéro, I ou L pour un. */
export function readCode(typed: string): string | null {
  const s = typed.toUpperCase().replace(/[^0-9A-Z]/g, "").replace(/O/g, "0").replace(/[IL]/g, "1");
  return /^[0-9A-F]{16}$/.test(s) ? s.match(/.{4}/g)!.join("-") : null;
}
/** Seulement un certificat déjà délivré, valable ou révoqué. */
export const findByCode = async (code: string, run: Q = q) => (await one<{ public_id: string }>("select public_id from certificates where code = $1 and number is not null", [code], run))?.public_id;
/** Le PDF public. Un certificat révoqué ne se montre plus. */
export const publicFile = async (publicId: string, run: Q = q) => (await one<{ file_id: string }>("select file_id from certificates where public_id::text = $1 and status = 'issued' and file_id is not null", [publicId], run))?.file_id;
