import { Badge, Money } from "@/components/dons/fields";
import { requireUser } from "@/lib/auth";
import { q } from "@/lib/db";
import { DONATION_SQL, type Donation } from "@/lib/donations";
import { formatDate } from "@/lib/site";

export default async function Page() {
  const user = await requireUser();
  const list = await q<Donation>(`${DONATION_SQL} where d.user_id = $1 and r.id is not null order by r.id desc`, [user.id]);
  return (
    <>
      <h1>Mes décharges de don</h1>
      {list.length ? (
        <div className="table"><table>
          <thead><tr>{["Numéro", "Montant", "Reçu le", "Validité", "Document"].map((h) => <th key={h} scope="col">{h}</th>)}</tr></thead>
          <tbody>{list.map((d) => (
            <tr key={d.id}><td>{d.receipt_number}</td><td className="num"><Money value={d.received_amount!} currency={d.received_currency!} /></td><td>{formatDate(d.received_on!)}</td>
              <td><Badge status={d.receipt_revoked ? "cancelled" : "verified"}>{d.receipt_revoked ? "Annulée" : "Valable"}</Badge></td>
              <td>{d.receipt_revoked ? "" : d.receipt_file ? <a href={`/api/fichiers/${d.receipt_file}`} className="btn btn-gold btn-sm">Télécharger</a> : "PDF en préparation"}</td></tr>
          ))}</tbody>
        </table></div>
      ) : <p className="panel">Vous n&apos;avez pas encore de décharge. Elle est émise dès que votre don est vérifié.</p>}
    </>
  );
}
