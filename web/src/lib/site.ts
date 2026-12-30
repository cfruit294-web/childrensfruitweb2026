export const SITE_URL = `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL ?? "childrensfruitweb2026.vercel.app"}`;
export const YOUTUBE_URL = "https://www.youtube.com/@CFRUIT24";
export const PHONE = "+225 01 01 92 80 13";
export const WHATSAPP_CONTACT = "2250101928013";
export const WHATSAPP_DONATION = "2250544822043";

export const PAYMENTS = [
  { name: "Wave Côte d'Ivoire", note: "Recommandé", number: "+225 05 44 82 20 43", how: "Wave → Envoyer → Numéro → Montant → Confirmer", short: "W", color: "#005eff", text: "#fff" },
  { name: "Orange Money", note: "24h/24 · 7j/7", number: "+225 07 12 39 84 42", how: "Composez #144# → Transfert → Numéro → Montant", short: "OM", color: "#ff6600", text: "#1a1a1a" },
  { name: "MTN Mobile Money", note: "Réseau MTN CI", number: "+225 05 44 82 20 43", how: "Composez *133# → Transférer → Numéro → Montant", short: "MTN", color: "#ffcc00", text: "#1a1a1a" },
  { name: "Moov Money", note: "Réseau Moov Africa CI", number: "+225 01 01 92 80 13", how: "Composez *555# → Transfert d'argent → Numéro → Montant", short: "MV", color: "#003087", text: "#fff" },
];

export const formatNumber = (n: number) => new Intl.NumberFormat("fr-FR").format(n);
export const formatDate = (iso: string) =>
  new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "long", year: "numeric", timeZone: "Africa/Abidjan" }).format(new Date(iso));
