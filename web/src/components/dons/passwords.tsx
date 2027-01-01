"use client";

import { useSay } from "@/components/lang";
import { Field } from "@/components/dons/fields";

export function NewPassword() {
  const say = useSay();
  return <div className="two">
    <Field label={say("Nouveau mot de passe", "New password")} name="password" type="password" required minLength={10} autoComplete="new-password" hint={say("10 caractères au moins.", "At least 10 characters.")} />
    <Field label={say("Confirmez le mot de passe", "Confirm the password")} name="again" type="password" required minLength={10} autoComplete="new-password" />
  </div>;
}
