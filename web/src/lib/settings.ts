import "server-only";
import type { AccessSetting } from "@/lib/access-rules";
import type { CertificateModel } from "@/lib/certificate-types";
import { one, q, type Q } from "@/lib/db";

export type Settings = {
  org: { name: string; address: string; phone: string; email: string };
  receipt: { format: string; signatory: string; title: string; signature: string; stamp: string };
  indicators: { total: boolean; donors: boolean; projects: boolean; allocated: boolean };
  /** documentFrom : montant à partir duquel une pièce est exigée ; null = jamais. */
  expenses: { approval: boolean; documentFrom: number | null };
  access: AccessSetting;
  /** Nombre de comptes nécessaires pour publier un article, un post ou une vidéo. */
  publishing: { accounts: 1 | 2 };
  certificate: CertificateModel;
  /** Taille maximale d'un fichier de leçon, en Mo. */
  media: { video: number; pdf: number };
  donation: { suggested: Record<string, number[]> };
};

export async function getSetting<K extends keyof Settings>(key: K, run: Q = q): Promise<Settings[K]> {
  const row = await one<{ value: Settings[K] }>("select value from settings where key = $1", [key], run);
  if (!row) throw new Error(`Réglage absent : ${key}`);
  return row.value;
}
export const saveSetting = <K extends keyof Settings>(run: Q, key: K, value: Settings[K]) =>
  run("insert into settings (key, value) values ($1, $2::jsonb) on conflict (key) do update set value = excluded.value", [key, JSON.stringify(value)]);

export type Currency = { code: string; name: string; decimals: number; active: boolean };
export const getCurrencies = (activeOnly = true) => q<Currency>("select * from currencies where active or not $1::boolean order by case code when 'XOF' then 0 else 1 end, code", [activeOnly]);

/** Compteur sans doublon : à appeler dans une transaction. */
export async function nextNumber(run: Q, key: string): Promise<number> {
  const row = await one<{ value: number }>("insert into counters as c (key, value) values ($1, 1) on conflict (key) do update set value = c.value + 1 returning value", [key], run);
  return row!.value;
}
