import { NextResponse, type NextRequest } from "next/server";
import { csp } from "@/lib/csp";
import { adminOpen } from "@/lib/place";

const CLOSED = `<!doctype html><html lang="fr"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Accès refusé</title><body style="font:18px/1.6 system-ui,sans-serif;max-width:32rem;margin:15vh auto;padding:0 1rem"><h1>Accès refusé</h1><p>L'administration n'est pas ouverte depuis cet endroit.</p><p><a href="/">Retour au site public</a></p></body></html>`;

/**
 * Pages privées : chaque affichage reçoit un code neuf, et seuls les scripts qui le portent démarrent.
 * Les droits ne dépendent pas de ce fichier : chaque page et chaque opération les revérifie.
 * Seule exception : l'administration ne répond pas hors des pays autorisés. getUser refait ce contrôle pour chaque compte de l'équipe.
 */
export function proxy(request: NextRequest) {
  if (/^\/(en\/)?(gestion|installation)(\/|$)/.test(request.nextUrl.pathname) && !adminOpen(request.headers)) return new NextResponse(CLOSED, { status: 403, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", "X-Robots-Tag": "noindex" } });
  const policy = csp(Buffer.from(crypto.randomUUID()).toString("base64"));
  const headers = new Headers(request.headers);
  headers.set("Content-Security-Policy", policy); // Next.js y lit le code et le pose sur ses scripts
  const response = NextResponse.next({ request: { headers } });
  response.headers.set("Content-Security-Policy", policy);
  response.headers.set("Cross-Origin-Resource-Policy", "same-origin");
  response.headers.set("X-Robots-Tag", "noindex");
  return response;
}

// Même liste que PRIVATE dans next.config.ts, en français puis sous /en. /don reste visible dans Google : il a son propre réglage.
export const config = { matcher: [
  "/gestion/:path*", "/espace/:path*", "/connexion/:path*", "/installation/:path*", "/invitation/:path*", "/accord-parental/:path*", "/formations/:cours/:lecon/:path*",
  "/en/espace/:path*", "/en/connexion/:path*", "/en/installation/:path*", "/en/invitation/:path*", "/en/accord-parental/:path*", "/en/classroom/:cours/:lecon/:path*",
] };
