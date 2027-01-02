import { speak, type Lang } from "@/lib/lang";
import { SITE_NAME, SITE_URL, WHATSAPP_CONTACT, WHATSAPP_DONATION } from "@/lib/site";

/** Modèle unique de tous les e-mails : le message, puis la signature (logo, équipe, WhatsApp de l'administration). */
export const LOGO_CID = "logo@childrensfruit";
const NUMBERS = [WHATSAPP_DONATION, WHATSAPP_CONTACT];
const shown = (n: string) => `+${n.slice(0, 3)} ${n.slice(3).replace(/(\d\d)(?=\d)/g, "$1 ")}`;
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const FONT = "font-family:Poppins,Segoe UI,Arial,sans-serif";
const link = (href: string, label: string) => `<a href="${esc(href)}" style="color:#006837">${esc(label)}</a>`;
/** Seules les adresses du site deviennent des liens : un nom ou un texte saisi par quelqu'un ne peut pas en ajouter. */
const line = (s: string) => s.split(/(https:\/\/[^\s<>"']+[^\s<>"'.,;:!?)])/).map((p) => (p.startsWith(`${SITE_URL}/`) ? link(p, p) : esc(p))).join("");
function block(s: string) {
  const code = /^(.{1,40}?) ?: (\d{6})$/.exec(s); // « Votre code : 123456 » : en grand, facile à recopier
  return code ? `<p style="margin:0 0 6px">${esc(code[1])}</p><p style="margin:0 0 20px;padding:14px;background:#e8f5ee;border-radius:10px;text-align:center;font-size:32px;font-weight:700;letter-spacing:8px;color:#004d29">${code[2]}</p>`
    : `<p style="margin:0 0 16px">${s.split("\n").map(line).join("<br>")}</p>`;
}

export function mailBody(m: { title?: string; body: string; link?: string; lang?: Lang }): { text: string; html: string } {
  const lang = m.lang ?? "fr", say = speak(lang), team = say(`L'équipe ${SITE_NAME}`, `The ${SITE_NAME} team`), reach = say("Joindre l'administration par WhatsApp", "Contact our office on WhatsApp"), site = SITE_URL.replace("https://", ""), colon = say(" :", ":");
  const text = [m.title, m.body, m.link, `--\n${team}\n${reach}${colon}\n${NUMBERS.map(shown).join("\n")}\n${SITE_URL}`].filter(Boolean).join("\n\n");
  const html = `<!doctype html><html lang="${lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"></head><body style="margin:0;padding:0;background:#f4f6f5">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f4f6f5"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-radius:14px;border-top:5px solid #006837">
<tr><td style="padding:28px 28px 12px;${FONT};font-size:16px;line-height:1.6;color:#24292f">
${m.title ? `<h1 style="margin:0 0 16px;font-size:21px;line-height:1.35;color:#0c1f3a">${esc(m.title)}</h1>` : ""}${m.body.split(/\n{2,}/).filter(Boolean).map(block).join("")}${m.link ? `<p style="margin:8px 0 20px"><a href="${esc(m.link)}" style="display:inline-block;padding:12px 26px;background:#006837;border-radius:999px;color:#ffffff;font-weight:600;text-decoration:none">${say("Ouvrir", "Open")}</a></p>` : ""}
</td></tr>
<tr><td style="padding:0 28px 28px;${FONT};font-size:14px;line-height:1.7;color:#57606a">
<div style="border-top:1px solid #e2e6ea;padding-top:20px"><img src="cid:${LOGO_CID}" width="175" height="50" alt="${esc(SITE_NAME)}" style="display:block;border:0;margin:0 0 12px"><strong style="color:#0c1f3a;font-size:15px">${esc(team)}</strong><br>${esc(reach + colon)}<br>${NUMBERS.map((n) => link(`https://wa.me/${n}`, shown(n))).join("<br>")}<br>${link(SITE_URL, site)}</div>
</td></tr></table></td></tr></table></body></html>`;
  return { text, html };
}
