import Link from "next/link";
import { Badge, Money } from "@/components/dons/fields";
import { requireUser, trackingPath } from "@/lib/auth";
import { q } from "@/lib/db";
import { STATUSES } from "@/lib/donation-labels";
import { DONATION_SQL, type Donation } from "@/lib/donations";
import { formatMoney } from "@/lib/money";
import { formatDate, WHATSAPP_CONTACT } from "@/lib/site";

export default async function Page() {
  const user = await requireUser();
  const donations = await q<Donation>(`${DONATION_SQL} where d.user_id = $1 order by d.id desc`, [user.id]);
  const verified = donations.filter((d) => d.status === "verified");
  const totals = [...new Set(verified.map((d) => d.received_currency!))].map((c) => formatMoney(verified.filter((d) => d.received_currency === c).reduce((s, d) => s + d.received_amount!, 0), c));
  const last = [...verified].sort((a, b) => b.received_on!.localeCompare(a.received_on!))[0];
  const waiting = donations.filter((d) => d.status !== "verified" && d.status !== "cancelled").length;
  return (
    <>
      <h1>Mes dons</h1>
      <p>Merci de marcher avec Children&apos;s Fruit.</p>
      <dl className="tiles">
        <div><dt>Total de vos dons vérifiés</dt><dd>{totals.length ? totals.join(" + ") : "Aucun"}</dd></div>
        <div><dt>Dons vérifiés</dt><dd>{verified.length}</dd></div>
        <div><dt>Dernier don</dt><dd>{last ? formatDate(last.received_on!) : "Aucun"}</dd></div>
        <div><dt>Intentions en attente</dt><dd>{waiting}</dd></div>
        <div><dt>Décharges disponibles</dt><dd>{verified.filter((d) => d.receipt_file).length}</dd></div>
      </dl>
      <div className="head"><h2>Historique de mes dons</h2><Link href="/don#formulaire" className="btn btn-gold btn-sm">Annoncer un don</Link></div>
      {donations.length ? (
        <div className="table"><table>
          <thead><tr>{["Date", "Référence", "Montant", "Devise", "Projet", "Moyen de paiement", "État", "Décharge", ""].map((h, i) => <th key={i} scope="col">{h || <span className="sr">Actions</span>}</th>)}</tr></thead>
          <tbody>{donations.map((d) => (
            <tr key={d.id}>
              <td>{formatDate(d.received_on ?? new Date(d.created_at).toISOString())}</td><td>{d.ref}</td>
              <td className="num"><Money value={d.received_amount ?? d.amount} currency={d.received_currency ?? d.currency} /></td><td>{d.received_currency ?? d.currency}</td>
              <td>{d.project}</td><td>{d.channel || "Pas encore payé"}</td><td><Badge status={d.status}>{STATUSES[d.status]}</Badge></td>
              <td>{d.receipt_number ?? ""}{d.receipt_revoked && " (annulée)"}</td>
              <td className="row-actions"><Link href={trackingPath(d.ref)}>{d.status === "verified" || d.status === "cancelled" ? "Détails" : "Suivre ou envoyer la preuve"}</Link>{d.receipt_file && !d.receipt_revoked && <a href={`/api/fichiers/${d.receipt_file}`}>Décharge</a>}</td>
            </tr>
          ))}</tbody>
        </table></div>
      ) : <p className="panel">Aucun don n&apos;est encore rattaché à ce compte. Si vous avez déjà annoncé un don, ouvrez votre lien de suivi pour le rattacher.</p>}
      <p><a href={`https://wa.me/${WHATSAPP_CONTACT}`} target="_blank" rel="noopener noreferrer">Contacter notre équipe par WhatsApp</a></p>
    </>
  );
}
