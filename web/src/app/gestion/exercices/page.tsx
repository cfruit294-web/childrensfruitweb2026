import type { Metadata } from "next";
import Link from "next/link";
import { ActionForm } from "@/components/dons/action-form";
import { Badge, Field } from "@/components/dons/fields";
import { Fold } from "@/components/gestion/ui";
import { today } from "@/lib/accounting";
import { requirePermission } from "@/lib/auth";
import { one } from "@/lib/db";
import { currentYear, listYears, type Year } from "@/lib/fiscal";
import { can } from "@/lib/permissions";
import { formatDate } from "@/lib/site";
import { closeYear, importBook, saveYear } from "../actions";

export const metadata: Metadata = { title: "Exercices et bilan" };
const YearForm = ({ y, next }: { y?: Year; next?: Pick<Year, "name" | "starts_on" | "ends_on"> }) => (
  <ActionForm action={saveYear.bind(null, y?.id ?? null)} submit={y ? "Enregistrer les dates" : "Définir cet exercice"} button="btn btn-green btn-sm" clear={!y}><div className="two"><Field label="Nom" name="name" required maxLength={60} defaultValue={(y ?? next)?.name} /><Field label="Premier jour" name="starts_on" type="date" required defaultValue={(y ?? next)?.starts_on} hint="Le premier jour d'un mois" /><Field label="Dernier jour" name="ends_on" type="date" required defaultValue={(y ?? next)?.ends_on} hint="Le dernier jour d'un mois" /></div></ActionForm>
);
/** Douze mois après le dernier exercice défini. */
function nextYear(last: Year | undefined) {
  const start = last ? new Date(Date.parse(last.ends_on) + 86_400_000) : new Date(`${today().slice(0, 4)}-01-01T00:00:00Z`), end = new Date(start);
  end.setUTCMonth(end.getUTCMonth() + 12, 0);
  const a = start.getUTCFullYear(), b = end.getUTCFullYear();
  return { name: `Exercice ${a === b ? a : `${a}-${b}`}`, starts_on: start.toISOString().slice(0, 10), ends_on: end.toISOString().slice(0, 10) };
}
export default async function Page() {
  const user = await requirePermission("books.view"), years = await listYears(), now = currentYear(years), write = can(user, "books.write"), manage = can(user, "years.manage");
  const wait = await one<Record<"signatures" | "proofs" | "unpaid", number>>("select (select count(*) from approvals where status in ('prepared','submitted','confirmed'))::int signatures, (select count(*) from donations where status = 'proof_submitted')::int proofs, (select count(*) from expenses where status = 'approved')::int unpaid");
  const open = [wait!.signatures && `${wait!.signatures} opération(s) en attente de signature`, wait!.proofs && `${wait!.proofs} preuve(s) de don à vérifier`, wait!.unpaid && `${wait!.unpaid} dépense(s) approuvée(s) à payer`].filter(Boolean);
  const list = now.id ? years : [now, ...years];
  return (
    <><h1>Exercices et bilan</h1><p>Un exercice est l&apos;année comptable de l&apos;organisation. Tous les rapports s&apos;affichent par exercice.</p>
      {!now.id && <p className="note note-warn">Aucun exercice n&apos;est défini pour aujourd&apos;hui. En attendant, les rapports suivent l&apos;année civile.{manage ? " Définissez l'exercice ci-dessous pour pouvoir le clôturer et travailler dans Excel." : " Le responsable comptable ou le super administrateur peut le définir."}</p>}
      {manage && <Fold title="Définir un exercice" open={!years.length}><YearForm key={years.length} next={nextYear(years[0])} /></Fold>}
      {list.map((y) => { const over = y.ends_on < today(), report = (type: string) => `/gestion/rapports?type=${type}&exercice=${y.id}`, file = (what: string) => `/gestion/exercices/${y.id}/export?quoi=${what}`; return (
        <section key={y.id} className="panel"><div className="head"><h2>{y.name}</h2><Badge status={y.status === "closed" ? "cancelled" : over ? "pending" : "verified"}>{y.status === "closed" ? "Clôturé" : over ? "Terminé, à clôturer" : y.id ? "Ouvert" : "Pas encore défini"}</Badge></div>
          <p className="meta">Du {formatDate(y.starts_on)} au {formatDate(y.ends_on)}{y.closed_at && `. Clôturé par ${y.closer}`}</p>
          <h3>Voir et exporter</h3>
          <p className="actions"><Link className="btn btn-outline btn-sm" href={report("bilan")}>Bilan</Link><Link className="btn btn-outline btn-sm" href={report("balance")}>Balance annuelle</Link><Link className="btn btn-outline btn-sm" href={report("resultat")}>Compte de résultat</Link><Link className="btn btn-outline btn-sm" href={report("grand-livre")}>Grand livre</Link></p>
          <p className="actions"><a className="btn btn-green btn-sm" href={file("dossier")}>Dossier annuel (Excel)</a><a className="btn btn-green btn-sm" href={file("pdf")}>Dossier annuel (PDF)</a></p>
          {write && y.id > 0 && y.status === "open" && <><h3>Travailler dans Excel</h3><ol className="history"><li>Téléchargez le fichier de travail. <a href={file("travail")}>Télécharger</a></li><li>Ajoutez ou corrigez des écritures dans Excel. Le mode d&apos;emploi est dans la première feuille.</li><li>Importez le fichier ici. Les comptes, le bilan et les rapports changent seuls après les trois signatures.</li></ol>
            <ActionForm action={importBook.bind(null, y.id)} submit="Contrôler et demander l'import" button="btn btn-orange btn-sm" clear><label>Fichier Excel complété<input type="file" name="file" required accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" /><small>4 Mo au maximum. S&apos;il y a une erreur, rien n&apos;est importé et la ligne à corriger est indiquée.</small></label></ActionForm></>}
          {manage && y.id > 0 && y.status === "open" && <details><summary>Changer le nom ou les dates</summary><YearForm y={y} /></details>}
          {write && y.id > 0 && y.status === "open" && over && <details><summary>Clôturer cet exercice</summary><p>Après la clôture, aucune écriture ne peut plus entrer dans ces mois. Le résultat est reporté seul dans le bilan de l&apos;exercice suivant.</p>{open.length > 0 && <p className="note note-warn">À vérifier avant : {open.join(", ")}.</p>}<ActionForm action={closeYear.bind(null, y.id, true)} submit="Demander la clôture" className="" button="btn btn-orange btn-sm" confirm={`Demander la clôture de « ${y.name} » ?`} /></details>}
          {can(user, "settings.manage") && y.status === "closed" && <details><summary>Rouvrir cet exercice</summary><ActionForm action={closeYear.bind(null, y.id, false)} submit="Demander la réouverture de l'exercice" button="btn btn-orange btn-sm"><Field label="Motif" name="reason" required maxLength={500} /></ActionForm></details>}
        </section>); })}</>
  );
}
