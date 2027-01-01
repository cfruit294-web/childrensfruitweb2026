import { getSay } from "@/lib/lang-server";
import { ActionForm } from "@/components/dons/action-form";
import { Field } from "@/components/dons/fields";
import { NewPassword } from "@/components/dons/passwords";
import { Security } from "@/components/espace/security";
import type { User } from "@/lib/permissions";
import { changePassword, saveProfile } from "@/app/[lang]/(site)/connexion/actions";

/** Coordonnées, mot de passe et double authentification : dans l'espace membre et dans la gestion. */
export async function Profile({ user: u }: { user: User }) {
  const say = await getSay();
  return (
    <>
      <h1>{say("Mon profil", "My profile")}</h1>
      <div className="split top">
        <ActionForm action={saveProfile} submit={say("Enregistrer", "Save")} className="panel form">
          <h2>{say("Mes coordonnées", "My details")}</h2><p className="meta">{say(`Compte : ${u.email}. Pour changer d'adresse, contactez notre équipe.`, `Account: ${u.email}. To change your address, contact our team.`)}</p>
          <Field label={say("Nom complet", "Full name")} name="name" required maxLength={120} defaultValue={u.name} autoComplete="name" /><Field label={say("Téléphone", "Phone")} name="phone" type="tel" maxLength={30} defaultValue={u.phone} autoComplete="tel" />
          <Field label={say("Pays", "Country")} name="country" maxLength={80} defaultValue={u.country} autoComplete="country-name" /><Field label={say("Ville", "City")} name="city" maxLength={80} defaultValue={u.city} autoComplete="address-level2" />
        </ActionForm>
        <ActionForm action={changePassword} submit={say("Changer le mot de passe", "Change password")} className="panel form" clear>
          <h2>{say("Mot de passe", "Password")}</h2><Field label={say("Mot de passe actuel", "Current password")} name="current" type="password" required autoComplete="current-password" /><NewPassword />
        </ActionForm>
      </div>
      <Security user={u} />
    </>
  );
}
