import { speak, to } from "@/lib/lang";
import { getLang, getSay } from "@/lib/lang-server";
import type { Metadata } from "next";
import Link from "@/components/link";
import { Breadcrumb, JsonLd } from "@/components/blog/breadcrumb";
import { ContactForm } from "@/components/contact-form";
import { PHONE, SITE_URL } from "@/lib/site";
import { organization } from "@/lib/structured";
import { pageMeta } from "@/lib/seo";
import { Explore } from "@/components/explore";

export async function generateMetadata(): Promise<Metadata> {
  const say = await getSay();
  return pageMeta({
    title: say("Contact, bénévolat et partenariat", "Contact, volunteering and partnership"),
    description: say("Écrivez à Children's Fruit à Riviera, Abidjan. Devenez bénévole ou partenaire et participez à l'éducation chrétienne des enfants et des jeunes.", "Write to Children's Fruit in Riviera, Abidjan. Become a volunteer or partner and take part in the Christian education of children and young people."),
    path: "/partenariat",
  });
}

export default async function Page() {
  const lang = await getLang(), say = speak(lang);
  return (
    <>
      <JsonLd data={{ "@context": "https://schema.org", "@type": "ContactPage", name: "Contact", url: SITE_URL + to(lang, "/partenariat"), inLanguage: lang, mainEntity: organization(lang) }} />
      <header className="h-page navy"><div className="container"><h1>{say("Construisons ensemble", "Let's build together")}</h1><p>{say("Une question, une idée, un partenariat ? Parlons-en.", "A question, an idea, a partnership? Let's talk.")}</p><Breadcrumb items={[{ name: say("Accueil", "Home"), href: "/" }, { name: "Contact", href: "/partenariat" }]} /></div></header>
      <section className="container section join">
        <h2>{say("Devenir bénévole ou partenaire", "Become a volunteer or partner")}</h2>
        <p>{say("Créez votre compte et confirmez votre e-mail. Votre espace s'ouvre après la validation de notre équipe.", "Create your account and confirm your e-mail. Your space opens once our team has approved it.")}</p>
        <p className="actions"><Link href="/connexion/creer-un-compte?type=benevole" className="btn btn-green">{say("Devenir bénévole", "Become a volunteer")}</Link><Link href="/connexion/creer-un-compte?type=partenaire" className="btn btn-orange">{say("Devenir partenaire", "Become a partner")}</Link><Link href="/connexion" className="btn btn-outline">{say("Ouvrir mon espace", "Open my space")}</Link></p>
      </section>
      <div className="container section split top">
        <ContactForm />
        <div>
          <iframe
            className="map"
            src="https://www.openstreetmap.org/export/embed.html?bbox=-4.0100%2C5.3450%2C-3.9300%2C5.4050&layer=mapnik&marker=5.3750%2C-3.9680"
            title={say("Carte : Children's Fruit, Riviera, Abidjan", "Map: Children's Fruit, Riviera, Abidjan")}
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
