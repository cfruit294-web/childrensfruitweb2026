import { Field } from "@/components/dons/fields";

export const NewPassword = () => (
  <div className="two">
    <Field label="Nouveau mot de passe" name="password" type="password" required minLength={10} autoComplete="new-password" hint="10 caractères au moins." />
    <Field label="Confirmez le mot de passe" name="again" type="password" required minLength={10} autoComplete="new-password" />
  </div>
);
