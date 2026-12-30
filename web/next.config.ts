import type { NextConfig } from "next";

const isDev = process.env.NODE_ENV === "development";

// Le site n'autorise que lui-même, le lecteur YouTube et la carte OpenStreetMap.
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data:",
  "font-src 'self'",
  `connect-src 'self'${isDev ? " ws:" : ""}`,
  "frame-src https://www.youtube-nocookie.com https://www.openstreetmap.org",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
  ...(isDev ? [] : ["upgrade-insecure-requests"]),
].join("; ");

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // Lus à la demande : les articles, les polices et le logo des décharges doivent accompagner les pages en ligne.
  outputFileTracingIncludes: { "/**": ["./src/content/blog/**/*", "./src/assets/**/*"] },
  // La base embarquée ne sert que sur un PC : en ligne, le site utilise DATABASE_URL.
  serverExternalPackages: ["@electric-sql/pglite"],
  ...(process.env.VERCEL ? { outputFileTracingExcludes: { "/**": ["./node_modules/@electric-sql/**/*"] } } : {}),
  // Preuves et factures : 4 Mo au maximum par fichier.
  experimental: { serverActions: { bodySizeLimit: "4400kb" } },
  images: {
    remotePatterns: [{ protocol: "https", hostname: "i.ytimg.com", pathname: "/vi/**" }],
  },
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "Content-Security-Policy", value: csp },
          { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          // YouTube refuse les lecteurs intégrés sans référent.
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=()" },
        ],
      },
    ];
  },
  async redirects() {
    // Anciennes pages réservées aux membres, pas encore refaites.
    const join = ["benevole", "partenaire"].map((type) => ({ source: "/partenariat", has: [{ type: "query" as const, key: "sujet", value: type }], destination: `/connexion/creer-un-compte?type=${type}`, permanent: false }));
    // Sur ce PC : YouTube refuse la plupart des vidéos si le site est ouvert par 127.0.0.1. localhost convient.
    const local = { source: "/:path*", has: [{ type: "header" as const, key: "host", value: "127\\.0\\.0\\.1:3100" }], destination: "http://localhost:3100/:path*", permanent: false };
    return [local, ...join, ...["/communaute", "/bibliotheque/:path*", "/dashboard/:path*", "/accounts/:path*", "/inscription", "/admin/:path*"].map(
      (source) => ({ source, destination: "/", permanent: false }),
    )];
  },
};

export default nextConfig;
