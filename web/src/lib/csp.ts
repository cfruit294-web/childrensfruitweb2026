import { storageOrigin } from "./storage-config";

/** Ce que le navigateur a le droit de charger : le site lui-même, le lecteur YouTube, la carte OpenStreetMap et le stockage des leçons. */
export function csp(nonce?: string): string {
  const files = storageOrigin(), dev = process.env.NODE_ENV === "development";
  return [
    "default-src 'self'",
    // Avec un code à usage unique, un script glissé dans la page par un pirate ne démarre pas.
    `script-src 'self' ${nonce ? `'nonce-${nonce}' 'strict-dynamic'` : "'unsafe-inline'"}${dev ? " 'unsafe-eval'" : ""}`,
    "script-src-attr 'none'",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data:",
    "font-src 'self'",
    `connect-src 'self'${files && ` ${files}`}${dev ? " ws:" : ""}`,
    `media-src 'self' blob:${files && ` ${files}`}`,
    "worker-src 'self'", // lecteur PDF : il suit la règle des pages publiques, d'où le stockage dans les deux
    "frame-src https://www.youtube-nocookie.com https://www.openstreetmap.org",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    ...(dev || files.startsWith("http:") ? [] : ["upgrade-insecure-requests"]), // « http: » : faux stockage des essais, sur ce PC
  ].join("; ");
}
