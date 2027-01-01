import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { loginAdmin } from "@/app/[lang]/(site)/connexion/actions";
import { ActionForm } from "@/components/dons/action-form";
import { Field } from "@/components/dons/fields";
import { getUser } from "@/lib/auth";
import { isStaff } from "@/lib/permissions";

export const metadata: Metadata = { title: "Connexion" };
/** Réservée à l'équipe. Les membres se connectent sur /connexion. */
export default async function Page() {
  const user = await getUser();
  if (user && isStaff(user)) redirect("/gestion");
  return (
    <>
      <h1>Connexion à l&apos;administration</h1><p>Réservé à l&apos;équipe Children&apos;s Fruit. Un code de votre téléphone est demandé en plus du mot de passe.</p>
      <ActionForm action={loginAdmin} submit="Me connecter" className="form">
        <Field label="E-mail" name="email" type="email" required autoComplete="username" autoFocus />
        <Field label="Mot de passe" name="password" type="password" required autoComplete="current-password" />
      </ActionForm>
      <p><Link href="/gestion/connexion/oubli">Mot de passe oublié ?</Link></p>
    </>
  );
}
