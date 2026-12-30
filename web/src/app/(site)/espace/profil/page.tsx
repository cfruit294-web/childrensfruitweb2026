import { ActionForm } from "@/components/dons/action-form";
import { Field } from "@/components/dons/fields";
import { NewPassword } from "@/components/dons/passwords";
import { Security } from "@/components/espace/security";
import { requireUser } from "@/lib/auth";
import { changePassword, saveProfile } from "../../connexion/actions";

export default async function Page() {
  const u = await requireUser();
  return (
    <>
      <h1>Mon profil</h1>
      <div className="split top">
        <ActionForm action={saveProfile} submit="Enregistrer" className="panel form">
          <h2>Mes coordonnées</h2><p className="meta">Compte : {u.email}. Pour changer d&apos;adresse, contactez notre équipe.</p>
          <Field label="Nom complet" name="name" required maxLength={120} defaultValue={u.name} autoComplete="name" /><Field label="Téléphone" name="phone" type="tel" maxLength={30} defaultValue={u.phone} autoComplete="tel" />
          <Field label="Pays" name="country" maxLength={80} defaultValue={u.country} autoComplete="country-name" /><Field label="Ville" name="city" maxLength={80} defaultValue={u.city} autoComplete="address-level2" />
        </ActionForm>
        <ActionForm action={changePassword} submit="Changer le mot de passe" className="panel form" clear>
          <h2>Mot de passe</h2><Field label="Mot de passe actuel" name="current" type="password" required autoComplete="current-password" /><NewPassword />
        </ActionForm>
      </div>
      <Security user={u} />
    </>
  );
}
