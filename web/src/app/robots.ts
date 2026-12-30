import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/site";

export default function robots(): MetadataRoute.Robots {
  // /connexion reste lisible : la page demande elle-même à ne pas être affichée dans les résultats.
  return { rules: { userAgent: "*", allow: "/", disallow: ["/gestion", "/espace", "/don/suivi/", "/newsletter/", "/invitation/", "/installation", "/connexion?retour=", "/api/"] }, sitemap: `${SITE_URL}/sitemap.xml` };
}
