import type { Metadata, Viewport } from "next";
import { cookies } from "next/headers";
import Image from "next/image";
import { Document } from "@/components/document";
import { Icon } from "@/components/video/icon";
import { SITE_URL } from "@/lib/site";
import "../gestion/admin.css";

export const viewport: Viewport = { themeColor: "#14294b" };
export const metadata: Metadata = { metadataBase: new URL(SITE_URL), title: { default: "Administration", template: "%s — Administration Children's Fruit" }, robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

/** La porte de l'administration : ni menu du site, ni menu de gestion. */
export default async function Layout({ children }: { children: React.ReactNode }) {
  const theme = (await cookies()).get("cf_theme")?.value === "dark" ? "dark" : "light";
  return (
    <Document lang="fr">
      <div className="don adm a-door" data-theme={theme}>
        <main id="contenu">
          <Image className="a-door-logo" src="/logo.webp" alt="Children's Fruit" width={182} height={52} priority />
          <p className="a-door-tag"><Icon name="shield" /> Administration</p>
          {children}
        </main>
        {/* Autre cadre de page : un lien simple suffit. */}
        <p className="a-door-out"><a href="/">Retour au site public</a></p>
      </div>
    </Document>
  );
}
