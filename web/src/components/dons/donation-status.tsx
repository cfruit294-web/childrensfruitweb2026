import { Badge } from "@/components/dons/fields";
import { STATUSES } from "@/lib/donation-labels";
import type { Donation } from "@/lib/donations";
import { formatMoney } from "@/lib/money";
import { formatDate } from "@/lib/site";

export function DonationSummary({ d }: { d: Donation }) {
  const rows: [string, React.ReactNode][] = [
    ["Référence", <strong key="r">{d.ref}</strong>],
    ["État", <Badge key="s" status={d.status}>{STATUSES[d.status]}</Badge>],
    ["Montant annoncé", formatMoney(d.amount, d.currency)],
    ["Montant reçu", d.status === "verified" ? formatMoney(d.received_amount!, d.received_currency!) : ""],
    ["Reçu le", d.status === "verified" ? formatDate(d.received_on!) : ""],
    ["Projet soutenu", d.project],
    ["But précis", d.purpose],
    ["Moyen de paiement", d.channel],
    ["Annoncé le", formatDate(new Date(d.created_at).toISOString())],
    ["Décharge", d.receipt_number && (d.receipt_revoked ? `${d.receipt_number} (annulée)` : d.receipt_number)],
  ];
  return <dl className="facts">{rows.filter((r) => r[1]).map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>;
}
