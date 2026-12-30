import Form from "next/form";
import Link from "next/link";
import { Icon, type IconName } from "@/components/video/icon";
import type { Search } from "@/components/gestion/ui";
import { formatMoney } from "@/lib/money";
import { PERIODS, type Period } from "@/lib/period";

export type Sum = { currency: string; amount: number };
/** Une devise par ligne : elles ne s'additionnent jamais. */
export const Sums = ({ list }: { list: Sum[] }) => <>{list.length ? list.map((s) => <span key={s.currency} className="money">{formatMoney(s.amount, s.currency)}</span>) : <span className="money">{formatMoney(0, "XOF")}</span>}</>;

type Tone = "green" | "orange" | "blue" | "navy" | "red";
export function Kpi({ title, icon, tone = "green", value, change, lines = [], link }: { title: string; icon: IconName; tone?: Tone; value: React.ReactNode; change?: React.ReactNode; lines?: React.ReactNode[]; link?: [string, string] }) {
  return (
    <article className="a-kpi"><div className="a-kpi-top"><h2>{title}</h2>{change}</div>
      <p className="a-kpi-value">{value}</p>
      <div className="a-kpi-foot"><div>{lines.map((l, i) => <p key={i}>{l}</p>)}{link && <Link href={link[0]}>{link[1]}</Link>}</div><span className={`a-ico a-${tone}`}><Icon name={icon} /></span></div>
    </article>
  );
}
export function Change({ now, before }: { now: number; before: number }) {
  if (!before) return null;
  const p = Math.round(((now - before) / before) * 100);
  return <span className={`a-change ${p > 0 ? "up" : p < 0 ? "down" : ""}`} title="Par rapport à la période précédente">{p > 0 ? "▲ +" : p < 0 ? "▼ " : ""}{p} %</span>;
}
export const Card = ({ title, aside, children, className = "" }: { title: string; aside?: React.ReactNode; children: React.ReactNode; className?: string }) => (
  <section className={`panel a-card ${className}`}><div className="a-card-head"><h2>{title}</h2>{aside}</div><div className="a-card-body">{children}</div></section>
);
export const Meter = ({ value, max, label }: { value: number; max: number; label: string }) => {
  const p = max > 0 ? Math.round((value / max) * 100) : 0;
  return <div className={p > 100 ? "a-meter over" : "a-meter"}><div role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.min(100, Math.max(0, p))}><i style={{ width: `${Math.min(100, Math.max(0, p))}%` }} /></div><b>{p} %</b></div>;
};
export const Skeleton = ({ rows = 1 }: { rows?: number }) => <div className="a-skel" role="status"><span className="sr">Chargement…</span>{Array.from({ length: rows }, (_, i) => <div key={i} />)}</div>;

/** Filtre sans rechargement complet de la page. */
export const Filters = ({ action, children }: { action: string; children: React.ReactNode }) => <Form action={action} className="g-filters">{children}</Form>;

export const query = (path: string, params: Search, change: Record<string, string>) => {
  const all = { ...Object.fromEntries(Object.entries(params).filter((e): e is [string, string] => typeof e[1] === "string")), page: "", ...change };
  const s = new URLSearchParams(Object.entries(all).filter(([, v]) => v !== "")).toString();
  return s ? `${path}?${s}` : path;
};
/** En-têtes cliquables : « tri=montant » puis « tri=-montant ». Seules les clés prévues par la page sont acceptées. */
export function sortHead(path: string, params: Search, heads: (string | [string, string])[]): React.ReactNode[] {
  const now = typeof params.tri === "string" ? params.tri : "";
  return heads.map((h) => {
    if (typeof h === "string") return h;
    const [label, key] = h, down = now === `-${key}`, up = now === key;
    return <Link key={key} className="a-sort" href={query(path, params, { tri: down ? key : `-${key}` })} aria-label={`Trier par ${label.toLowerCase()}, ordre ${down ? "croissant" : "décroissant"}`} scroll={false}>{label}<span aria-hidden="true">{down ? " ↓" : up ? " ↑" : " ↕"}</span></Link>;
  });
}
export function orderBy(params: Search, columns: Record<string, string>, fallback: string): string {
  const v = typeof params.tri === "string" ? params.tri : "", key = v.replace(/^-/, "");
  return Object.hasOwn(columns, key) ? `${columns[key].split(/,(?![^(]*\))/).map((c) => `${c.trim()} ${v.startsWith("-") ? "desc" : "asc"} nulls last`).join(", ")}, ${fallback}` : fallback;
}

export function PeriodBar({ path, params, period }: { path: string; params: Search; period: Period }) {
  const keep = Object.entries(params).filter((e): e is [string, string] => typeof e[1] === "string" && !["periode", "du", "au", "page"].includes(e[0]));
  return (
    <div className="a-period"><nav aria-label="Période">{(Object.entries(PERIODS)).map(([k, label]) => <Link key={k} scroll={false} href={query(path, params, { periode: k, du: "", au: "" })} aria-current={period.key === k ? "true" : undefined}>{label}</Link>)}</nav>
      <details className="a-drop"><summary className={period.key === "perso" ? "on" : ""}><Icon name="calendar" />{period.key === "perso" ? period.label : "Autre période"}</summary>
        <Form action={path} className="a-pop form" scroll={false}>{keep.map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}<input type="hidden" name="periode" value="perso" /><label>Du<input type="date" name="du" required defaultValue={period.from} /></label><label>Au<input type="date" name="au" required defaultValue={period.to} /></label><button className="btn btn-green btn-sm">Appliquer</button></Form></details>
    </div>
  );
}
