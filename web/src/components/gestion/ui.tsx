import type { Lang } from "@/lib/lang";
import Link from "next/link";
import { formatDate } from "@/lib/site";

/** Tableau de gestion : défile seul sur petit écran, sans élargir la page. */
export const DataTable = ({ label, head, rows, empty }: { label: string; head: React.ReactNode[]; rows: { key: string | number; cells: React.ReactNode[] }[]; empty: string }) =>
  rows.length ? (
    <div className="table" role="region" aria-label={label} tabIndex={0}><table>
      <thead><tr>{head.map((h, i) => <th key={i} scope="col">{h || <span className="sr">Actions</span>}</th>)}</tr></thead>
      <tbody>{rows.map((r) => <tr key={r.key}>{r.cells.map((c, i) => <td key={i}>{c}</td>)}</tr>)}</tbody>
    </table></div>
  ) : <p className="panel meta">{empty}</p>;

export const Fold = ({ title, children, open }: { title: string; children: React.ReactNode; open?: boolean }) => (
  <details className="panel fold" open={open}><summary>{title}</summary>{children}</details>
);
export const Facts = ({ rows }: { rows: [string, React.ReactNode][] }) => <dl className="facts">{rows.filter((r) => r[1]).map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>;
export const stamp = (d: Date | string, lang: Lang = "fr") => new Intl.DateTimeFormat(lang === "en" ? "en-GB" : "fr-FR", { dateStyle: "medium", timeStyle: "short", timeZone: "Africa/Abidjan" }).format(new Date(d));

export const PER_PAGE = 30;
export type Search = Record<string, string | string[] | undefined>;
export const text = (p: Search, k: string) => (typeof p[k] === "string" ? (p[k] as string).replace(/\0/g, "").trim().slice(0, 100) : "");
export const pageOf = (p: Search) => Math.min(Math.max(1, Math.trunc(Number(text(p, "page"))) || 1), 100000);
export function Pages({ path, params, page, total }: { path: string; params: Search; page: number; total: number }) {
  const last = Math.max(1, Math.ceil(total / PER_PAGE));
  if (last < 2) return null;
  const link = (n: number) => `${path}?${new URLSearchParams({ ...Object.fromEntries(Object.entries(params).filter((e): e is [string, string] => typeof e[1] === "string" && e[1] !== "")), page: String(n) })}`;
  return <nav className="g-pages" aria-label="Pages">{page > 1 && <Link href={link(page - 1)}>Précédent</Link>}<span>Page {page} sur {last}</span>{page < last && <Link href={link(page + 1)}>Suivant</Link>}</nav>;
}

type Log = { id: number; actor: string; action: string; created_at: Date; before: Record<string, unknown> | null; after: Record<string, unknown> | null };
const show = (v: unknown) => (v === null || v === undefined || v === "" ? "vide" : typeof v === "object" ? JSON.stringify(v) : v === true ? "oui" : v === false ? "non" : String(v));
/** Valeurs avant et après, limitées à ce qui a changé. */
export function Change({ log }: { log: Pick<Log, "before" | "after"> }) {
  const keys = Object.keys(log.after ?? {}).filter((k) => show(log.before?.[k]) !== show(log.after![k]));
  return <>{keys.map((k) => <div key={k}><small><b>{k}</b> : {log.before && k in log.before && <><s>{show(log.before[k])}</s> → </>}{show(log.after![k])}</small></div>)}</>;
}
export const History = ({ logs }: { logs: Log[] }) => logs.length ? <ol className="history">{logs.map((l) => <li key={l.id}><strong>{l.action}</strong> <span className="meta">{l.actor}, {stamp(l.created_at)}</span><Change log={l} /></li>)}</ol> : <p className="meta">Aucune action.</p>;
export const day = (d: string | Date, lang: Lang = "fr") => formatDate(typeof d === "string" ? d : d.toISOString(), lang);
