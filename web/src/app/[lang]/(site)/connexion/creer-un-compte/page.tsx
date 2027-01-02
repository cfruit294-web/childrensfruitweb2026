import { getSay } from "@/lib/lang-server";
import type { Metadata } from "next";
import Link from "@/components/link";
import { ActionForm } from "@/components/dons/action-form";
import { Area, Field } from "@/components/dons/fields";
import { NewPassword } from "@/components/dons/passwords";
import { Kind } from "@/components/espace/kind";
import { LoginShell } from "@/components/espace/login-shell";
import { safeBack } from "@/lib/login";
import { register } from "../actions";

export async function generateMetadata(): Promise<Metadata> {
  const say = await getSay();
  return { title: say("Créer un compte", "Create an account"), robots: { index: false } };
}

export default async function Page({ searchParams }: PageProps<"/[lang]/connexion/creer-un-compte">) {
  const say = await getSay();
  const p = await searchParams, partner = p.type === "partenaire", student = p.type === "etudiant", back = student ? safeBack(p.retour) : "";
  return (
    <LoginShell title={say("Créer mon compte", "Create my account")} intro={student ? say("Un compte gratuit pour suivre nos formations et garder votre progression.", "A free account to take our courses and keep your progress.") : say("Vous confirmez votre e-mail, notre équipe valide votre compte, puis votre espace s'ouvre.", "You confirm your e-mail, our team approves your account, then your member area opens.")}>
      <ActionForm action={register} submit={say("Créer mon compte", "Create my account")} className="form" button="btn btn-gold">
        {student ? <><input type="hidden" name="kind" value="student" />{back && <input type="hidden" name="retour" value={back} />}</> : <Kind key={partner ? "partner" : "volunteer"} partner={partner} />}
        <div className="two">
          <Field label={say("Nom complet", "Full name")} name="name" required maxLength={120} autoComplete="name" />
          <Field label="E-mail" name="email" type="email" required maxLength={150} autoComplete="username" />
          {student && <Field label={say("Date de naissance", "Date of birth")} name="birth_date" type="date" required autoComplete="bday" hint={say("À partir de 10 ans. Avant 18 ans, un parent ou tuteur devra donner son accord.", "From the age of 10. Under 18, a parent or guardian must give consent.")} />}
          <Field label={student ? say("Téléphone (facultatif)", "Phone (optional)") : say("Téléphone", "Phone")} name="phone" type="tel" required={!student} maxLength={30} autoComplete="tel" placeholder="+225 …" />
          <Field label={say("Ville (facultatif)", "City (optional)")} name="city" maxLength={80} autoComplete="address-level2" />
        </div>
        {!student && <Area label={say("Présentez-vous en quelques mots (facultatif)", "Introduce yourself in a few words (optional)")} name="about" maxLength={600} placeholder={say("Vos talents, votre disponibilité, votre église…", "Your talents, your availability, your church…")} />}
        <NewPassword />
      </ActionForm>
      <p><Link href={back ? `/connexion?retour=${encodeURIComponent(back)}` : "/connexion"}>{say("J'ai déjà un compte", "I already have an account")}</Link></p>
      <p className="e-new">{student ? <Link href="/connexion/creer-un-compte">{say("Devenir bénévole ou partenaire", "Become a volunteer or partner")}</Link> : <Link href="/connexion/creer-un-compte?type=etudiant">{say("Suivre une formation", "Take a course")}</Link>}</p>
    </LoginShell>
  );
}
