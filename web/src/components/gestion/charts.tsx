"use client";

import { useState } from "react";
import { formatMoney } from "@/lib/money";

const name = (m: string, long = false) => new Intl.DateTimeFormat("fr-FR", { month: long ? "long" : "short", year: long ? "numeric" : undefined, timeZone: "UTC" }).format(new Date(`${m}-01T00:00:00Z`));
/** Arrondit le haut de l'axe à 1, 2 ou 5 × 10ⁿ. */
function top(max: number) { const p = 10 ** Math.floor(Math.log10(max || 1)); return [1, 2, 5, 10].map((k) => k * p).find((v) => v >= max)!; }
const bar = (x: number, y: number, w: number, h: number) => { const r = Math.min(4, h, w / 2); return `M${x},${y + h}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + h}Z`; };

type Point = { key: string; gifts: number; running: number; projects: number; net: number };
const SERIES = [["gifts", "Dons confirmés", "--s1"], ["running", "Dépenses de fonctionnement", "--s2"], ["projects", "Dépenses des projets", "--s3"]] as const;
type Shown = Record<"gifts" | "running" | "projects" | "net", boolean>;
const label = (key: string, long = false) => (key.length === 7 ? name(key, long) : new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: long ? "long" : undefined, year: long ? "numeric" : undefined, timeZone: "UTC" }).format(new Date(`${key}T00:00:00Z`)));

/** Barres : dons et dépenses. Ligne : toutes les recettes moins toutes les dépenses. Un seul axe. */
export function MovementChart({ data, currency }: { data: Point[]; currency: string }) {
  const [on, setOn] = useState<number | null>(null), [shown, setShown] = useState<Shown>({ gifts: true, running: true, projects: true, net: true });
  const bars = SERIES.filter(([k]) => shown[k]), values = data.flatMap((d) => [...bars.map(([k]) => d[k]), ...(shown.net ? [d.net] : [])]);
  const W = 800, H = 290, left = 70, bottom = 26, high = top(Math.max(1, ...values)), low = Math.min(0, ...values), under = low < 0 ? top(-low) : 0;
  const step = (W - left) / data.length, y = (v: number) => 10 + (H - bottom - 10) * ((high - v) / (high + under)), w = Math.max(1.5, Math.min(14, (step * 0.72) / Math.max(1, bars.length) - 2));
  const short = (v: number) => new Intl.NumberFormat("fr-FR", { notation: "compact", maximumFractionDigits: 1 }).format(v / (formatMoney(1, currency).includes(",") ? 100 : 1));
  const every = Math.ceil(data.length / 12), x = (i: number) => left + step * (i + 0.5), points = data.map((d, i) => `${x(i)},${y(d.net)}`).join(" ");
  const block = (cx: number, v: number) => (v > 0 ? bar(cx, y(v), w, y(0) - y(v)) : `M${cx},${y(0)}h${w}V${y(v)}h${-w}Z`);
  const move = (by: number) => setOn((i) => Math.min(data.length - 1, Math.max(0, (i ?? (by > 0 ? -1 : data.length)) + by)));
  return (
    <figure className="chart">
      <div className="a-legend" role="group" aria-label="Séries affichées">
        {SERIES.map(([k, text, color]) => <button key={k} type="button" aria-pressed={shown[k]} onClick={() => setShown({ ...shown, [k]: !shown[k] })}><i style={{ background: `var(${color})` }} />{text}</button>)}
        <button type="button" aria-pressed={shown.net} onClick={() => setShown({ ...shown, net: !shown.net })}><i className="line" style={{ background: "var(--navy)" }} />Mouvement net</button>
      </div>
      <div className="a-scroll"><div className="plot" tabIndex={0} role="group" aria-label="Dons et dépenses. Flèches gauche et droite pour lire les valeurs ; le tableau est plus bas." onKeyDown={(e) => { if (e.key === "ArrowRight") move(1); if (e.key === "ArrowLeft") move(-1); }} onBlur={() => setOn(null)}>
        <svg viewBox={`0 0 ${W} ${H}`} aria-hidden="true" onPointerLeave={() => setOn(null)}>
          {[high, high / 2, 0, ...(under ? [-under] : [])].map((t) => <g key={t}><line x1={left} x2={W} y1={y(t)} y2={y(t)} className={t === 0 ? "a-zero" : "grid"} /><text x={left - 8} y={y(t) + 4} textAnchor="end">{short(t)}</text></g>)}
          {data.map((d, i) => (
            <g key={d.key} onPointerEnter={() => setOn(i)} onPointerDown={() => setOn(i)}>
              <rect x={left + step * i} y={0} width={step} height={H} className={on === i ? "hit on" : "hit"} />
              {bars.map(([k, , color], n) => d[k] !== 0 && <path key={k} d={block(x(i) - (bars.length * (w + 2) - 2) / 2 + n * (w + 2), d[k])} style={{ fill: `var(${color})` }} />)}
              {i % every === 0 && <text x={x(i)} y={H - 6} textAnchor="middle">{label(d.key)}</text>}
            </g>
          ))}
          {shown.net && <g pointerEvents="none"><polyline points={points} className="a-net" />{(data.length <= 31 ? data : []).map((d, i) => <circle key={d.key} cx={x(i)} cy={y(d.net)} r={on === i ? 5 : 3.5} className="a-net-dot" />)}</g>}
        </svg>
        {on !== null && data[on] && <div className="tip" role="status" style={on < data.length / 2 ? { left: `${(x(on) / W) * 100}%`, transform: "translateX(12px)" } : { left: `${(x(on) / W) * 100}%`, transform: "translateX(calc(-100% - 12px))" }}><strong>{label(data[on].key, true)}</strong>{bars.map(([k, text, color]) => <span key={k}><i style={{ background: `var(${color})` }} />{text} : {formatMoney(data[on][k], currency)}</span>)}{shown.net && <span><i className="line" style={{ background: "var(--navy)" }} />Net : {formatMoney(data[on].net, currency)}</span>}</div>}
      </div></div>
      <details><summary>Voir les chiffres</summary><div className="table" role="region" tabIndex={0} aria-label="Chiffres par période"><table><thead><tr><th scope="col">Période</th>{SERIES.map(([k, text]) => <th key={k} scope="col">{text}</th>)}<th scope="col">Mouvement net</th></tr></thead><tbody>{data.map((d) => <tr key={d.key}><td>{label(d.key, true)}</td>{SERIES.map(([k]) => <td key={k} className="num">{formatMoney(d[k], currency)}</td>)}<td className="num">{formatMoney(d.net, currency)}</td></tr>)}</tbody></table></div></details>
    </figure>
  );
}

