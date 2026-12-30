import type { Metadata } from "next";
import Link from "next/link";
import { ActionForm } from "@/components/dons/action-form";
import { one } from "@/lib/db";
import { readLeave } from "@/lib/newsletter";
import { leaveNewsletter } from "../../actions";

export const metadata: Metadata = { title: "Désinscription de la newsletter", robots: { index: false, follow: false }, referrer: "same-origin" };

/** Ouvrir le lien ne suffit pas : certaines messageries ouvrent seules les liens reçus. */
export default async function Page({ params }: PageProps<"/newsletter/desinscription/[token]">) {
  const { token } = await params, id = readLeave(token);
  const s = id && (await one<{ email: string; unsubscribed_at: Date | null }>("select email, unsubscribed_at from subscribers where id = $1", [id]));
  return (
    <div className="don section"><div className="container narrow-2">
      <h1>Newsletter</h1>
      {!s ? <p>Ce lien n&apos;est pas valable, ou l&apos;adresse a déjà été supprimée. <Link href="/">Retour à l&apos;accueil</Link></p>
        : s.unsubscribed_at ? <p>L&apos;adresse {s.email} n&apos;est plus inscrite. <Link href="/">Retour à l&apos;accueil</Link></p>
        : <><p>Adresse inscrite : <strong>{s.email}</strong></p><ActionForm action={leaveNewsletter.bind(null, token)} submit="Me désinscrire" className="" button="btn btn-gold" once /></>}
    </div></div>
  );
}
