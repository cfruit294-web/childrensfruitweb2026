import type { Metadata } from "next";
import Link from "next/link";
import { forgot } from "@/app/[lang]/(site)/connexion/actions";
import { ActionForm } from "@/components/dons/action-form";
import { Field } from "@/components/dons/fields";

export const metadata: Metadata = { title: "Mot de passe oublié" };
export default function Page() {
  return (
    <>
      <h1>Mot de passe oublié</h1><p>Vous recevrez un lien pour en choisir un nouveau.</p>
      <ActionForm action={forgot} submit="Recevoir un lien" className="form" once><Field label="E-mail de votre compte" name="email" type="email" required autoComplete="username" /></ActionForm>
      <p><Link href="/gestion/connexion">Revenir à la connexion</Link></p>
    </>
  );
}
