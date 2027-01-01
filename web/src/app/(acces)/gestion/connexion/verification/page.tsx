import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { loginCode } from "@/app/[lang]/(site)/connexion/actions";
import { ActionForm } from "@/components/dons/action-form";
import { Field } from "@/components/dons/fields";
import { pendingLogin } from "@/lib/login";

export const metadata: Metadata = { title: "Double authentification" };
export default async function Page() {
  if (!(await pendingLogin())) redirect("/gestion/connexion");
  return (
    <>
      <h1>Double authentification</h1><p>Ouvrez votre application d&apos;authentification et recopiez le code affiché.</p>
      <ActionForm action={loginCode} submit="Vérifier"><Field label="Code" name="code" required maxLength={20} autoComplete="one-time-code" autoFocus hint="Téléphone perdu ? Écrivez un de vos codes de secours." /></ActionForm>
      <p><Link href="/gestion/connexion">Revenir à la connexion</Link></p>
    </>
  );
}
