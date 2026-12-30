import { editMission } from "@/app/gestion/member-actions";
import { ActionForm } from "@/components/dons/action-form";
import { Area, Field } from "@/components/dons/fields";
import type { Mission } from "@/lib/missions";

export const MissionForm = ({ m, today }: { m?: Mission; today: string }) => (
  <ActionForm action={editMission.bind(null, m?.id ?? null)} submit={m ? "Enregistrer" : "Créer le brouillon"}>
    <Field label="Titre" name="title" required maxLength={120} defaultValue={m?.title} placeholder="Ex. : Préparer les décors du tournage" />
    <Area label="Ce qu'il faut faire" name="description" required maxLength={3000} rows={5} defaultValue={m?.description} />
    <div className="two">
      <Field label="À terminer au plus tard le" name="due_on" type="date" required min={m && m.due_on < today ? undefined : today} defaultValue={m?.due_on} /><Field label="Nombre de personnes" name="places" type="number" min={1} max={1000} required defaultValue={m?.places ?? 1} />
      <Field label="Domaine" name="category" maxLength={60} defaultValue={m?.category} placeholder="Tournage, enfants, prière…" /><Field label="Lieu" name="place" maxLength={120} defaultValue={m?.place} />
    </div>
    <Field label="Lien utile (vidéo, document…)" name="link" maxLength={300} defaultValue={m?.link} placeholder="https://…" />
  </ActionForm>
);
