import { reply } from "@/lib/learn-text";
import { speak } from "@/lib/lang";
import { getLang } from "@/lib/lang-server";
import Link from "@/components/link";
import { Badge, Money } from "@/components/dons/fields";
import { requireUser, trackingPath } from "@/lib/auth";
import { q } from "@/lib/db";
import { STATUSES } from "@/lib/donation-labels";
import { DONATION_SQL, type Donation } from "@/lib/donations";
import { formatMoney } from "@/lib/money";
import { formatDate, WHATSAPP_CONTACT } from "@/lib/site";

export default async function Page() {
  const lang = await getLang(), say = speak(lang);
  const user = await requireUser();
  const donations = await q<Donation>(`${DONATION_SQL} where d.user_id = $1 order by d.id desc`, [user.id]);
  const verified = donations.filter((d) => d.status === "verified");
  const totals = [...new Set(verified.map((d) => d.received_currency!))].map((c) => formatMoney(verified.filter((d) => d.received_currency === c).reduce((s, d) => s + d.received_amount!, 0), c, lang));
  const last = [...verified].sort((a, b) => b.received_on!.localeCompare(a.received_on!))[0];
  const waiting = donations.filter((d) => d.status !== "verified" && d.status !== "cancelled").length;
  return (
    <>
      <h1>{say("Mes dons", "My donations")}</h1>
      <p>{say("Merci de marcher avec Children's Fruit.", "Thank you for walking with Children's Fruit.")}</p>
      <dl className="tiles">
        <div><dt>{say("Total de vos dons vérifiés", "Total of your verified donations")}</dt><dd>{totals.length ? totals.join(" + ") : say("Aucun", "None")}</dd></div>
        <div><dt>{say("Dons vérifiés", "Verified donations")}</dt><dd>{verified.length}</dd></div>
        <div><dt>{say("Dernier don", "Latest donation")}</dt><dd>{last ? formatDate(last.received_on!, lang) : say("Aucun", "None")}</dd></div>
        <div><dt>{say("Intentions en attente", "Pending pledges")}</dt><dd>{waiting}</dd></div>
        <div><dt>{say("Décharges disponibles", "Receipts available")}</dt><dd>{verified.filter((d) => d.receipt_file).length}</dd></div>
      </dl>
      <div className="head"><h2>{say("Historique de mes dons", "My donation history")}</h2><Link href="/don#formulaire" className="btn btn-gold btn-sm">{say("Annoncer un don", "Pledge a donation")}</Link></div>
      {donations.length ? (
        <div className="table"><table>
          <thead><tr>{["Date", say("Référence", "Reference"), say("Montant", "Amount"), say("Devise", "Currency"), say("Projet", "Project"), say("Moyen de paiement", "Payment method"), say("État", "Status"), say("Décharge", "Receipt"), ""].map((h, i) => <th key={i} scope="col">{h || <span className="sr">Actions</span>}</th>)}</tr></thead>
          <tbody>{donations.map((d) => (
            <tr key={d.id}>
              <td>{formatDate(d.received_on ?? new Date(d.created_at).toISOString(), lang)}</td><td>{d.ref}</td>
              <td className="num"><Money value={d.received_amount ?? d.amount} currency={d.received_currency ?? d.currency} /></td><td>{d.received_currency ?? d.currency}</td>
              <td>{(lang === "en" && d.project_en) || d.project}</td><td>{d.channel || say("Pas encore payé", "Not paid yet")}</td><td><Badge status={d.status}>{reply(lang, STATUSES[d.status])}</Badge></td>
              <td>{d.receipt_number ?? ""}{d.receipt_revoked && say(" (annulée)", " (cancelled)")}</td>
              <td className="row-actions"><Link href={trackingPath(d.ref)}>{d.status === "verified" || d.status === "cancelled" ? say("Détails", "Details") : say("Suivre ou envoyer la preuve", "Track or send the proof")}</Link>{d.receipt_file && !d.receipt_revoked && <a href={`/api/fichiers/${d.receipt_file}`}>{say("Décharge", "Receipt")}</a>}</td>
            </tr>
          ))}</tbody>
        </table></div>
      ) : <p className="panel">{say("Aucun don n'est encore rattaché à ce compte. Si vous avez déjà annoncé un don, ouvrez votre lien de suivi pour le rattacher.", "No donation is linked to this account yet. If you have already pledged a donation, open your tracking link to connect it.")}</p>}
      <p><a href={`https://wa.me/${WHATSAPP_CONTACT}`} target="_blank" rel="noopener noreferrer">{say("Contacter notre équipe par WhatsApp", "Contact our team on WhatsApp")}</a></p>
    </>
  );
}
