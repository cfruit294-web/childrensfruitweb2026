import type { Metadata } from "next";
import { ActionForm } from "@/components/dons/action-form";
import { Field } from "@/components/dons/fields";
import { forgot } from "../actions";

export const metadata: Metadata = { title: "Mot de passe oublié", robots: { index: false } };

export default function Page() {
  return (
    <div className="don section"><div className="container narrow-3">
      <h1>Mot de passe oublié</h1>
      <ActionForm action={forgot} submit="Recevoir un lien" className="panel form" button="btn btn-gold" once><Field label="E-mail de votre compte" name="email" type="email" required autoComplete="username" /></ActionForm>
    </div></div>
  );
}
