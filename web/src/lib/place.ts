import { createHash, timingSafeEqual } from "node:crypto";

/**
 * D'où vient la visite. Derrière Cloudflare, Vercel ne voit que Cloudflare : la vraie adresse et le vrai pays sont dans ses en-têtes.
 * N'importe qui peut les écrire. On ne les croit qu'avec la clé que Cloudflare ajoute à chaque demande (CLOUDFLARE_KEY).
 */
type Headers = { get(name: string): string | null };
type Env = Record<string, string | undefined>;
const print = (s: string) => createHash("sha256").update(s).digest();

export const throughCloudflare = (h: Headers, env: Env = process.env) => (env.CLOUDFLARE_KEY?.length ?? 0) >= 32 && timingSafeEqual(print(h.get("x-cloudflare-key") ?? ""), print(env.CLOUDFLARE_KEY!));
export const visitorIp = (h: Headers, env?: Env) => ((throughCloudflare(h, env) && h.get("cf-connecting-ip")) || (h.get("x-real-ip") ?? h.get("x-forwarded-for")?.split(",")[0] ?? "local")).trim();
export const visitorCountry = (h: Headers, env?: Env) => ((throughCloudflare(h, env) ? h.get("cf-ipcountry") : h.get("x-vercel-ip-country")) ?? "").trim().toUpperCase();
/** Choix de Children's Fruit, le 1er janvier 2027 : Moses en Côte d'Ivoire, le Fondateur au Libéria, Amelia aux États-Unis. ADMIN_COUNTRIES le remplace sans changer le code. */
const DEFAULT = "CI,LR,US";
/** null : aucune limite (« * », ou un site en local sans réglage). */
export const adminCountries = (env: Env = process.env) => { const s = env.ADMIN_COUNTRIES?.trim() || (env.VERCEL ? DEFAULT : "*"); return s === "*" ? null : s.toUpperCase().split(/[\s,;]+/).filter((c) => /^[A-Z]{2}$/.test(c)); };
/** L'administration est-elle ouverte depuis ce lieu ? En ligne, un pays inconnu est refusé, et l'adresse Vercel directe aussi dès que Cloudflare est réglé. */
export function adminOpen(h: Headers, env: Env = process.env): boolean {
  if (env.VERCEL && env.CLOUDFLARE_KEY && !throughCloudflare(h, env)) return false;
  const allowed = adminCountries(env), country = visitorCountry(h, env);
  return !allowed || (country ? allowed.includes(country) : !env.VERCEL);
}
