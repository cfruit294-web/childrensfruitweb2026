import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { hasDb } from "@/lib/db";
import { formatMoney } from "@/lib/money";
import { checkReceipt } from "@/lib/receipt-check";
import { formatDate } from "@/lib/site";

export const metadata: Metadata = { title: "Décharge", robots: { index: false } };

/** Page du QR code : l'identifiant ne se devine pas, le montant peut donc être comparé au document. */
export default async function Page({ params }: PageProps<"/decharge/[id]">) {
  const { id } = await params;
  const r = hasDb() && /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(id) ? await checkReceipt("public_id", id) : undefined;
  if (!r) notFound();
  return (
    <div className="don section"><div className="container narrow-2">
      <h1>{r.revoked ? "Décharge annulée" : "Décharge authentique"}</h1>
      <p className={r.revoked ? "note note-bad" : "note note-ok"}>{r.revoked ? "Cette décharge n'est plus valable." : `Ce document a bien été émis par ${r.org}.`}</p>
      <dl className="panel facts"><div><dt>Numéro</dt><dd>{r.number}</dd></div><div><dt>Montant reçu</dt><dd>{formatMoney(r.amount, r.currency)}</dd></div><div><dt>Reçu le</dt><dd>{formatDate(r.received_on)}</dd></div><div><dt>Émise le</dt><dd>{formatDate(new Date(r.issued_at).toISOString())}</dd></div></dl>
      <p>Le nom du donateur n&apos;est pas affiché, pour protéger sa vie privée. <Link href="/decharge">Vérifier un autre numéro</Link></p>
    </div></div>
  );
}
