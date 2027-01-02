import type { NextConfig } from "next";
import { csp } from "./src/lib/csp";

// Ces pages reçoivent une règle plus stricte, avec un code à usage unique : voir src/proxy.ts.
const PRIVATE = "gestion|espace|connexion|installation|invitation|accord-parental|(?:formations|classroom)/[^/]+/[^/]+(?:/[^/]+)?";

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
      { source: `/((?!(?:en/)?(?:${PRIVATE})(?:/|$)).*)`, headers: [{ key: "Content-Security-Policy", value: csp() }] },
      {
        source: "/(.*)",
        headers: [
          { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
          { key: "X-Permitted-Cross-Domain-Policies", value: "none" },
          { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          // YouTube refuse les lecteurs intégrés sans référent.
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), usb=(), serial=(), bluetooth=(), hid=(), midi=(), display-capture=(), browsing-topics=()" },
        ],
      },
    ];
  },
  // Les adresses françaises n'ont pas de préfixe : /blog affiche src/app/[lang]/…/blog avec lang = fr. En anglais, « Formations » s'appelle « Classroom ».
  async rewrites() {
    return [
      // Deux règles : avec :path* seul, Vercel cherche « /en/formations/ » et répond 500 aux changements de page.
      { source: "/en/classroom", destination: "/en/formations" },
      { source: "/en/classroom/:path+", destination: "/en/formations/:path+" },
      { source: "/", destination: "/fr" },
      { source: "/:path((?!(?:en|fr|gestion|api|media|_next)(?:/|$)).*)", destination: "/fr/:path" },
    ];
  },
  async redirects() {
    // Anciennes pages réservées aux membres, pas encore refaites.
    const join = ["benevole", "partenaire"].map((type) => ({ source: "/partenariat", has: [{ type: "query" as const, key: "sujet", value: type }], destination: `/connexion/creer-un-compte?type=${type}`, permanent: false }));
    // Sur ce PC : YouTube refuse la plupart des vidéos si le site est ouvert par 127.0.0.1. localhost convient.
    const local = { source: "/:path*", has: [{ type: "header" as const, key: "host", value: "127\\.0\\.0\\.1:3100" }], destination: "http://localhost:3100/:path*", permanent: false };
    const moved = [["/classroom/:path*", "/en/classroom/:path*"], ["/en/formations/:path*", "/en/classroom/:path*"], ["/blog/:slug/en", "/en/blog/:slug"], ["/a-propos/rancy-kaizer/en", "/en/a-propos/rancy-kaizer"], ["/fr/:path*", "/:path*"], ["/en/gestion/:path*", "/gestion/:path*"]].map(([source, destination]) => ({ source, destination, permanent: true }));
    return [local, ...join, ...moved, ...["/communaute", "/bibliotheque/:path*", "/dashboard/:path*", "/accounts/:path*", "/inscription", "/admin/:path*"].map(
      (source) => ({ source, destination: "/", permanent: false }),
    )];
  },
};

export default nextConfig;
