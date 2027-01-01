import { speak } from "@/lib/lang";
import { getLang } from "@/lib/lang-server";
import { Badge, Money } from "@/components/dons/fields";
import { requireUser } from "@/lib/auth";
import { q } from "@/lib/db";
import { DONATION_SQL, type Donation } from "@/lib/donations";
import { formatDate } from "@/lib/site";

export default async function Page() {
  const lang = await getLang(), say = speak(lang);
  const user = await requireUser();
  const list = await q<Donation>(`${DONATION_SQL} where d.user_id = $1 and r.id is not null order by r.id desc`, [user.id]);
  return (
    <>
      <h1>{say("Mes décharges de don", "My donation receipts")}</h1>
      {list.length ? (
        <div className="table"><table>
          <thead><tr>{[say("Numéro", "Number"), say("Montant", "Amount"), say("Reçu le", "Received on"), say("Validité", "Validity"), "Document"].map((h) => <th key={h} scope="col">{h}</th>)}</tr></thead>
          <tbody>{list.map((d) => (
            <tr key={d.id}><td>{d.receipt_number}</td><td className="num"><Money value={d.received_amount!} currency={d.received_currency!} /></td><td>{formatDate(d.received_on!, lang)}</td>
              <td><Badge status={d.receipt_revoked ? "cancelled" : "verified"}>{d.receipt_revoked ? say("Annulée", "Cancelled") : say("Valable", "Valid")}</Badge></td>
              <td>{d.receipt_revoked ? "" : d.receipt_file ? <a href={`/api/fichiers/${d.receipt_file}`} className="btn btn-gold btn-sm">{say("Télécharger", "Download")}</a> : say("PDF en préparation", "PDF being prepared")}</td></tr>
          ))}</tbody>
        </table></div>
      ) : <p className="panel">{say("Vous n'avez pas encore de décharge. Elle est émise dès que votre don est vérifié.", "You have no receipt yet. It is issued as soon as your donation is verified.")}</p>}
    </>
  );
}
