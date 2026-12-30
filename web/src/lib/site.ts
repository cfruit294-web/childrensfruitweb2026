export const SITE_URL = `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL ?? "childrensfruitweb2026.vercel.app"}`;
export const SITE_NAME = "Children's Fruit";
export const YOUTUBE_URL = "https://www.youtube.com/@CFRUIT24";
export const FACEBOOK_URL = "https://www.facebook.com/profile.php?id=100083583445615";
export const TIKTOK_URL = "https://www.tiktok.com/@cfruit225";
export const PHONE = "+225 01 01 92 80 13";
export const WHATSAPP_CONTACT = "2250101928013";
export const WHATSAPP_DONATION = "2250544822043";

export const formatNumber = (n: number) => new Intl.NumberFormat("fr-FR").format(n);
export const formatDate = (iso: string) =>
  new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "long", year: "numeric", timeZone: "Africa/Abidjan" }).format(new Date(iso));
export const formatShortDate = (iso: string) =>
  new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short", year: "numeric", timeZone: "Africa/Abidjan" }).format(new Date(iso));
