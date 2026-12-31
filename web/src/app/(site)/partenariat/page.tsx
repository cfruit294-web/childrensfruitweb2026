import type { Metadata } from "next";
import Link from "next/link";
import { Breadcrumb, JsonLd } from "@/components/blog/breadcrumb";
import { ContactForm } from "@/components/contact-form";
import { PHONE, SITE_URL } from "@/lib/site";
import { ORGANIZATION } from "@/lib/structured";
import { pageMeta } from "@/lib/seo";
import { Explore } from "@/components/explore";

export const metadata: Metadata = pageMeta({
  title: "Contact, bénévolat et partenariat",
  description: "Écrivez à Children's Fruit à Riviera, Abidjan. Devenez bénévole ou partenaire et participez à l'éducation chrétienne des enfants et des jeunes.",
  path: "/partenariat",
});

export default function Page() {
  return (
    <>
      <JsonLd data={{ "@context": "https://schema.org", "@type": "ContactPage", name: "Contact", url: `${SITE_URL}/partenariat`, inLanguage: "fr", mainEntity: ORGANIZATION }} />
      <header className="h-page navy"><div className="container"><h1>Construisons ensemble</h1><p>Une question, une idée, un partenariat ? Parlons-en.</p><Breadcrumb items={[{ name: "Accueil", href: "/" }, { name: "Contact", href: "/partenariat" }]} /></div></header>
      <section className="container section join">
        <h2>Devenir bénévole ou partenaire</h2>
        <p>Créez votre compte et confirmez votre e-mail. Votre espace s&apos;ouvre après la validation de notre équipe.</p>
        <p className="actions"><Link href="/connexion/creer-un-compte?type=benevole" className="btn btn-green">Devenir bénévole</Link><Link href="/connexion/creer-un-compte?type=partenaire" className="btn btn-orange">Devenir partenaire</Link><Link href="/connexion" className="btn btn-outline">Ouvrir mon espace</Link></p>
      </section>
      <div className="container section split top">
        <ContactForm />
        <div>
          <iframe
            className="map"
            src="https://www.openstreetmap.org/export/embed.html?bbox=-4.0100%2C5.3450%2C-3.9300%2C5.4050&layer=mapnik&marker=5.3750%2C-3.9680"
            title="Carte : Children's Fruit, Riviera, Abidjan"
            loading="lazy"
          />
          <address>
            <strong>Children&apos;s Fruit</strong><br />Riviera, Abidjan, Côte d&apos;Ivoire<br />
            <a href={`tel:${PHONE.replaceAll(" ", "")}`}>{PHONE}</a>
          </address>
        </div>
      </div>
      <Explore pages={["aPropos", "programmes", "don", "evenements"]} />
    </>
  );
}
