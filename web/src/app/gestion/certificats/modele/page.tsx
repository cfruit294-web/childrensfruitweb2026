import type { Metadata } from "next";
import { ActionForm } from "@/components/dons/action-form";
import { entries, Field, Select } from "@/components/dons/fields";
import { requirePermission } from "@/lib/auth";
import { COLORS } from "@/lib/certificate-types";
import { getSetting } from "@/lib/settings";
import { saveModel } from "../actions";

export const metadata: Metadata = { title: "Modèle du certificat" };
export default async function Page() {
  await requirePermission("settings.manage");
  const m = await getSetting("certificate");
  return (
    <><h1>Modèle du certificat</h1><p>Un certificat suit la langue de sa formation. Le logo, le nom, les dates, le numéro, les signatures et le code de vérification se placent tout seuls. Le nom de l&apos;organisation vient des Paramètres.</p>
      <p className="cert-links"><a className="btn btn-outline btn-sm" href="/gestion/certificats/modele/apercu?langue=fr" target="_blank" rel="noopener">Voir un exemple en français</a> <a className="btn btn-outline btn-sm" href="/gestion/certificats/modele/apercu?langue=en" target="_blank" rel="noopener">Voir un exemple en anglais</a></p>
      <ActionForm action={saveModel} submit="Enregistrer le modèle" className="panel form"><Select label="Couleurs" name="color" options={entries(COLORS)} defaultValue={m.color} />
        {(["fr", "en"] as const).map((l) => <fieldset key={l}><legend>{l === "fr" ? "Français" : "Anglais"}</legend><Field label="Titre" name={`${l}_title`} required maxLength={60} defaultValue={m[l].title} /><Field label="Phrase avant le nom" name={`${l}_intro`} required maxLength={100} defaultValue={m[l].intro} /><Field label="Phrase avant la formation" name={`${l}_body`} required maxLength={110} defaultValue={m[l].body} /></fieldset>)}</ActionForm></>
  );
}
