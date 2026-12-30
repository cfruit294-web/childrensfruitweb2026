/** Montants en toutes lettres, en français. */
const UNITS = ["zéro", "un", "deux", "trois", "quatre", "cinq", "six", "sept", "huit", "neuf", "dix", "onze", "douze", "treize", "quatorze", "quinze", "seize", "dix-sept", "dix-huit", "dix-neuf"];
const TENS = ["", "", "vingt", "trente", "quarante", "cinquante", "soixante", "soixante", "quatre-vingt", "quatre-vingt"];

/** « final » : rien ne suit, donc « quatre-vingts » et « deux cents » prennent un s. */
function under1000(n: number, final: boolean): string {
  if (n < 20) return UNITS[n];
  if (n < 100) {
    const ten = Math.floor(n / 10);
    const base = ten === 7 || ten === 9 ? 10 : 0;
    const rest = (n % 10) + base;
    if (!rest) return TENS[ten] + (ten === 8 && final ? "s" : "");
    return TENS[ten] + ((rest === 1 || rest === 11) && ten < 8 ? " et " : "-") + UNITS[rest];
  }
  const hundreds = Math.floor(n / 100), rest = n % 100;
  const head = hundreds === 1 ? "cent" : `${UNITS[hundreds]} cent${!rest && final ? "s" : ""}`;
  return rest ? `${head} ${under1000(rest, final)}` : head;
}

export function numberToWords(n: number): string {
  if (!Number.isSafeInteger(n) || n < 0 || n >= 1e12) return "";
  if (n < 1000) return under1000(n, true);
  const parts: string[] = [];
  for (const [size, word] of [[1e9, "milliard"], [1e6, "million"]] as const) {
    const k = Math.floor(n / size) % 1000;
    if (k) parts.push(`${under1000(k, true)} ${word}${k > 1 ? "s" : ""}`);
  }
  const thousands = Math.floor(n / 1000) % 1000;
  if (thousands) parts.push(thousands === 1 ? "mille" : `${under1000(thousands, false)} mille`);
  if (n % 1000) parts.push(under1000(n % 1000, true));
  return parts.join(" ");
}

const NAMES: Record<string, [string, string, string, string]> = {
  XOF: ["franc CFA", "francs CFA", "", ""],
  EUR: ["euro", "euros", "centime", "centimes"],
  USD: ["dollar américain", "dollars américains", "cent", "cents"],
};

/** Vide si la devise n'est pas prise en charge. */
export function amountInWords(minor: number, currency: string, decimals: number): string {
  const names = NAMES[currency];
  if (!names) return "";
  const unit = 10 ** decimals, whole = Math.floor(minor / unit), cents = minor % unit;
  const words = numberToWords(whole);
  if (!words) return "";
  const of = whole >= 1e6 && whole % 1e6 === 0 ? (/^[aeiou]/.test(names[1]) ? "d'" : "de ") : "";
  const main = `${words} ${of}${whole > 1 ? names[1] : names[0]}`;
  return cents ? `${main} et ${numberToWords(cents)} ${cents > 1 ? names[3] : names[2]}` : main;
}
