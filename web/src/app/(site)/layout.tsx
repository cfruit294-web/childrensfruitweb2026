import { Footer } from "@/components/footer";
import { Header } from "@/components/header";

// Garde l'année du pied de page à jour.
export const revalidate = 86400;

export default function SiteLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <Header />
      <main id="contenu">{children}</main>
      <Footer />
    </>
  );
}
