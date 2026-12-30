import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ActionForm } from "@/components/dons/action-form";
import { Field } from "@/components/dons/fields";
import { LoginShell } from "@/components/espace/login-shell";
import { getUser } from "@/lib/auth";
import { home, pendingLogin } from "@/lib/login";
import { loginCode } from "../actions";

export const metadata: Metadata = { title: "Double authentification", robots: { index: false } };
export default async function Page() {
  if (!(await pendingLogin())) { const user = await getUser(); redirect(user ? home(user) : "/connexion"); }
  return (
    <LoginShell title="Double authentification" intro="Ouvrez votre application d'authentification et recopiez le code affiché.">
      <ActionForm action={loginCode} submit="Vérifier" button="btn btn-gold"><Field label="Code" name="code" required maxLength={20} autoComplete="one-time-code" autoFocus hint="Téléphone perdu ? Écrivez un de vos codes de secours." /></ActionForm>
      <p><Link href="/connexion">Revenir à la connexion</Link></p>
    </LoginShell>
  );
}