/** Répartition : trois parts au plus, puis « Autres ». Chaque part est nommée et chiffrée à côté. */
export function Donut({ rows, currency, title, empty }: { rows: { name: string; amount: number }[]; currency: string; title: string; empty: string }) {
  const total = rows.reduce((s, r) => s + r.amount, 0), rest = rows.slice(3).reduce((s, r) => s + r.amount, 0);
  if (total <= 0) return <p className="meta">{empty}</p>;
  const parts = [...rows.slice(0, 3), ...(rest > 0 ? [{ name: "Autres", amount: rest }] : [])], around = 2 * Math.PI * 42;
  const arcs = parts.map((p, i) => ({ ...p, share: p.amount / total, start: parts.slice(0, i).reduce((s, x) => s + x.amount / total, 0), color: p.name === "Autres" ? "var(--s4)" : `var(--s${i + 1})` }));
  return (
    <figure className="chart a-donut"><svg viewBox="0 0 100 100" role="img" aria-label={`${title}. Le détail est écrit à côté.`}><g transform="rotate(-90 50 50)">{arcs.map((a) => <circle key={a.name} cx="50" cy="50" r="42" style={{ stroke: a.color }} strokeDasharray={`${Math.max(0.5, a.share * around - (arcs.length > 1 ? 1.5 : 0))} ${around}`} strokeDashoffset={-a.start * around}><title>{`${a.name} : ${formatMoney(a.amount, currency)}`}</title></circle>)}</g><text x="50" y="54" textAnchor="middle">{new Intl.NumberFormat("fr-FR", { notation: "compact", maximumFractionDigits: 1 }).format(total / (formatMoney(1, currency).includes(",") ? 100 : 1))}</text></svg>
      <ul className="a-parts">{arcs.map((a) => <li key={a.name}><i style={{ background: a.color }} /><span>{a.name}<small>{formatMoney(a.amount, currency)}</small></span><b>{Math.round(a.share * 100)} %</b></li>)}</ul></figure>
  );
}

/** Barres horizontales : chaque valeur est écrite, aucune info ne dépend de la couleur. */
export function Ranking({ title, rows, currency, tone, empty }: { title: string; rows: { name: string; amount: number }[]; currency: string; tone: "in" | "out"; empty: string }) {
  const max = Math.max(1, ...rows.map((r) => r.amount));
  return (
    <figure className="chart"><figcaption>{title}</figcaption>
      {rows.length ? <ul className="ranking">{rows.map((r) => <li key={r.name} title={`${r.name} : ${formatMoney(r.amount, currency)}`}><span>{r.name}</span><b>{formatMoney(r.amount, currency)}</b><div><i className={`c-${tone}`} style={{ width: `${Math.max(1, (Math.max(0, r.amount) / max) * 100)}%` }} /></div></li>)}</ul> : <p className="meta">{empty}</p>}
    </figure>
  );
}
