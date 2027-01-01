import { getSay, go } from "@/lib/lang-server";
import type { Metadata } from "next";
import Link from "@/components/link";
import { ActionForm } from "@/components/dons/action-form";
import { Field } from "@/components/dons/fields";
import { LoginShell } from "@/components/espace/login-shell";
import { getUser } from "@/lib/auth";
import { home, safeBack } from "@/lib/login";
import { login } from "./actions";

export async function generateMetadata(): Promise<Metadata> {
  const say = await getSay();
  return { title: say("Connexion", "Sign in"), robots: { index: false } };
}

export default async function Page({ searchParams }: PageProps<"/[lang]/connexion">) {
  const say = await getSay();
  const p = await searchParams, back = safeBack(p.retour);
  const user = await getUser();
  if (user) await go(back || home(user));
  return (
    <LoginShell title={say("Mon espace", "My account")} intro={say("Étudiants, bénévoles et partenaires : connectez-vous ici.", "Students, volunteers and partners: sign in here.")}>
      <ActionForm action={login} submit={say("Me connecter", "Sign in")} className="form" button="btn btn-gold">
        {back && <input type="hidden" name="retour" value={back} />}
        <Field label="E-mail" name="email" type="email" required autoComplete="username" />
        <Field label={say("Mot de passe", "Password")} name="password" type="password" required autoComplete="current-password" />
      </ActionForm>
      <p><Link href="/connexion/oubli">{say("Mot de passe oublié ?", "Forgotten your password?")}</Link></p>
      <p className="e-new">{say("Pas encore de compte ?", "No account yet?")} <Link href={`/connexion/creer-un-compte?type=etudiant${back.startsWith("/formations/") ? `&retour=${encodeURIComponent(back)}` : ""}`}>{say("Suivre une formation", "Take a course")}</Link>, <Link href="/connexion/creer-un-compte?type=benevole">{say("Devenir bénévole", "Become a volunteer")}</Link> {say("ou", "or")} <Link href="/connexion/creer-un-compte?type=partenaire">{say("devenir partenaire", "become a partner")}</Link></p>
    </LoginShell>
  );
}
