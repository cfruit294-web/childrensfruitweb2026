import { reply } from "@/lib/learn-text";
import { speak } from "@/lib/lang";
import { getLang } from "@/lib/lang-server";
import { Badge } from "@/components/dons/fields";
import { STATUSES } from "@/lib/donation-labels";
import type { Donation } from "@/lib/donations";
import { formatMoney } from "@/lib/money";
import { formatDate } from "@/lib/site";

export async function DonationSummary({ d }: { d: Donation }) {
  const lang = await getLang(), say = speak(lang);
  const rows: [string, React.ReactNode][] = [
    [say("Référence", "Reference"), <strong key="r">{d.ref}</strong>],
    [say("État", "Status"), <Badge key="s" status={d.status}>{reply(lang, STATUSES[d.status])}</Badge>],
    [say("Montant annoncé", "Amount pledged"), formatMoney(d.amount, d.currency, lang)],
    [say("Montant reçu", "Amount received"), d.status === "verified" ? formatMoney(d.received_amount!, d.received_currency!, lang) : ""],
    [say("Reçu le", "Received on"), d.status === "verified" ? formatDate(d.received_on!, lang) : ""],
    [say("Projet soutenu", "Project supported"), (lang === "en" && d.project_en) || d.project],
    [say("But précis", "Specific purpose"), d.purpose],
    [say("Moyen de paiement", "Payment method"), d.channel],
    [say("Annoncé le", "Pledged on"), formatDate(new Date(d.created_at).toISOString(), lang)],
    [say("Décharge", "Receipt"), d.receipt_number && (d.receipt_revoked ? `${d.receipt_number} (${say("annulée", "cancelled")})` : d.receipt_number)],
  ];
  return <dl className="facts">{rows.filter((r) => r[1]).map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>;
}
