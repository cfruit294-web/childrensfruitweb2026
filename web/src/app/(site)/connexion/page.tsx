import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ActionForm } from "@/components/dons/action-form";
import { Field } from "@/components/dons/fields";
import { LoginShell } from "@/components/espace/login-shell";
import { getUser } from "@/lib/auth";
import { home, safeBack } from "@/lib/login";
import { login } from "./actions";

export const metadata: Metadata = { title: "Connexion", robots: { index: false } };

export default async function Page({ searchParams }: PageProps<"/connexion">) {
  const p = await searchParams, back = safeBack(p.retour);
  const user = await getUser();
  if (user) redirect(back || home(user));
  return (
    <LoginShell title="Mon espace" intro="Bénévoles, partenaires et équipe : connectez-vous ici.">
      <ActionForm action={login} submit="Me connecter" className="form" button="btn btn-gold">
        {back && <input type="hidden" name="retour" value={back} />}
        <Field label="E-mail" name="email" type="email" required autoComplete="username" />
        <Field label="Mot de passe" name="password" type="password" required autoComplete="current-password" />
      </ActionForm>
      <p><Link href="/connexion/oubli">Mot de passe oublié ?</Link></p>
      <p className="e-new">Pas encore de compte ? <Link href="/connexion/creer-un-compte?type=benevole">Devenir bénévole</Link> ou <Link href="/connexion/creer-un-compte?type=partenaire">devenir partenaire</Link></p>
    </LoginShell>
  );
}
