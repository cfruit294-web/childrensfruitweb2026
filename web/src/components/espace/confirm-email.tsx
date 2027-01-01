import { resendCode, verifyEmail } from "@/app/[lang]/(site)/connexion/actions";
import { ActionForm } from "@/components/dons/action-form";
import { Field } from "@/components/dons/fields";
import { codeSent } from "@/lib/login";
import { speak, type Lang } from "@/lib/learn-text";
import type { User } from "@/lib/permissions";

/** Saisie du code reçu par e-mail. N'annonce un envoi que s'il a réussi et si le code sert encore. */
export async function ConfirmEmail({ user, lang, back }: { user: Pick<User, "id" | "email">; lang: Lang; back?: string }) {
  const say = speak(lang);
  if (!(await codeSent(user.id))) return <><p className="note note-warn">{say(`Aucun code valable pour ${user.email}. Demandez-en un : il arrive tout de suite par e-mail.`, `There is no valid code for ${user.email}. Request one: it arrives by e-mail right away.`)}</p>
    <ActionForm action={resendCode} submit={say("Recevoir un code", "Send me a code")} lang={lang} className="" button="btn btn-gold" /></>;
  return <><p>{say(`Un code à 6 chiffres a été envoyé à ${user.email}.`, `A 6-digit code was sent to ${user.email}.`)}</p>
    <ActionForm action={verifyEmail} submit={say("Confirmer mon e-mail", "Confirm my e-mail")} lang={lang} button="btn btn-gold">{back && <input type="hidden" name="retour" value={back} />}<Field label={say("Code reçu par e-mail", "Code received by e-mail")} name="code" required maxLength={10} inputMode="numeric" autoComplete="one-time-code" hint={say("Regardez aussi dans les indésirables.", "Check your spam folder too.")} /></ActionForm>
    <ActionForm action={resendCode} submit={say("Envoyer un nouveau code", "Send a new code")} lang={lang} className="" button="btn btn-outline btn-sm" /></>;
}
