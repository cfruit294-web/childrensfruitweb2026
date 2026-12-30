import type { Metadata, Viewport } from "next";
import { Poppins } from "next/font/google";
import { Footer } from "@/components/footer";
import { Header } from "@/components/header";
import { SITE_URL } from "@/lib/site";
import "./globals.css";

const poppins = Poppins({ subsets: ["latin", "latin-ext"], weight: ["400", "600", "800"] });

const description = "Porte ta croix et suis moi. WebTV chrétienne inspirante et actions caritatives pour les enfants.";
export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: "Children's Fruit — WebTV & Charité", template: "%s — Children's Fruit" },
  description,
  openGraph: { siteName: "Children's Fruit", locale: "fr_FR", type: "website", images: ["/mission.webp"] },
};
export const viewport: Viewport = { themeColor: "#006837" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fr">
      <body className={poppins.className}>
        <a className="skip" href="#contenu">Aller au contenu</a>
        <Header />
        <main id="contenu">{children}</main>
        <Footer />
      </body>
    </html>
  );
}
