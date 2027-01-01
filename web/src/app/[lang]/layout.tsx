import type { Metadata, Viewport } from "next";
import { Document } from "@/components/document";
import { getLang } from "@/lib/lang-server";
import { speak } from "@/lib/lang";
import { ogLocale } from "@/lib/seo";
import { SITE_URL } from "@/lib/site";

// Garde l'année du pied de page à jour.
export const revalidate = 86400;
export const generateStaticParams = () => [{ lang: "fr" }, { lang: "en" }];

export async function generateMetadata(): Promise<Metadata> {
  const lang = await getLang(), say = speak(lang);
  return {
    metadataBase: new URL(SITE_URL),
    title: { default: say("Children's Fruit — WebTV & Charité", "Children's Fruit — Web TV & Charity"), template: "%s — Children's Fruit" },
    description: say("Porte ta croix et suis moi. WebTV chrétienne inspirante et actions caritatives pour les enfants.", "Take up your cross and follow me. Inspiring Christian Web TV and charity work for children."),
    openGraph: { siteName: "Children's Fruit", locale: ogLocale(lang), type: "website", images: ["/accueil/partage.jpg"] },
    twitter: { card: "summary_large_image" },
  };
}
export const viewport: Viewport = { themeColor: "#ffffff" };

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  return <Document lang={await getLang()}>{children}</Document>;
}
