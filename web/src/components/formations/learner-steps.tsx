import { getLang } from "@/lib/lang-server";
import { resendCode, verifyEmail } from "@/app/[lang]/(site)/connexion/actions";
import { requestConsent, saveBirth } from "@/app/[lang]/(site)/formations/actions";
import { ActionForm } from "@/components/dons/action-form";
import { entries, Field, Select } from "@/components/dons/fields";
import { getLearner, RELATIONS } from "@/lib/learning";
import { mailReady } from "@/lib/notify";
import { speak, type Lang } from "@/lib/learn-text";
import type { User } from "@/lib/permissions";
import { PHONE, WHATSAPP_CONTACT } from "@/lib/site";

/** Ce qu'il reste à faire avant de pouvoir s'inscrire. Rien si tout est prêt. */
export async function LearnerSteps({ user, back, lang: asked }: { user: User; back: string; lang?: Lang }) {
  const lang = asked ?? (await getLang()), me = await getLearner(user.id), say = speak(lang);
  if (me.ready) return null;
  const contact = <p className="meta">{say("Besoin d'aide ? Appelez le", "Need help? Call")} {PHONE} {say("ou", "or")} <a href={`https://wa.me/${WHATSAPP_CONTACT}`} target="_blank" rel="noopener noreferrer">{say("écrivez-nous par WhatsApp", "write to us on WhatsApp")}</a>.</p>;
  if (!user.verified) return (
    <section className="panel"><h2>{say("Confirmez votre e-mail", "Confirm your e-mail")}</h2>
      {mailReady() ? <><p>{say("Un code à 6 chiffres a été envoyé à", "A 6-digit code was sent to")} {user.email}.</p>
        <ActionForm action={verifyEmail} submit={say("Confirmer mon e-mail", "Confirm my e-mail")} lang={lang} button="btn btn-gold"><input type="hidden" name="retour" value={back} /><Field label={say("Code reçu par e-mail", "Code received by e-mail")} name="code" required maxLength={10} inputMode="numeric" autoComplete="one-time-code" hint={say("Regardez aussi dans les indésirables.", "Check your spam folder too.")} /></ActionForm>
        <ActionForm action={resendCode} submit={say("Envoyer un nouveau code", "Send a new code")} lang={lang} className="" button="btn btn-outline btn-sm" /></>
        : <p>{say("L'envoi d'e-mails n'est pas encore activé : notre équipe confirmera votre adresse.", "E-mail sending is not active yet: our team will confirm your address.")}</p>}{contact}</section>
  );
  if (!me.birth) return (
    <section className="panel"><h2>{say("Votre date de naissance", "Your date of birth")}</h2><p>{say("Les formations sont ouvertes à partir de 10 ans. Avant 18 ans, un parent ou tuteur doit donner son accord.", "Courses are open from the age of 10. Under 18, a parent or guardian must give consent.")}</p>
      <ActionForm action={saveBirth} submit={say("Enregistrer", "Save")} lang={lang} button="btn btn-gold"><Field label={say("Date de naissance", "Date of birth")} name="birth_date" type="date" required autoComplete="bday" hint={say("Vérifiez bien : vous ne pourrez pas la changer vous-même ensuite.", "Check it carefully: you will not be able to change it yourself later.")} /></ActionForm></section>
  );
  if (me.young) return <section className="panel"><h2>{say("Encore un peu de patience", "Not just yet")}</h2><p>{say("Les formations sont ouvertes à partir de 10 ans.", "Courses are open from the age of 10.")}</p>{contact}</section>;
  const form = <ActionForm action={requestConsent} submit={say("Envoyer la demande", "Send the request")} lang={lang} button="btn btn-gold"><div className="two">
    <Field label={say("Nom du parent ou tuteur", "Name of parent or guardian")} name="guardian_name" required maxLength={120} /><Select label={say("C'est", "This is")} name="relation" options={entries(RELATIONS).map(([k]) => [k, k === "parent" ? say("Mon père ou ma mère", "My father or mother") : say("Mon tuteur légal", "My legal guardian")] as const)} />
    <Field label={say("Son e-mail", "Their e-mail")} name="email" type="email" required maxLength={150} hint={say("Une adresse différente de la vôtre.", "An address different from yours.")} /><Field label={say("Son téléphone (facultatif)", "Their phone (optional)")} name="phone" type="tel" maxLength={30} /></div></ActionForm>;
  return (
    <section className="panel"><h2>{say("Accord d'un parent ou tuteur", "Consent of a parent or guardian")}</h2>
      {me.consent === "pending" ? <><p className="note note-warn">{say(`Demande envoyée à ${me.guardian}. Votre parent ou tuteur doit ouvrir le lien reçu et donner son accord.`, `Request sent to ${me.guardian}. Your parent or guardian must open the link received and give consent.`)}</p><details><summary>{say("Refaire la demande", "Send the request again")}</summary>{mailReady() && form}</details></>
        : <><p>{say("Vous avez moins de 18 ans. Un parent ou tuteur doit donner son accord : nous lui envoyons un lien par e-mail.", "You are under 18. A parent or guardian must give consent: we will send them a link by e-mail.")}</p>{mailReady() ? form : <p className="note note-warn">{say("L'envoi d'e-mails n'est pas encore activé. Contactez notre équipe.", "E-mail sending is not active yet. Please contact our team.")}</p>}</>}{contact}</section>
  );
}
