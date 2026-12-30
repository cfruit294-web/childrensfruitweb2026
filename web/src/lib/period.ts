export const PERIODS = { jour: "Aujourd'hui", semaine: "Semaine", mois: "Mois", trimestre: "Trimestre", annee: "Exercice" } as const;
export type Period = { key: keyof typeof PERIODS | "perso"; from: string; to: string; label: string; before: { from: string; to: string } };

const DAY = 86_400_000;
const at = (iso: string) => Date.parse(`${iso}T00:00:00Z`), iso = (t: number) => new Date(t).toISOString().slice(0, 10);
export const isDay = (s: unknown): s is string => typeof s === "string" && /^\d{4}-\d\d-\d\d$/.test(s) && !Number.isNaN(at(s)) && iso(at(s)) === s && s >= "2000-01-01" && s <= "2100-01-01";
export const addMonths = (day: string, n: number) => { const d = new Date(at(`${day.slice(0, 7)}-01`)); d.setUTCMonth(d.getUTCMonth() + n); return d.toISOString().slice(0, 10); };
export const addDays = (day: string, n: number) => iso(at(day) + n * DAY);
export const daysBetween = (from: string, to: string) => Math.round((at(to) - at(from)) / DAY) + 1;
const show = (d: string) => new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(at(d)));

/** La période précédente a la même durée : « ce mois-ci, au 12 » se compare aux 12 jours d'avant. */
export function readPeriod(p: Record<string, string | string[] | undefined>, today: string, yearStart = `${today.slice(0, 4)}-01-01`): Period {
  const asked = p.periode;
  let key: Period["key"] = typeof asked === "string" && (asked === "perso" || Object.hasOwn(PERIODS, asked)) ? (asked as Period["key"]) : "annee", from = yearStart, to = today;
  if (key === "perso") { if (isDay(p.du) && isDay(p.au) && p.du <= p.au) { from = p.du; to = p.au; } else key = "annee"; }
  if (key === "jour") from = today;
  if (key === "semaine") from = addDays(today, -((new Date(at(today)).getUTCDay() + 6) % 7));
  if (key === "mois") from = `${today.slice(0, 7)}-01`;
  if (key === "trimestre") from = `${today.slice(0, 5)}${String(Math.floor((Number(today.slice(5, 7)) - 1) / 3) * 3 + 1).padStart(2, "0")}-01`;
  return { key, from, to, label: from === to ? show(from) : `${show(from)} au ${show(to)}`, before: { from: addDays(from, -daysBetween(from, to)), to: addDays(from, -1) } };
}
/** Un point par jour sur une courte durée, sinon par mois. */
export function buckets(from: string, to: string): { unit: "day" | "month"; keys: string[] } {
  if (daysBetween(from, to) <= 62) return { unit: "day", keys: Array.from({ length: daysBetween(from, to) }, (_, i) => addDays(from, i)) };
  const keys: string[] = [];
  for (let m = `${from.slice(0, 7)}-01`; m <= to && keys.length < 120; m = addMonths(m, 1)) keys.push(m.slice(0, 7));
  return { unit: "month", keys };
}
