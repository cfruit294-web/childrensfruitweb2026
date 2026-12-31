import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { Breadcrumb, JsonLd } from "@/components/blog/breadcrumb";
import { MissionPillars } from "@/components/home/mission-pillars";
import { TeamSection } from "@/components/home/team-section";
import { pageMeta } from "@/lib/seo";
import { SITE_URL } from "@/lib/site";
import { ORGANIZATION } from "@/lib/structured";
import { Explore } from "@/components/explore";

export const metadata: Metadata = pageMeta({
  title: "Qui sommes-nous ? Mission et équipe",
  description: "Children's Fruit est une organisation chrétienne d'Abidjan. Elle éduque enfants, adolescents et jeunes par la Parole de Dieu, le mentorat et l'audiovisuel.",
  path: "/a-propos",
});

export default function Page() {
  return (
    <>
      <JsonLd data={{ "@context": "https://schema.org", "@type": "AboutPage", name: "Qui sommes-nous ?", url: `${SITE_URL}/a-propos`, inLanguage: "fr", mainEntity: ORGANIZATION }} />
      <header className="h-page navy"><div className="container"><h1>À propos de Children&apos;s Fruit</h1><Breadcrumb items={[{ name: "Accueil", href: "/" }, { name: "À propos", href: "/a-propos" }]} /></div></header>
      <section className="section">
        <div className="container split">
          <div>
            <h2>Notre mission</h2>
            <p>Children&apos;s Fruit est une organisation chrétienne à but non lucratif, basée à Abidjan, en Côte d&apos;Ivoire. Notre mission est de former des modèles inspirants pour les générations à venir.</p>
            <p>Nous explorons la Parole de Dieu pour guider les enfants, les adolescents et les jeunes adultes, et nous encourageons chacun à persévérer dans la foi.</p>
            <p>Pour cela, nous produisons des films et des séries, nous proposons des enseignements, et nous organisons des vacances bibliques et des concerts.</p>
            <p className="actions"><Link href="/programmes" className="btn btn-green">Voir nos programmes</Link><Link href="/webtv" className="btn btn-outline">Regarder la Web TV</Link></p>
          </div>
          <Image src="/accueil/choeur.webp" alt="Le chœur de Children's Fruit sur scène" width={1800} height={1197} sizes="(max-width: 1000px) 100vw, 560px" className="rounded" />
        </div>
      </section>
      <div className="section tint h-pillars-page"><MissionPillars /></div>
      <TeamSection />
      <section className="section tint">
        <div className="container center">
          <h2>Marchons ensemble</h2>
          <p>Bénévole, partenaire ou donateur : il y a une place pour vous.</p>
          <p className="actions center"><Link href="/connexion/creer-un-compte?type=benevole" className="btn btn-green">Devenir bénévole</Link><Link href="/don" className="btn btn-orange">Faire un don</Link></p>
        </div>
      </section>
      <Explore pages={["evenements", "blog", "webtv", "partenariat"]} />
    </>
  );
}
