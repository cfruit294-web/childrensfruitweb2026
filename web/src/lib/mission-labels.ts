import type { Lang } from "@/lib/lang";

export const MISSION_STATUSES = { draft: "Brouillon", open: "Ouverte", closed: "Fermée", cancelled: "Annulée" } as const;
export type MissionStatus = keyof typeof MISSION_STATUSES;
export const COMMITMENT_STATUSES = { committed: "En cours", submitted: "À valider", validated: "Validée", withdrawn: "Retirée" } as const;
export type CommitmentStatus = keyof typeof COMMITMENT_STATUSES;

/** « dans 3 jours », « aujourd'hui », « 2 jours de retard ». Dates AAAA-MM-JJ. */
export function delay(date: string, now: string, lang: Lang = "fr"): string {
  const d = Math.round((Date.parse(date) - Date.parse(now)) / 86_400_000);
  if (lang === "en") return d === 0 ? "today" : d === 1 ? "tomorrow" : d > 1 ? `in ${d} days` : `${-d} day${d < -1 ? "s" : ""} late`;
  return d === 0 ? "aujourd'hui" : d === 1 ? "demain" : d > 1 ? `dans ${d} jours` : `${-d} jour${d < -1 ? "s" : ""} de retard`;
}
