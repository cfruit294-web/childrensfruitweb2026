import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionForm } from "@/components/dons/action-form";
import { Area, Badge, entries, Field, Select } from "@/components/dons/fields";
import { DataTable, day, Facts, Fold, History, stamp } from "@/components/gestion/ui";
import { getAttempts, getResult } from "@/lib/attempts";
import { requirePermission } from "@/lib/auth";
import { CERTIFICATE_STATES, DECIDED, DECISIONS, SLOT_TITLES } from "@/lib/certificate-types";
import { getCertificate, getDecisions, getMissing, getSigned } from "@/lib/certificates";
import { q } from "@/lib/db";
import { can } from "@/lib/permissions";
import { decideCertificate, deliver, openAgain, revokeCertificate, sendAgain } from "../actions";

export const metadata: Metadata = { title: "Dossier de certificat" };
const score = (n: number | null) => (n === null ? "" : `${n.toLocaleString("fr-FR", { maximumFractionDigits: 2 })} sur 100`);
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const user = await requirePermission("certificates.view"), { id } = await params, c = /^\d{1,15}$/.test(id) ? await getCertificate(Number(id)) : undefined;
  if (!c) notFound();
  const [decisions, signed, missing, r, attempts, others, logs] = await Promise.all([getDecisions(c.id), getSigned(c.id), getMissing(), getResult(c.course_id, c.enrollment_id), getAttempts(c.enrollment_id),
    q<{ id: number; number: string | null }>("select id, number from certificates where enrollment_id = $1 and id <> $2 order by id", [c.enrollment_id, c.id]),
    q<Parameters<typeof History>[0]["logs"][number]>("select id, actor, action, created_at, before, after from audit_logs where record_type = 'certificate' and record_id = $1 order by id desc", [String(c.id)])]);
  const exams = attempts.filter((a) => a.quiz_id === r?.exam), manages = can(user, "courses.manage"), own = c.user_id === user.id, step = c.status === "pending_founder" && can(user, "certificates.found") ? "founder" : c.status === "pending_president" && can(user, "certificates.preside") ? "president" : null;
  const already = step === "president" && decisions.some((d) => d.step === "founder" && d.revision === c.revision && d.user_id === user.id);
  const [badge, label] = CERTIFICATE_STATES[c.status], reopened = others.some((o) => o.id > c.id), ok = (yes: boolean) => (yes ? "Oui" : "Non");
  return (
    <><p><Link href="/gestion/certificats">← Certificats</Link></p>
      <div className="head"><h1>{c.name}</h1><Badge status={badge}>{label}</Badge></div>
      <section className="panel"><h2>Certificat</h2><Facts rows={[["Nom sur le certificat", c.name], ["Compte", `${c.account} (${c.email})`], ["Formation", c.course_title], ["Langue du certificat", c.language === "en" ? "Anglais" : "Français"], ["Note à l'examen", score(c.score)], ["Formation réussie le", day(c.achieved_on)], ["Demandé le", stamp(c.created_at)], ["Version du dossier", c.revision], ["Numéro du registre", c.number], ["Numéro de vérification", c.number && c.code], ["Délivré le", c.issued_at && stamp(c.issued_at)], ["Signatures", signed.map((s) => `${s.name} (${SLOT_TITLES[s.slot].fr})`).join(", ")]]} />
        {c.renamed && <p className="note note-warn">Le nom officiel de l&apos;étudiant est maintenant « {c.renamed} ». {c.number ? "Ce certificat garde l'ancien nom." : "Pour l'utiliser, demandez une correction, puis renvoyez le dossier."}</p>}
        <p className="cert-links"><a className="btn btn-outline btn-sm" href={`/gestion/certificats/${c.id}/pdf`} target="_blank" rel="noopener">{c.number ? "Ouvrir le PDF" : "Voir l'aperçu"}</a> {c.number && <Link className="btn btn-outline btn-sm" href={`/certificat/${c.public_id}`}>Page de vérification</Link>} {manages && <Link className="btn btn-outline btn-sm" href={`/gestion/formations/etudiants/${c.user_id}`}>Fiche de l&apos;étudiant</Link>}</p>
        {others.map((o) => <p key={o.id} className="meta">Autre dossier pour cette formation : <Link href={`/gestion/certificats/${o.id}`}>{o.number ?? "sans numéro"}</Link></p>)}</section>

      <section className="panel"><h2>Conditions</h2>{r && <Facts rows={[["Étapes obligatoires", `${r.done} sur ${r.required}`], ["Formation terminée", r.completed_at ? stamp(r.completed_at) : "Non"], ["Examen réussi", ok(r.passed)], ["Essais à l'examen", r.attempts], ["Nom confirmé par l'étudiant", "Oui"]]} />}
        <DataTable label="Historique des examens" head={["Essai", "Rendu le", "Note", "Résultat", "Corrigé par"]} empty="Aucun essai." rows={exams.map((a) => ({ key: a.id, cells: [a.number, a.submitted_at ? stamp(a.submitted_at) : "En cours", score(a.score), a.status === "graded" ? <Badge key="b" status={a.passed ? "verified" : "rejected"}>{a.passed ? "Réussi" : "Non réussi"}</Badge> : "", a.status === "graded" ? a.grader ?? "Le site" : ""] }))} /></section>

      <section className="panel"><h2>Décisions</h2>{decisions.length ? <ol className="history">{decisions.map((d) => <li key={d.id}><strong>{DECIDED[d.decision]}</strong> <span className="meta">{d.actor}, {d.capacity}, {stamp(d.decided_at)}, version {d.revision}</span>{d.comment && <p className="e-text">{d.comment}</p>}</li>)}</ol> : <p className="meta">Aucune décision pour l&apos;instant.</p>}
        {step && (own ? <p className="note note-warn">Vous ne pouvez pas décider de votre propre certificat.</p> : already ? <p className="note note-warn">Vous avez déjà approuvé ce dossier comme Fondateur. Une autre personne doit donner le deuxième accord.</p>
          : <ActionForm key={`${c.revision}-${step}`} action={decideCertificate.bind(null, c.id, c.revision)} submit="Enregistrer ma décision" confirm="Une décision enregistrée ne se modifie plus. Avez-vous vérifié le nom, la formation et la note ?"><input type="hidden" name="step" value={step} />
            <Select label={step === "founder" ? "Décision du Fondateur" : "Décision du Vice-président"} name="decision" options={entries(DECISIONS)} empty="Choisir" required defaultValue="" /><Area label="Commentaire, obligatoire pour refuser ou demander une correction. Seule l'équipe le voit." name="comment" /></ActionForm>)}
        {c.status === "approved" && (missing.length ? <div className="note note-warn"><p>Les deux accords sont donnés. Il manque :</p><ul>{missing.map((m) => <li key={m}>{m}</li>)}</ul></div> : (manages || can(user, "certificates.found") || can(user, "certificates.preside")) && <ActionForm action={deliver.bind(null, c.id)} submit="Délivrer le certificat" className="" />)}
        {(c.status === "rejected" || c.status === "correction") && manages && !own && <ActionForm action={sendAgain.bind(null, c.id)} submit="Renvoyer au Fondateur" confirm="Le dossier repart au début avec le nom officiel actuel. Les deux accords seront à redonner."><p>Corrigez d&apos;abord ce qui est demandé. Le nom se corrige dans la <Link href={`/gestion/formations/etudiants/${c.user_id}`}>fiche de l&apos;étudiant</Link>.</p><Field label="Ce qui a été corrigé" name="note" required maxLength={500} /></ActionForm>}</section>

      {c.status === "issued" && can(user, "certificates.revoke") && !own && <Fold title="Révoquer ce certificat"><ActionForm action={revokeCertificate.bind(null, c.id)} submit="Révoquer" button="btn btn-orange" confirm={`Révoquer définitivement le certificat ${c.number} ? Son numéro ne servira plus jamais.`}><p>La page de vérification indiquera que ce certificat n&apos;est plus valable. Le motif reste dans l&apos;équipe.</p><Area label="Motif" name="comment" required minLength={5} /></ActionForm></Fold>}
      {c.status === "revoked" && manages && !own && !reopened && <section className="panel"><h2>Nouveau certificat</h2><p>Par exemple après la correction du nom. Il aura un nouveau numéro et demandera les deux accords.</p><ActionForm action={openAgain.bind(null, c.id)} submit="Ouvrir un nouveau dossier" className="" button="btn btn-outline btn-sm" confirm="Ouvrir un nouveau dossier pour cet étudiant ?" /></section>}
      <Fold title="Historique"><History logs={logs} /></Fold></>
  );
}
