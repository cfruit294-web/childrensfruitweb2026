import { getSay } from "@/lib/lang-server";
import type { Metadata } from "next";
import { connection } from "next/server";
import { ActionForm } from "@/components/dons/action-form";
import { Field } from "@/components/dons/fields";
import { forgot } from "../actions";

export async function generateMetadata(): Promise<Metadata> {
  const say = await getSay();
  return { title: say("Mot de passe oublié", "Forgotten password"), robots: { index: false } };
}

export default async function Page() {
  const say = await getSay();
  await connection(); // page calculée à chaque visite : elle porte le code à usage unique de src/proxy.ts
  return (
    <div className="don section"><div className="container narrow-3">
      <h1>{say("Mot de passe oublié", "Forgotten password")}</h1>
      <ActionForm action={forgot} submit={say("Recevoir un lien", "Send me a link")} className="panel form" button="btn btn-gold" once><Field label={say("E-mail de votre compte", "E-mail address of your account")} name="email" type="email" required autoComplete="username" /></ActionForm>
    </div></div>
  );
}
