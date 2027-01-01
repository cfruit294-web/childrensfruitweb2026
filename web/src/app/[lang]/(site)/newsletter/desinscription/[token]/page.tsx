import { getSay } from "@/lib/lang-server";
import type { Metadata } from "next";
import Link from "@/components/link";
import { ActionForm } from "@/components/dons/action-form";
import { one } from "@/lib/db";
import { readLeave } from "@/lib/newsletter";
import { leaveNewsletter } from "../../actions";

export async function generateMetadata(): Promise<Metadata> {
  const say = await getSay();
  return { title: say("Désinscription de la newsletter", "Unsubscribe from the newsletter"), robots: { index: false, follow: false }, referrer: "same-origin" };
}

/** Ouvrir le lien ne suffit pas : certaines messageries ouvrent seules les liens reçus. */
export default async function Page({ params }: PageProps<"/[lang]/newsletter/desinscription/[token]">) {
  const say = await getSay();
  const { token } = await params, id = readLeave(token);
  const s = id && (await one<{ email: string; unsubscribed_at: Date | null }>("select email, unsubscribed_at from subscribers where id = $1", [id]));
  return (
    <div className="don section"><div className="container narrow-2">
      <h1>Newsletter</h1>
      {!s ? <p>{say("Ce lien n'est pas valable, ou l'adresse a déjà été supprimée.", "This link is not valid, or the address has already been deleted.")} <Link href="/">{say("Retour à l'accueil", "Back to home")}</Link></p>
        : s.unsubscribed_at ? <p>{say(`L'adresse ${s.email} n'est plus inscrite.`, `The address ${s.email} is no longer subscribed.`)} <Link href="/">{say("Retour à l'accueil", "Back to home")}</Link></p>
        : <><p>{say("Adresse inscrite :", "Subscribed address:")} <strong>{s.email}</strong></p><ActionForm action={leaveNewsletter.bind(null, token)} submit={say("Me désinscrire", "Unsubscribe")} className="" button="btn btn-gold" once /></>}
    </div></div>
  );
}
