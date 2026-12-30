const plain = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const COMMON = /^(?:password|motdepasse|azerty(?:uiop)?|qwerty(?:uiop)?|abcdef(?:gh)?|childrensfruit|abidjan|cotedivoire|jesus(?:christ)?|bienvenue|welcome|admin(?:istrateur)?|iloveyou|soleil|bonjour)+$/;

/** Un mot courant ou son propre nom, même suivi de chiffres : ce sont les premiers essais d'un pirate. */
export function weakPassword(password: string, about: string[] = []): boolean {
  const text = plain(password).replace(/[^a-z0-9]/g, ""), letters = text.replace(/[0-9]/g, "");
  if (new Set(password).size < 5 || (/^[0-9]+$/.test(text) && password.length < 16) || COMMON.test(letters)) return true;
  const own = about.flatMap((a) => plain(a).split("@")[0].split(/[^a-z]+/)).filter((w) => w.length >= 4);
  const rest = own.reduce((s, w) => s.replaceAll(w, ""), letters);
  return rest !== letters && rest.length < 4;
}
