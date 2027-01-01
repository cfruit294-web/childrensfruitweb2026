import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/site";

export default function robots(): MetadataRoute.Robots {
  // /connexion reste lisible : la page demande elle-même à ne pas être affichée dans les résultats.
  const members = ["/espace", "/don/suivi/", "/newsletter/", "/invitation/", "/accord-parental/", "/formations/*/", "/installation", "/connexion?retour="];
  return { rules: { userAgent: "*", allow: "/", disallow: ["/gestion", "/api/", ...members, ...members.map((p) => (p === "/formations/*/" ? "/en/classroom/*/" : `/en${p}`))] }, sitemap: `${SITE_URL}/sitemap.xml` };
}
