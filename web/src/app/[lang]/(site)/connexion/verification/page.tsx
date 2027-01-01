import { getSay, go } from "@/lib/lang-server";
import type { Metadata } from "next";
import Link from "@/components/link";
import { ActionForm } from "@/components/dons/action-form";
import { Field } from "@/components/dons/fields";
import { LoginShell } from "@/components/espace/login-shell";
import { getUser } from "@/lib/auth";
import { home, pendingLogin } from "@/lib/login";
import { loginCode } from "../actions";

export async function generateMetadata(): Promise<Metadata> {
  const say = await getSay();
  return { title: say("Double authentification", "Two-step verification"), robots: { index: false } };
}
export default async function Page() {
  const say = await getSay();
  if (!(await pendingLogin())) { const user = await getUser(); await go(user ? home(user) : "/connexion"); }
  return (
    <LoginShell title={say("Double authentification", "Two-step verification")} intro={say("Ouvrez votre application d'authentification et recopiez le code affiché.", "Open your authenticator app and enter the code shown.")}>
      <ActionForm action={loginCode} submit={say("Vérifier", "Verify")} button="btn btn-gold"><Field label="Code" name="code" required maxLength={20} autoComplete="one-time-code" autoFocus hint={say("Téléphone perdu ? Écrivez un de vos codes de secours.", "Lost your phone? Enter one of your backup codes.")} /></ActionForm>
      <p><Link href="/connexion">{say("Revenir à la connexion", "Back to sign in")}</Link></p>
    </LoginShell>
  );
}
