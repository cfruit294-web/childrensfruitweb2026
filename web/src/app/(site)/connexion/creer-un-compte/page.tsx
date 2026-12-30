import type { Metadata } from "next";
import Link from "next/link";
import { ActionForm } from "@/components/dons/action-form";
import { Area, Field } from "@/components/dons/fields";
import { NewPassword } from "@/components/dons/passwords";
import { Kind } from "@/components/espace/kind";
import { LoginShell } from "@/components/espace/login-shell";
import { register } from "../actions";

export const metadata: Metadata = { title: "Créer un compte", robots: { index: false } };

export default async function Page({ searchParams }: PageProps<"/connexion/creer-un-compte">) {
  const partner = (await searchParams).type === "partenaire";
  return (
    <LoginShell title="Créer mon compte" intro="Vous confirmez votre e-mail, notre équipe valide votre compte, puis votre espace s'ouvre.">
      <ActionForm action={register} submit="Créer mon compte" className="form" button="btn btn-gold">
        <Kind partner={partner} />
        <div className="two">
          <Field label="Nom complet" name="name" required maxLength={120} autoComplete="name" />
          <Field label="E-mail" name="email" type="email" required maxLength={150} autoComplete="username" />
          <Field label="Téléphone" name="phone" type="tel" required maxLength={30} autoComplete="tel" placeholder="+225 …" />
          <Field label="Ville (facultatif)" name="city" maxLength={80} autoComplete="address-level2" />
        </div>
        <Area label="Présentez-vous en quelques mots (facultatif)" name="about" maxLength={600} placeholder="Vos talents, votre disponibilité, votre église…" />
        <NewPassword />
      </ActionForm>
      <p><Link href="/connexion">J&apos;ai déjà un compte</Link></p>
    </LoginShell>
  );
}
