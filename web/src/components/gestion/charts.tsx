"use client";

import { useState } from "react";
import { formatMoney } from "@/lib/money";

type Month = { month: string; income: number; expense: number };
const name = (m: string, long = false) => new Intl.DateTimeFormat("fr-FR", { month: long ? "long" : "short", year: long ? "numeric" : undefined, timeZone: "UTC" }).format(new Date(`${m}-01T00:00:00Z`));
/** Arrondit le haut de l'axe à 1, 2 ou 5 × 10ⁿ. */
function top(max: number) { const p = 10 ** Math.floor(Math.log10(max || 1)); return [1, 2, 5, 10].map((k) => k * p).find((v) => v >= max)!; }
const bar = (x: number, y: number, w: number, h: number) => { const r = Math.min(4, h, w / 2); return `M${x},${y + h}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + h}Z`; };

export function MonthlyChart({ data, currency }: { data: Month[]; currency: string }) {
  const [on, setOn] = useState<number | null>(null);
  const W = 720, H = 240, left = 78, bottom = 26, scale = top(Math.max(1, ...data.flatMap((d) => [d.income, d.expense])));
  const step = (W - left) / data.length, y = (v: number) => 10 + (H - bottom - 10) * (1 - Math.max(0, v) / scale), w = Math.min(16, step / 3);
  const short = (v: number) => new Intl.NumberFormat("fr-FR", { notation: "compact", maximumFractionDigits: 1 }).format(v / (formatMoney(1, currency).includes(",") ? 100 : 1));
  return (
    <figure className="chart">
      <figcaption>Recettes et dépenses par mois, en {currency}</figcaption>
      <ul className="legend"><li><i className="c-in" />Recettes</li><li><i className="c-out" />Dépenses</li></ul>
      <div className="plot">
        <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Recettes et dépenses des ${data.length} derniers mois. Les chiffres sont dans le tableau ci-dessous.`} onPointerLeave={() => setOn(null)}>
          {[0, 0.5, 1].map((t) => <g key={t}><line x1={left} x2={W} y1={y(scale * t)} y2={y(scale * t)} className="grid" /><text x={left - 8} y={y(scale * t) + 4} textAnchor="end">{short(scale * t)}</text></g>)}
          {data.map((d, i) => {
            const x = left + step * i + step / 2;
            return (
              <g key={d.month} onPointerEnter={() => setOn(i)} onPointerDown={() => setOn(i)}>
                <rect x={x - step / 2} y={0} width={step} height={H} className={on === i ? "hit on" : "hit"} />
                {d.income > 0 && <path d={bar(x - w - 1, y(d.income), w, y(0) - y(d.income))} className="c-in" />}
                {d.expense > 0 && <path d={bar(x + 1, y(d.expense), w, y(0) - y(d.expense))} className="c-out" />}
                <text x={x} y={H - 6} textAnchor="middle">{name(d.month)}</text>
              </g>
            );
          })}
        </svg>
        {on !== null && <div className="tip" style={{ left: `${((left + step * (on + 0.5)) / W) * 100}%` }}><strong>{name(data[on].month, true)}</strong><span><i className="c-in" />{formatMoney(data[on].income, currency)}</span><span><i className="c-out" />{formatMoney(data[on].expense, currency)}</span></div>}
      </div>
      <details><summary>Voir les chiffres</summary><div className="table" role="region" tabIndex={0} aria-label="Chiffres par mois"><table><thead><tr><th scope="col">Mois</th><th scope="col">Recettes</th><th scope="col">Dépenses</th></tr></thead><tbody>{data.map((d) => <tr key={d.month}><td>{name(d.month, true)}</td><td className="num">{formatMoney(d.income, currency)}</td><td className="num">{formatMoney(d.expense, currency)}</td></tr>)}</tbody></table></div></details>
    </figure>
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
