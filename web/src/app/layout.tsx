import type { Metadata, Viewport } from "next";
import { Lora, Poppins } from "next/font/google";
import { Toaster } from "@/components/toaster";
import { SITE_URL } from "@/lib/site";
import "./globals.css";
import "./video.css";
import "./blog.css";
import "./home.css";
import "./don.css";

const poppins = Poppins({ subsets: ["latin", "latin-ext"], weight: ["400", "600", "800"] });
const lora = Lora({ subsets: ["latin", "latin-ext"], weight: "variable", variable: "--serif" });

const description = "Porte ta croix et suis moi. WebTV chrétienne inspirante et actions caritatives pour les enfants.";
export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: "Children's Fruit — WebTV & Charité", template: "%s — Children's Fruit" },
  description,
  openGraph: { siteName: "Children's Fruit", locale: "fr_FR", type: "website", images: ["/accueil/partage.jpg"] },
  twitter: { card: "summary_large_image" },
};
export const viewport: Viewport = { themeColor: "#ffffff" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fr">
      <body id="haut" className={`${poppins.className} ${lora.variable}`}>
        <a className="skip" href="#contenu">Aller au contenu</a>
        {children}
        <Toaster />
      </body>
    </html>
  );
}
