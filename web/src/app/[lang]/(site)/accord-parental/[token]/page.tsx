import { speak } from "@/lib/lang";
import { getLang, getSay } from "@/lib/lang-server";
import type { Metadata } from "next";
import Link from "@/components/link";
import { ActionForm } from "@/components/dons/action-form";
import { sha256 } from "@/lib/auth";
import { findConsent } from "@/lib/learning";
import { formatDate, PHONE } from "@/lib/site";
import { replyConsent } from "../../formations/actions";

export async function generateMetadata(): Promise<Metadata> {
  const say = await getSay();
  return { title: say("Accord parental", "Parental consent"), robots: { index: false, follow: false }, referrer: "same-origin" };
}
/** Ouvrir le lien ne suffit pas : certaines messageries ouvrent seules les liens reçus. */
export default async function Page({ params }: { params: Promise<{ token: string }> }) {
  const lang = await getLang(), say = speak(lang);
  const { token } = await params, c = await findConsent(sha256(token)), closed = !c || (!c.granted_at && (c.expired || c.withdrawn_at));
  return (
    <div className="don section"><div className="container narrow-2"><h1>{say("Accord parental", "Parental consent")}</h1>
      {closed ? <p>{c?.withdrawn_at ? say("Cette demande est refusée ou remplacée par une autre.", "This request was refused or replaced by another one.") : say("Ce lien n'est plus valable.", "This link is no longer valid.")} {say("L'enfant peut envoyer une nouvelle demande depuis son espace. Une question ? Appelez le", "The child can send a new request from their account. Any questions? Call")} {PHONE}.</p>
        : c.withdrawn_at ? <p className="note note-warn">{say("Vous avez retiré votre accord le", "You withdrew your consent on")} {formatDate(c.withdrawn_at.toISOString(), lang)}. {say(`${c.student} n'a plus accès à ses formations.`, `${c.student} no longer has access to their courses.`)}</p>
        : c.granted_at ? <><p className="note note-ok">{say("Accord donné le", "Consent given on")} {formatDate(c.granted_at.toISOString(), lang)} {say("pour", "for")} {c.student}.</p><blockquote>{c.statement}</blockquote>
          <ActionForm action={replyConsent.bind(null, token, false)} submit={say("Retirer mon accord", "Withdraw my consent")} className="" button="btn btn-outline" confirm={say(`Retirer votre accord ? ${c.student} n'aura plus accès à ses formations.`, `Withdraw your consent? ${c.student} will no longer have access to their courses.`)} /></>
        : <><p>{say(`Bonjour ${c.guardian_name}, voici le texte que vous acceptez :`, `Hello ${c.guardian_name}, this is the text you are agreeing to:`)}</p><blockquote>{c.statement}</blockquote><p>{say("Lisez aussi notre", "Please also read our")} <Link href="/confidentialite">{say("politique de confidentialité", "privacy policy")}</Link>.</p>
          <p>{say("En acceptant, vous confirmez être son parent ou son tuteur légal.", "By accepting, you confirm that you are their parent or legal guardian.")}</p>
          <div className="actions"><ActionForm action={replyConsent.bind(null, token, true)} submit={say("Je donne mon accord", "I give my consent")} className="" button="btn btn-gold" /><ActionForm action={replyConsent.bind(null, token, false)} submit={say("Je refuse", "I refuse")} className="" button="btn btn-outline" /></div></>}
    </div></div>
  );
}
