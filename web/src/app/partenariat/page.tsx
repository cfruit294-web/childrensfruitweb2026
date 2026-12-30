import type { Metadata } from "next";
import { ContactForm } from "@/components/contact-form";
import { PHONE } from "@/lib/site";

export const metadata: Metadata = { title: "Contact et partenariat", description: "Contactez Children's Fruit à Abidjan ou devenez partenaire.", alternates: { canonical: "/partenariat" } };

export default function Page() {
  return (
    <>
      <section className="page-head"><div className="container"><h1>Construisons ensemble</h1><p>Une question, une idée, un partenariat ? Parlons-en.</p></div></section>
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
    </>
  );
}
