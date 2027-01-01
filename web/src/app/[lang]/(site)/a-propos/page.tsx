import { speak, to } from "@/lib/lang";
import { getLang, getSay } from "@/lib/lang-server";
import type { Metadata } from "next";
import Image from "next/image";
import Link from "@/components/link";
import { Breadcrumb, JsonLd } from "@/components/blog/breadcrumb";
import { MissionPillars } from "@/components/home/mission-pillars";
import { TeamSection } from "@/components/home/team-section";
import { pageMeta } from "@/lib/seo";
import { SITE_URL } from "@/lib/site";
import { organization } from "@/lib/structured";
import { Explore } from "@/components/explore";

export async function generateMetadata(): Promise<Metadata> {
  const say = await getSay();
  return pageMeta({
    title: say("Qui sommes-nous ? Mission et équipe", "Who we are: mission and team"),
    description: say("Children's Fruit est une organisation chrétienne d'Abidjan. Elle éduque enfants, adolescents et jeunes par la Parole de Dieu, le mentorat et l'audiovisuel.", "Children's Fruit is a Christian organisation in Abidjan. It educates children, teenagers and young people through the Word of God, mentoring and film."),
    path: "/a-propos",
  });
}

export default async function Page() {
  const lang = await getLang(), say = speak(lang);
  return (
    <>
      <JsonLd data={{ "@context": "https://schema.org", "@type": "AboutPage", name: say("Qui sommes-nous ?", "Who we are"), url: SITE_URL + to(lang, "/a-propos"), inLanguage: lang, mainEntity: organization(lang) }} />
      <header className="h-page navy"><div className="container"><h1>{say("À propos de Children's Fruit", "About Children's Fruit")}</h1><Breadcrumb items={[{ name: say("Accueil", "Home"), href: "/" }, { name: say("À propos", "About"), href: "/a-propos" }]} /></div></header>
      <section className="section">
        <div className="container split">
          <div>
            <h2>{say("Notre mission", "Our mission")}</h2>
            <p>{say("Children's Fruit est une organisation chrétienne à but non lucratif, basée à Abidjan, en Côte d'Ivoire. Notre mission est de former des modèles inspirants pour les générations à venir.", "Children's Fruit is a non-profit Christian organisation based in Abidjan, Côte d'Ivoire. Our mission is to raise inspiring role models for the generations to come.")}</p>
            <p>{say("Nous explorons la Parole de Dieu pour guider les enfants, les adolescents et les jeunes adultes, et nous encourageons chacun à persévérer dans la foi.", "We explore the Word of God to guide children, teenagers and young adults, and we encourage everyone to persevere in faith.")}</p>
            <p>{say("Pour cela, nous produisons des films et des séries, nous proposons des enseignements, et nous organisons des vacances bibliques et des concerts.", "To do this, we produce films and series, offer teachings, and organise holiday Bible camps and concerts.")}</p>
            <p className="actions"><Link href="/programmes" className="btn btn-green">{say("Voir nos programmes", "See our programmes")}</Link><Link href="/webtv" className="btn btn-outline">{say("Regarder la Web TV", "Watch the Web TV")}</Link></p>
          </div>
          <Image src="/accueil/choeur.webp" alt={say("Le chœur de Children's Fruit sur scène", "The Children's Fruit choir on stage")} width={1800} height={1197} sizes="(max-width: 1000px) 100vw, 560px" className="rounded" />
        </div>
      </section>
      <div className="section tint h-pillars-page"><MissionPillars /></div>
      <TeamSection />
      <section className="section tint">
        <div className="container center">
          <h2>{say("Marchons ensemble", "Let's walk together")}</h2>
          <p>{say("Bénévole, partenaire ou donateur : il y a une place pour vous.", "Volunteer, partner or donor: there is a place for you.")}</p>
          <p className="actions center"><Link href="/connexion/creer-un-compte?type=benevole" className="btn btn-green">{say("Devenir bénévole", "Become a volunteer")}</Link><Link href="/don" className="btn btn-orange">{say("Faire un don", "Donate")}</Link></p>
        </div>
      </section>
      <Explore pages={["evenements", "blog", "webtv", "partenariat"]} />
    </>
  );
}
