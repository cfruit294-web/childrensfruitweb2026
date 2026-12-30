import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ActionForm } from "@/components/dons/action-form";
import { Field } from "@/components/dons/fields";
import { NewPassword } from "@/components/dons/passwords";
import { hasDb, one } from "@/lib/db";
import { install } from "../connexion/actions";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Installation", robots: { index: false } };

/** N'existe plus dès qu'un super administrateur est créé. */
export default async function Page() {
  if (!process.env.SETUP_TOKEN || !hasDb() || (await one("select 1 from users where role = 'super_admin'"))) notFound();
  return (
    <div className="don section"><div className="container narrow-2">
      <h1>Créer le super administrateur</h1>
      <p>Ce compte a tous les droits. Le code d&apos;installation est la valeur <code>SETUP_TOKEN</code> des réglages du serveur.</p>
      <ActionForm action={install} submit="Créer le compte" className="panel form">
        <Field label="Code d'installation" name="code" required autoComplete="off" />
        <div className="two"><Field label="Nom complet" name="name" required maxLength={120} autoComplete="name" /><Field label="E-mail" name="email" type="email" required maxLength={150} autoComplete="username" /></div>
        <NewPassword />
      </ActionForm>
    </div></div>
  );
}
