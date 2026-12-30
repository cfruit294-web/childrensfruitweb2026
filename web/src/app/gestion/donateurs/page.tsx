import type { Metadata } from "next";
import Link from "next/link";
import { Field, Select } from "@/components/dons/fields";
import { Filters, orderBy, sortHead } from "@/components/gestion/kit";
import { DataTable, day, PER_PAGE, pageOf, Pages, text, type Search } from "@/components/gestion/ui";
import { requirePermission } from "@/lib/auth";
import { one, q } from "@/lib/db";
import { DONOR_TYPES, type DonorType } from "@/lib/donation-labels";
import { formatMoney } from "@/lib/money";

export const metadata: Metadata = { title: "Donateurs" };
export default async function Page({ searchParams }: { searchParams: Promise<Search> }) {
  await requirePermission("donations.view");
  const p = await searchParams, page = pageOf(p), type = text(p, "type"), args = [text(p, "q").replace(/[\\%_]/g, "\\$&"), type === "organisations" || Object.hasOwn(DONOR_TYPES, type) ? type : ""];
  const where = "where ($1::text = '' or concat_ws(' ', o.name, o.email, o.phone, o.organization) ilike '%' || $1 || '%') and ($2::text = '' or o.type = $2 or ($2 = 'organisations' and o.type <> 'individual'))";
  const [rows, count] = await Promise.all([
    q<{ id: number; name: string; organization: string; type: DonorType; email: string; phone: string; n: number; last: string | null; account: boolean; sums: { c: string; a: number }[] | null }>(`select o.*, (select max(received_on)::text from donations d where d.donor_id = o.id and d.status = 'verified') as last, exists (select 1 from donations d where d.donor_id = o.id and d.user_id is not null) account, (select count(*)::int from donations d where d.donor_id = o.id and d.status = 'verified') n, (select json_agg(json_build_object('c', c, 'a', a)) from (select received_currency c, sum(received_amount)::bigint a from donations d where d.donor_id = o.id and d.status = 'verified' group by 1) t) sums from donors o ${where} order by ${orderBy(p, { nom: "name", dons: "n", dernier: "last" }, "id desc")} limit ${PER_PAGE} offset ${(page - 1) * PER_PAGE}`, args),
    one<{ n: number }>(`select count(*)::int n from donors o ${where}`, args),
  ]);
  return (
    <><h1>Donateurs et partenaires</h1>
      <Filters action="/gestion/donateurs"><Field label="Rechercher" name="q" type="search" defaultValue={text(p, "q")} /><Select label="Type" name="type" empty="Tous" options={[["organisations", "Toutes les organisations"], ...Object.entries(DONOR_TYPES)]} defaultValue={args[1]} /><button className="btn btn-outline btn-sm">Rechercher</button></Filters>
      <DataTable label="Donateurs" empty="Aucun donateur." head={sortHead("/gestion/donateurs", p, [["Nom", "nom"], "Type", "Contact", ["Dons vérifiés", "dons"], "Total vérifié", ["Dernier don", "dernier"], "Espace en ligne"])} rows={rows.map((d) => ({ key: d.id, cells: [<><Link href={`/gestion/donateurs/${d.id}`}>{d.name}</Link>{d.organization && <small>{d.organization}</small>}</>, DONOR_TYPES[d.type], <>{d.email}<small>{d.phone}</small></>, d.n, (d.sums ?? []).map((s) => formatMoney(s.a, s.c)).join(" + "), d.last && day(d.last), d.account ? "Compte rattaché" : "Pas de compte"] }))} />
      <Pages path="/gestion/donateurs" params={p} page={page} total={count!.n} /></>
  );
}
