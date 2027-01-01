import type { Metadata } from "next";
import { ActionForm } from "@/components/dons/action-form";
import { Badge, Check } from "@/components/dons/fields";
import { DataTable, stamp } from "@/components/gestion/ui";
import { requirePermission } from "@/lib/auth";
import { SLOT_TITLES } from "@/lib/certificate-types";
import { getSlots, SIGN_CONSENT } from "@/lib/certificates";
import { signSlot, unsignSlot } from "../actions";

export const metadata: Metadata = { title: "Signatures des certificats" };
export default async function Page() {
  const user = await requirePermission("certificates.view"), slots = await getSlots(), mine = slots.filter((s) => s.holder_id === user.id);
  return (
    <><h1>Signatures des certificats</h1><p>Trois signatures figurent sur chaque certificat. Chaque personne ajoute et autorise la sienne : personne ne peut le faire à sa place, et son image n&apos;est montrée qu&apos;à elle. L&apos;accord du Vice-président est un contrôle à part.</p>
      <DataTable label="Signatures" head={["Emplacement", "Personne", "Autorisation"]} empty="" rows={slots.map((s) => ({ key: s.slot, cells: [SLOT_TITLES[s.slot].fr, s.holder ?? "Personne. À choisir dans « Équipe et rôles ».", s.signature ? <><Badge status="verified">Autorisée</Badge><small>Depuis le {stamp(s.authorized_at!)}</small></> : <Badge key="b" status="pending">Pas encore</Badge>] }))} />
      {mine.map((s) => <section className="panel" key={s.slot}><h2>Ma signature : {SLOT_TITLES[s.slot].fr}</h2>
        {/* eslint-disable-next-line @next/next/no-img-element -- image privée : elle ne passe pas par l'optimiseur */}
        {s.signature && <><p><img className="cert-sign" src={`/gestion/certificats/signatures/image?emplacement=${s.slot}&v=${s.signature}`} alt="Ma signature actuelle" /></p><ActionForm action={unsignSlot.bind(null, s.slot)} submit="Retirer mon autorisation" className="" button="btn btn-orange btn-sm" confirm="Sans votre signature, aucun nouveau certificat ne pourra être délivré. Ceux déjà délivrés ne changent pas." /><h3>Remplacer l&apos;image</h3></>}
        <ActionForm action={signSlot.bind(null, s.slot)} submit={s.signature ? "Remplacer ma signature" : "Autoriser ma signature"} clear>
          <label>Photo ou image de ma signature, sur fond blanc ou transparent<input type="file" name="image" accept="image/png,image/jpeg" required /><small>PNG ou JPG, 4 Mo au maximum. Coupez l&apos;image au plus près du trait.</small></label><Check name="consent" required label={SIGN_CONSENT} /></ActionForm></section>)}
      {!mine.length && <p className="panel meta">Vous n&apos;avez pas de signature à ajouter.</p>}</>
  );
}
