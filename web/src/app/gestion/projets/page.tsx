import type { Metadata } from "next";
import Link from "next/link";
import { ActionForm } from "@/components/dons/action-form";
import { Area, Check, currencyOptions, Field, Select } from "@/components/dons/fields";
import { ProjectCard, PROJECT_STATES } from "@/components/gestion/project-card";
import { ProjectForm } from "@/components/gestion/project-form";
import { Fold, text, type Search } from "@/components/gestion/ui";
import { listProjects } from "@/lib/accounting";
import { requirePermission } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { getCurrencies } from "@/lib/settings";
import { budgets } from "@/lib/stats";
import { moveFund } from "../actions";

export const metadata: Metadata = { title: "Projets et fonds" };
export default async function Page({ searchParams }: { searchParams: Promise<Search> }) {
  const user = await requirePermission("books.view"), manage = can(user, "projects.manage"), asked = text(await searchParams, "etat"), state = Object.hasOwn(PROJECT_STATES, asked) ? asked : "";
  const [projects, money, currencies] = await Promise.all([listProjects(), budgets(), getCurrencies()]);
  const options = projects.filter((p) => p.status !== "closed").map((p) => [p.id, p.name] as const), shown = projects.filter((p) => !state || p.status === state);
  return (
    <><div className="a-welcome"><div><h1>Projets et fonds</h1><p>Chaque projet a son propre fonds. L&apos;argent réservé à un projet ne peut pas payer autre chose sans un transfert justifié.</p></div>
      <nav className="a-seg" aria-label="État des projets">{[["", "Tous"], ...Object.entries(PROJECT_STATES)].map(([k, label]) => <Link key={k} href={k ? `/gestion/projets?etat=${k}` : "/gestion/projets"} aria-current={state === k ? "true" : undefined}>{label} ({projects.filter((p) => !k || p.status === k).length})</Link>)}</nav></div>
      {manage && <div className="g-two"><Fold title="Créer un projet"><ProjectForm currencies={currencies} /></Fold>
        <Fold title="Transférer entre deux fonds"><ActionForm action={moveFund} submit="Demander le transfert" button="btn btn-orange btn-sm" clear><div className="two"><Select label="Fonds de départ" name="from_id" options={options} /><Select label="Fonds d'arrivée" name="to_id" options={options} /><Field label="Montant" name="amount" required inputMode="decimal" /><Select label="Devise" name="currency" options={currencyOptions(currencies)} /></div><Area label="Justification" name="reason" required maxLength={500} /><Check name="agree" label="Si le fonds de départ est réservé : l'accord nécessaire a été obtenu" /></ActionForm></Fold></div>}
      <h2 className="sr">Liste des projets</h2>
      {shown.length ? <div className="a-projects">{shown.map((p) => <ProjectCard key={p.id} b={money.find((b) => b.id === p.id)!} icon={p.icon} description={p.description} />)}</div> : <p className="panel meta">Aucun projet dans cet état.</p>}</>
  );
}
