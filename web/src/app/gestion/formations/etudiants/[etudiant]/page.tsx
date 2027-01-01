import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { after } from "next/server";
import { ActionForm } from "@/components/dons/action-form";
import { Badge, Field } from "@/components/dons/fields";
import { NameFields } from "@/components/formations/official-name";
import { ExamState, progressText, scoreText, SeatState } from "@/components/gestion/exam-state";
import { ExportLinks } from "@/components/gestion/export-links";
import { DataTable, day, Facts, Fold, History, stamp } from "@/components/gestion/ui";
import { closeLate, getResults } from "@/lib/attempts";
import { requirePermission } from "@/lib/auth";
import { CERTIFICATE_STATES } from "@/lib/certificate-types";
import { getName, listCertificates } from "@/lib/certificates";
import { tx } from "@/lib/db";
import { flushMail } from "@/lib/notify";
import { can } from "@/lib/permissions";
import { getHistory, getStudent, myResults } from "@/lib/students";

import { fixName } from "../../../certificats/actions";

export const metadata: Metadata = { title: "Fiche de l'étudiant" };
export default async function Page({ params }: { params: Promise<{ etudiant: string }> }) {
  const staff = await requirePermission("courses.manage");
  const { etudiant } = await params, id = Number(etudiant), u = /^\d{1,15}$/.test(etudiant) ? await getStudent(id) : undefined;
  if (!u) notFound();
  if (await tx((run) => closeLate(run, { user: id }))) after(flushMail);
  const [seats, papers, logs, certificates, name] = await Promise.all([getResults(null, { user: id, size: 200 }), myResults(id), getHistory(id), listCertificates({ user: id, size: 100 }), getName(id)]);
  return (
    <><p><Link href="/gestion/formations/etudiants">← Étudiants et résultats</Link></p>
      <div className="head"><h1>{u.name}</h1>{seats.length > 0 && <ExportLinks params={{ etudiant }} />}</div>
      <section className="panel"><h2>Identité</h2><Facts rows={[["Nom officiel", name.confirmed ? name.official_name : "Pas encore confirmé par l'étudiant"], ["E-mail", `${u.email} (${u.verified ? "confirmé" : "à confirmer"})`], ["Téléphone", u.phone], ["Ville", [u.city, u.country].filter(Boolean).join(", ")], ["Compte créé", day(u.created_at)], ["Compte", u.active ? "Actif" : "Désactivé"],
        ["Âge", !u.birth ? "Date de naissance non donnée" : u.minor ? "Moins de 18 ans" : "18 ans ou plus"], ["Accord parental", u.minor && (u.consent ? "Donné" : "Manquant")], ["Moyenne aux examens", u.average !== null && `${scoreText(u.average)} sur 100`]]} />
        {name.confirmed && id !== staff.id && <details><summary>Corriger le nom officiel</summary><ActionForm action={fixName.bind(null, id)} submit="Enregistrer le nom" confirm="Avez-vous vérifié ce nom sur un document ? L'étudiant sera prévenu."><NameFields name={name} /><Field label="Raison" name="reason" required maxLength={300} /><p className="meta">Un certificat déjà délivré garde son nom : il faut le révoquer, puis ouvrir un nouveau dossier.</p></ActionForm></details>}</section>
      <h2>Formations</h2>
      <DataTable label="Formations suivies" head={["Formation", "Inscription", "Progression", "Examen", "Essais", "État"]} empty="Aucune formation pour l'instant."
        rows={seats.map((r) => ({ key: r.id, cells: [<Link key="c" href={`/gestion/formations/${r.course_id}/resultats/${r.id}`}>{r.course}</Link>, <>{stamp(r.enrolled_at)}{r.completed_at && <small>Terminée le {stamp(r.completed_at)}</small>}</>, progressText(r), <ExamState key="x" r={r} />, r.attempts || "", <SeatState key="e" r={r} />] }))} />
      <h2>Notes</h2>
      <DataTable label="Notes" head={["Épreuve", "Formation", "Essai", "Rendue", "Note", "Résultat"]} empty="Aucune note pour l'instant."
        rows={papers.map((a) => ({ key: a.id, cells: [a.title, a.course, a.number, a.submitted_at ? stamp(a.submitted_at) : "", a.score === null ? "" : `${scoreText(a.score)} sur 100`, a.status === "graded" ? <Badge key="s" status={a.passed ? "verified" : "rejected"}>{a.passed ? "Réussi" : "Non réussi"}</Badge> : <Badge key="s" status={a.status === "submitted" ? "submitted" : "draft"}>{a.status === "submitted" ? "À corriger" : "En cours"}</Badge>] }))} />
      <h2>Certificats</h2>
      <DataTable label="Certificats" head={["Formation", "Nom", "Numéro", "État"]} empty="Aucun certificat pour l'instant."
        rows={certificates.map((c) => ({ key: c.id, cells: [can(staff, "certificates.view") ? <Link key="c" href={`/gestion/certificats/${c.id}`}>{c.course_title}</Link> : c.course_title, c.name, c.number ?? "", <Badge key="e" status={CERTIFICATE_STATES[c.status][0]}>{CERTIFICATE_STATES[c.status][1]}</Badge>] }))} />
      <Fold title="Historique"><History logs={logs} /></Fold></>
  );
}
