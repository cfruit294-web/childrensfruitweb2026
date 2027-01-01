/** Montants en plus petite unité (1500 = 1 500 FCFA, ou 15,00 €). Partagé avec le navigateur. */
export const decimalsOf = (currency: string) => (["XOF", "XAF", "GNF", "JPY", "RWF"].includes(currency) ? 0 : 2);

export function formatMoney(minor: number, currency: string, lang = "fr"): string {
  const d = decimalsOf(currency);
  const n = new Intl.NumberFormat(lang === "en" ? "en-GB" : "fr-FR", { minimumFractionDigits: d, maximumFractionDigits: d }).format((minor || 0) / 10 ** d); // jamais « -0 »
  return `${n} ${currency === "XOF" ? "FCFA" : currency === "EUR" ? "€" : currency}`;
}

/** « 1 500,50 » → 150050 pour l'euro. null si ce n'est pas un montant. */
export function parseMoney(text: string, currency: string): number | null {
  const d = decimalsOf(currency);
  const clean = text.replace(/[\s\u00a0\u202f]/g, "").replace(",", ".");
  if (!(d ? /^\d{1,10}(\.\d{1,2})?$/ : /^\d{1,12}$/).test(clean)) return null;
  const [whole, cents = ""] = clean.split(".");
  return Number(whole) * 10 ** d + (d ? Number(cents.padEnd(d, "0")) : 0);
}

export const toInput = (minor: number, currency: string) => (minor / 10 ** decimalsOf(currency)).toFixed(decimalsOf(currency)).replace(".", ",");
