export const MISSION_STATUSES = { draft: "Brouillon", open: "Ouverte", closed: "Fermée", cancelled: "Annulée" } as const;
export type MissionStatus = keyof typeof MISSION_STATUSES;
export const COMMITMENT_STATUSES = { committed: "En cours", submitted: "À valider", validated: "Validée", withdrawn: "Retirée" } as const;
export type CommitmentStatus = keyof typeof COMMITMENT_STATUSES;

/** « dans 3 jours », « aujourd'hui », « 2 jours de retard ». Dates AAAA-MM-JJ. */
export function delay(date: string, now: string): string {
  const d = Math.round((Date.parse(date) - Date.parse(now)) / 86_400_000);
  return d === 0 ? "aujourd'hui" : d === 1 ? "demain" : d > 1 ? `dans ${d} jours` : `${-d} jour${d < -1 ? "s" : ""} de retard`;
}
