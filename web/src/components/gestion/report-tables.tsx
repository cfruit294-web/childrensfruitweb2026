import { cellText } from "@/lib/export";
import type { Table } from "@/lib/reports";

export const ReportTables = ({ tables }: { tables: Table[] }) => tables.map((t, n) => (
  <section key={n}><h3>{t.title}{t.currency && `, en ${t.currency}`}</h3><div className="table" role="region" tabIndex={0} aria-label={t.currency ? `${t.title}, en ${t.currency}` : t.title}><table>
    <thead><tr>{t.columns.map((c, i) => <th key={i} scope="col">{c.label || <span className="sr">Libellé</span>}</th>)}</tr></thead>
    <tbody>{t.rows.map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j} className={t.columns[j].kind === "money" || t.columns[j].kind === "int" ? "num" : undefined}>{cellText(c, t.columns[j], t.currency)}</td>)}</tr>)}</tbody>
    {t.total && <tfoot><tr>{t.total.map((c, j) => <td key={j} className={j ? "num" : undefined}>{cellText(c, t.columns[j], t.currency)}</td>)}</tr></tfoot>}
  </table></div></section>
));
