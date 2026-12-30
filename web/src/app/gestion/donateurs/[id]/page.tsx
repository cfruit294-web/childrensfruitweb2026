import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionForm } from "@/components/dons/action-form";
import { Area, Badge, entries, Field, Money, Select } from "@/components/dons/fields";
import { DataTable, day } from "@/components/gestion/ui";
import { requirePermission } from "@/lib/auth";
import { one, q } from "@/lib/db";
import { DONOR_TYPES, STATUSES } from "@/lib/donation-labels";
import { DONATION_SQL, type Donation } from "@/lib/donations";
import { can } from "@/lib/permissions";
import { inviteDonor, saveDonor } from "../../actions";

export const metadata: Metadata = { title: "Donateur" };
type Donor = Record<"name" | "email" | "organization" | "type" | "phone" | "country" | "city" | "notes", string> & { id: number; created_at: Date; account: number | null };
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const user = await requirePermission("donations.view"), { id } = await params;
  const d = /^\d{1,12}$/.test(id) ? await one<Donor>("select o.*, (select max(user_id) from donations x where x.donor_id = o.id) account from donors o where o.id = $1", [Number(id)]) : undefined;
  if (!d) notFound();
  const gifts = await q<Donation>(`${DONATION_SQL} where d.donor_id = $1 order by d.id desc`, [d.id]);
  return (
    <><p><Link href="/gestion/donateurs">← Tous les donateurs</Link></p><h1>{d.name}</h1>
      <DataTable label="Contributions" empty="Aucune contribution." head={["Référence", "Montant", "Projet", "État", "Date"]} rows={gifts.map((g) => ({ key: g.id, cells: [<Link key="r" href={`/gestion/dons/${g.id}`}>{g.ref}</Link>, <Money key="m" value={g.received_amount ?? g.amount} currency={g.received_currency ?? g.currency} />, g.project, <Badge key="b" status={g.status}>{STATUSES[g.status]}</Badge>, day(g.received_on ?? g.created_at)] }))} />
      {can(user, "donations.manage") && <div className="g-two">
        <section className="panel"><h2>Fiche</h2><ActionForm action={saveDonor.bind(null, d.id)} submit="Enregistrer"><div className="two">
          <Field label="Nom" name="name" required defaultValue={d.name} /><Select label="Type" name="type" options={entries(DONOR_TYPES)} defaultValue={d.type} />
          <Field label="Organisation" name="organization" defaultValue={d.organization} /><Field label="E-mail" name="email" type="email" defaultValue={d.email} />
          <Field label="Téléphone" name="phone" defaultValue={d.phone} /><Field label="Pays" name="country" defaultValue={d.country} /><Field label="Ville" name="city" defaultValue={d.city} />
        </div><Area label="Notes internes" name="notes" defaultValue={d.notes} /></ActionForm></section>
        <section className="panel"><h2>Espace partenaire</h2>{d.account ? <p>Un compte est déjà rattaché à ses dons.</p> : <><p>L&apos;invitation crée un compte et y rattache ses dons. Remettez le lien seulement à cette personne.</p><ActionForm action={inviteDonor.bind(null, d.id)} submit="Créer le lien d'invitation" className="form" button="btn btn-gold btn-sm" /></>}</section>
      </div>}</>
  );
}
