import { speak } from "@/lib/lang";
import { getLang, getSay } from "@/lib/lang-server";
import type { Metadata } from "next";
import Link from "@/components/link";
import { notFound } from "next/navigation";
import { hasDb } from "@/lib/db";
import { formatMoney } from "@/lib/money";
import { checkReceipt } from "@/lib/receipt-check";
import { formatDate } from "@/lib/site";

export async function generateMetadata(): Promise<Metadata> {
  const say = await getSay();
  return { title: say("Décharge", "Receipt"), robots: { index: false } };
}

/** Page du QR code : l'identifiant ne se devine pas, le montant peut donc être comparé au document. */
export default async function Page({ params }: PageProps<"/[lang]/decharge/[id]">) {
  const lang = await getLang(), say = speak(lang);
  const { id } = await params;
  const r = hasDb() && /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(id) ? await checkReceipt("public_id", id) : undefined;
  if (!r) notFound();
  return (
    <div className="don section"><div className="container narrow-2">
      <h1>{r.revoked ? say("Décharge annulée", "Cancelled receipt") : say("Décharge authentique", "Genuine receipt")}</h1>
      <p className={r.revoked ? "note note-bad" : "note note-ok"}>{r.revoked ? say("Cette décharge n'est plus valable.", "This receipt is no longer valid.") : say(`Ce document a bien été émis par ${r.org}.`, `This document was issued by ${r.org}.`)}</p>
      <dl className="panel facts"><div><dt>{say("Numéro", "Number")}</dt><dd>{r.number}</dd></div><div><dt>{say("Montant reçu", "Amount received")}</dt><dd>{formatMoney(r.amount, r.currency, lang)}</dd></div><div><dt>{say("Reçu le", "Received on")}</dt><dd>{formatDate(r.received_on, lang)}</dd></div><div><dt>{say("Émise le", "Issued on")}</dt><dd>{formatDate(new Date(r.issued_at).toISOString(), lang)}</dd></div></dl>
      <p>{say("Le nom du donateur n'est pas affiché, pour protéger sa vie privée.", "The donor's name is not shown, to protect their privacy.")} <Link href="/decharge">{say("Vérifier un autre numéro", "Verify another number")}</Link></p>
    </div></div>
  );
}
