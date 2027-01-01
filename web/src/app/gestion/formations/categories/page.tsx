import type { Metadata } from "next";
import Link from "next/link";
import { ActionForm } from "@/components/dons/action-form";
import { Field } from "@/components/dons/fields";
import { DataTable } from "@/components/gestion/ui";
import { requirePermission } from "@/lib/auth";
import { getCategories } from "@/lib/courses";
import { plural } from "@/lib/video";
import { editCategory, removeCategory } from "../actions";

export const metadata: Metadata = { title: "Catégories de formation" };
export default async function Page() {
  await requirePermission("courses.manage");
  const list = await getCategories();
  return (
    <><p><Link href="/gestion/formations">← Formations</Link></p><h1>Catégories de formation</h1>
      <section className="panel"><h2>Ajouter une catégorie</h2><ActionForm action={editCategory.bind(null, null)} submit="Ajouter" clear><Field label="Nom" name="name" required maxLength={60} /></ActionForm></section>
      <DataTable label="Catégories" head={["Catégorie", "Formations", ""]} empty="Aucune catégorie pour l'instant."
        rows={list.map((c) => ({ key: c.id, cells: [c.name, plural(c.courses, "formation"), <details key="m"><summary>Modifier</summary>
          <ActionForm action={editCategory.bind(null, c.id)} submit="Renommer" button="btn btn-green btn-sm"><Field label="Nouveau nom" name="name" required maxLength={60} defaultValue={c.name} /></ActionForm>
          {c.courses === 0 && <ActionForm action={removeCategory.bind(null, c.id)} submit="Supprimer" className="" button="btn btn-outline btn-sm" confirm={`Supprimer la catégorie « ${c.name} » ?`} />}</details>] }))} /></>
  );
}
