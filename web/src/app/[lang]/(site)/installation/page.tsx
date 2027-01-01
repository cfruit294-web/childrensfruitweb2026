import { getSay } from "@/lib/lang-server";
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
  const say = await getSay();
  if (!process.env.SETUP_TOKEN || !hasDb() || (await one("select 1 from users where role = 'super_admin'"))) notFound();
  return (
    <div className="don section"><div className="container narrow-2">
      <h1>{say("Créer le super administrateur", "Create the super administrator")}</h1>
      <p>{say("Ce compte a tous les droits. Le code d'installation est la valeur", "This account has every right. The setup code is the value of")} <code>SETUP_TOKEN</code> {say("des réglages du serveur.", "in the server settings.")}</p>
      <ActionForm action={install} submit={say("Créer le compte", "Create the account")} className="panel form">
        <Field label={say("Code d'installation", "Setup code")} name="code" required autoComplete="off" />
        <div className="two"><Field label={say("Nom complet", "Full name")} name="name" required maxLength={120} autoComplete="name" /><Field label="E-mail" name="email" type="email" required maxLength={150} autoComplete="username" /></div>
        <NewPassword />
      </ActionForm>
    </div></div>
  );
}
