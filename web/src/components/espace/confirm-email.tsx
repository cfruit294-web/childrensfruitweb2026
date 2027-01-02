import { changeEmail, resendCode, verifyEmail } from "@/app/[lang]/(site)/connexion/actions";
import { ActionForm } from "@/components/dons/action-form";
import { Field } from "@/components/dons/fields";
import { codeSent } from "@/lib/login";
import { speak, type Lang } from "@/lib/learn-text";
import type { User } from "@/lib/permissions";

/** Saisie du code reçu par e-mail. N'annonce un envoi que s'il a réussi et si le code sert encore. */
export async function ConfirmEmail({ user, lang, back }: { user: Pick<User, "id" | "email">; lang: Lang; back?: string }) {
  const say = speak(lang);
  const other = <details><summary>{say("Adresse fausse, ou boîte mail inaccessible ?", "Wrong address, or no access to this mailbox?")}</summary>
    <ActionForm action={changeEmail} submit={say("Changer d'adresse et recevoir un code", "Change address and get a code")} lang={lang} button="btn btn-outline btn-sm"><Field label={say("Votre autre adresse e-mail", "Your other e-mail address")} name="email" type="email" required maxLength={150} autoComplete="email" hint={say("Elle remplacera l'adresse de votre compte.", "It will replace the address of your account.")} /></ActionForm>
    <p>{say("Votre téléphone n'est pas à côté de vous ? Revenez plus tard : en vous reconnectant, vous recevrez un nouveau code. Votre compte est gardé.", "Is your phone not with you? Come back later: when you sign in again, you will get a new code. Your account is kept.")}</p></details>;
  if (!(await codeSent(user.id))) return <div className="e-confirm"><p className="note note-warn">{say(`Aucun code valable pour ${user.email}. Demandez-en un : il arrive tout de suite par e-mail.`, `There is no valid code for ${user.email}. Request one: it arrives by e-mail right away.`)}</p>
    <ActionForm action={resendCode} submit={say("Recevoir un code", "Send me a code")} lang={lang} className="" button="btn btn-gold" />{other}</div>;
  return <div className="e-confirm"><p>{say(`Un code à 6 chiffres a été envoyé à ${user.email}.`, `A 6-digit code was sent to ${user.email}.`)}</p>
    <ActionForm action={verifyEmail} submit={say("Confirmer mon e-mail", "Confirm my e-mail")} lang={lang} button="btn btn-gold">{back && <input type="hidden" name="retour" value={back} />}<Field label={say("Code reçu par e-mail", "Code received by e-mail")} name="code" required maxLength={10} inputMode="numeric" autoComplete="one-time-code" hint={say("Regardez aussi dans les indésirables.", "Check your spam folder too.")} /></ActionForm>
    <ActionForm action={resendCode} submit={say("Envoyer un nouveau code", "Send a new code")} lang={lang} className="" button="btn btn-outline btn-sm" />{other}</div>;
}
