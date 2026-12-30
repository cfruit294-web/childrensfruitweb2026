import type { Metadata } from "next";
import Link from "next/link";
import { ActionForm } from "@/components/dons/action-form";
import { Area, Badge, entries, Field, Select } from "@/components/dons/fields";
import { DataTable, day } from "@/components/gestion/ui";
import { today } from "@/lib/accounting";
import { requirePermission } from "@/lib/auth";
import { q } from "@/lib/db";
import { currentYear, listYears } from "@/lib/fiscal";
import { REPORT_KINDS, type MemberReport } from "@/lib/member-reports";
import { prepareReport } from "../member-actions";

export const metadata: Metadata = { title: "Rapports publiés" };
const STATES = { draft: "Brouillon", published: "Publié", withdrawn: "Retiré" } as const;
export default async function Page() {
  await requirePermission("reports.publish");
  const year = currentYear(await listYears());
  const list = await q<MemberReport>("select id, kind, title, date_from, date_to, status, published_at from published_reports order by id desc limit 100");
  return (
    <><h1>Rapports pour les membres</h1><p>Les chiffres sont calculés sur la période, à partir des comptes et des missions validées. Aucun nom de donateur n&apos;y figure. Vous relisez, puis vous demandez la publication : trois signatures sont nécessaires.</p>
      <section className="panel"><h2>Préparer un rapport</h2><ActionForm action={prepareReport} submit="Préparer le brouillon"><div className="two"><Select label="Type" name="kind" options={entries(REPORT_KINDS)} /><Field label="Titre" name="title" required maxLength={150} placeholder={`Rapport annuel, ${year.name}`} /><Field label="Du" name="date_from" type="date" required max={today()} defaultValue={year.starts_on} /><Field label="Au" name="date_to" type="date" required max={today()} defaultValue={today()} /></div><Area label="Votre message (facultatif)" name="message" rows={5} maxLength={5000} /><label>Document à joindre (facultatif)<input type="file" name="file" accept="application/pdf,image/jpeg,image/png" /></label></ActionForm></section>
      <DataTable label="Rapports" empty="Aucun rapport." head={["Titre", "Type", "Période", "État"]} rows={list.map((r) => ({ key: r.id, cells: [<Link key="t" href={`/espace/rapports/${r.id}`}>{r.title}</Link>, REPORT_KINDS[r.kind], `${day(r.date_from)} au ${day(r.date_to)}`, <Badge key="b" status={r.status === "published" ? "verified" : r.status === "withdrawn" ? "cancelled" : "draft"}>{STATES[r.status]}</Badge>] }))} /></>
  );
}
