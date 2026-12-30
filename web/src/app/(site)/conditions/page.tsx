import type { Metadata } from "next";
import Link from "next/link";
import { pageMeta } from "@/lib/seo";
import { Breadcrumb } from "@/components/blog/breadcrumb";
import { Explore } from "@/components/explore";

export const metadata: Metadata = pageMeta({
  title: "Conditions d'utilisation",
  description: "Les règles du site de Children's Fruit : usage des textes, photos et vidéos, annonce des dons, décharges et liens vers les autres services.",
  path: "/conditions",
});

export default function Page() {
  return (
    <>
      <header className="h-page navy"><div className="container"><h1>Conditions d&apos;utilisation</h1><Breadcrumb items={[{ name: "Accueil", href: "/" }, { name: "Conditions d'utilisation", href: "/conditions" }]} /></div></header>
      <div className="container section narrow">
        <h2>Le site</h2>
        <p>Ce site présente Children&apos;s Fruit, organisation chrétienne à but non lucratif basée à Riviera, Abidjan, Côte d&apos;Ivoire. Son accès est libre et gratuit.</p>
        <h2>Les contenus</h2>
        <p>Les textes, photos et vidéos sont proposés pour un usage personnel. Vous pouvez partager les liens librement. Pour réutiliser un contenu, <Link href="/partenariat">demandez-nous d&apos;abord l&apos;autorisation</Link>.</p>
        <h2>Les dons</h2>
        <p>Aucun paiement n&apos;est effectué sur ce site. Sur la page <Link href="/don">Faire un don</Link>, vous annoncez votre don, puis vous l&apos;envoyez avec un moyen de paiement indiqué par notre équipe. Vérifiez toujours le nom du bénéficiaire avant d&apos;envoyer.</p>
        <p>Une annonce n&apos;est pas un don reçu. La décharge est établie seulement après vérification de la réception de l&apos;argent. Elle confirme le don ; ce n&apos;est pas une attestation fiscale. Chacun peut <Link href="/decharge">vérifier une décharge</Link> avec son numéro.</p>
        <h2>Les liens extérieurs</h2>
        <p>Le site renvoie vers YouTube, WhatsApp, Facebook et TikTok. Ces services ont leurs propres règles, dont nous ne sommes pas responsables.</p>
        <h2>Vos informations</h2>
        <p>Consultez notre <Link href="/confidentialite">politique de confidentialité</Link>.</p>
      </div>
      <Explore pages={["aPropos", "don", "partenariat"]} />
    </>
  );
}
