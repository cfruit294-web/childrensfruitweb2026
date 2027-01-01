/** Stockage des vidéos et des PDF : Cloudflare R2, ou tout service compatible S3. */
export function storageConfig(env: Record<string, string | undefined>) {
  const endpoint = (env.R2_ENDPOINT || (env.R2_ACCOUNT_ID ? `https://${env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com` : "")).trim().replace(/\/+$/, ""), key = env.R2_ACCESS_KEY_ID?.trim(), secret = env.R2_SECRET_ACCESS_KEY?.trim(), bucket = env.R2_BUCKET?.trim();
  return endpoint && key && secret && bucket && URL.canParse(endpoint) ? { endpoint, key, secret, bucket } : null;
}
/** Seule adresse extérieure ajoutée aux règles du navigateur. */
export const storageOrigin = () => { const c = storageConfig(process.env); return c ? new URL(c.endpoint).origin : ""; };
