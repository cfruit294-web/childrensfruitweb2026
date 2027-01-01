import { SITE_NAME } from "@/lib/site";

export type MailConfig = { from: string; server: { url: string } | { host: string; port: number; secure: true; auth: { user: string; pass: string } } };
type Env = Record<string, string | undefined>;
/**
 * Deux réglages suffisent : MAIL_FROM (l'adresse d'envoi) et SMTP_PASSWORD (le mot de passe de cette boîte).
 * Le serveur est alors mail.<domaine de l'adresse>, port 465 chiffré : c'est celui de LWS. SMTP_HOST en indique un autre.
 * SMTP_URL (smtps://utilisateur:motdepasse@serveur:465) remplace tout, si le service donne une adresse complète.
 */
export function mailConfig(env: Env): MailConfig | null {
  const raw = env.MAIL_FROM?.trim() ?? "", address = /<([^<>\s]+@[^<>\s]+)>$/.exec(raw)?.[1] ?? raw;
  if (!/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(address)) return null;
  const from = address === raw ? `"${SITE_NAME}" <${address}>` : raw, url = env.SMTP_URL?.trim();
  if (url) return { from, server: { url } };
  if (!env.SMTP_PASSWORD) return null;
  return { from, server: { host: env.SMTP_HOST?.trim() || `mail.${address.split("@")[1]}`, port: 465, secure: true, auth: { user: address, pass: env.SMTP_PASSWORD } } };
}
/** La cause d'un échec, en mots simples. */
export function mailProblem(e: { code?: string; responseCode?: number }): string {
  if (e.code === "EAUTH" || e.responseCode === 535) return "Le serveur refuse l'adresse ou le mot de passe de la boîte d'envoi. Vérifiez MAIL_FROM et SMTP_PASSWORD.";
  if (["EDNS", "ECONNECTION", "ETIMEDOUT", "ESOCKET", "ECONNREFUSED", "ENOTFOUND"].includes(e.code ?? "")) return "Le serveur d'e-mails ne répond pas. Réessayez, puis vérifiez SMTP_HOST ou SMTP_URL.";
  if (e.code === "EENVELOPE") return "Le serveur refuse l'adresse d'envoi ou l'adresse de destination.";
  return "L'e-mail n'est pas parti.";
}
