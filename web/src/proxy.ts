import { NextResponse, type NextRequest } from "next/server";
import { csp } from "@/lib/csp";

/**
 * Pages privées : chaque affichage reçoit un code neuf, et seuls les scripts qui le portent démarrent.
 * Les droits ne dépendent pas de ce fichier : chaque page et chaque opération les revérifie.
 */
export function proxy(request: NextRequest) {
  const policy = csp(Buffer.from(crypto.randomUUID()).toString("base64"));
  const headers = new Headers(request.headers);
  headers.set("Content-Security-Policy", policy); // Next.js y lit le code et le pose sur ses scripts
  const response = NextResponse.next({ request: { headers } });
  response.headers.set("Content-Security-Policy", policy);
  response.headers.set("Cross-Origin-Resource-Policy", "same-origin");
  response.headers.set("X-Robots-Tag", "noindex");
  return response;
}

// Même liste que PRIVATE dans next.config.ts. /don reste visible dans Google : il a son propre réglage.
export const config = { matcher: ["/gestion/:path*", "/espace/:path*", "/connexion/:path*", "/installation/:path*", "/invitation/:path*"] };
