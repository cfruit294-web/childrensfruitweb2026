import "server-only";
import { cache } from "react";
import { today } from "@/lib/accounting";
import { one, q, type Q } from "@/lib/db";
import { UserError } from "@/lib/errors";

export type Year = { id: number; name: string; starts_on: string; ends_on: string; status: "open" | "closed"; closed_at: Date | null; closer: string | null };
export const listYears = cache(() => q<Year>("select y.id, y.name, y.starts_on, y.ends_on, y.status, y.closed_at, u.name closer from fiscal_years y left join users u on u.id = y.closed_by order by y.starts_on desc"));
/** Tant qu'aucun exercice n'est défini, on suit l'année civile. Son id vaut 0. */
export const calendarYear = (year: string): Year => ({ id: 0, name: `Année ${year}`, starts_on: `${year}-01-01`, ends_on: `${year}-12-31`, status: "open", closed_at: null, closer: null });
/** L'exercice du jour, sinon l'année civile. */
export const currentYear = (years: Year[]): Year => years.find((y) => y.starts_on <= today() && today() <= y.ends_on) ?? calendarYear(today().slice(0, 4));
export async function getYear(id: number, run: Q = q): Promise<Year> {
  const y = Number.isSafeInteger(id) ? await one<Year>("select id, name, starts_on, ends_on, status, closed_at, null as closer from fiscal_years where id = $1", [id], run) : undefined;
  if (!y) throw new UserError("Exercice introuvable.");
  return y;
}
export const monthsOf = (y: Pick<Year, "starts_on" | "ends_on">) => {
  const out: string[] = [];
  for (const d = new Date(`${y.starts_on}T00:00:00Z`); d.toISOString().slice(0, 10) <= y.ends_on; d.setUTCMonth(d.getUTCMonth() + 1)) out.push(d.toISOString().slice(0, 10));
  return out;
};
