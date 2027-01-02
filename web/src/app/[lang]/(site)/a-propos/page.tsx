import { speak, to, type Say } from "@/lib/lang";
import { getLang, getSay } from "@/lib/lang-server";
import type { Metadata } from "next";
import Image from "next/image";
import Link from "@/components/link";
import { Breadcrumb, JsonLd } from "@/components/blog/breadcrumb";
import { MissionPillars } from "@/components/home/mission-pillars";
import { TeamSection } from "@/components/home/team-section";
import { pageMeta } from "@/lib/seo";
import { SITE_URL } from "@/lib/site";
import { organization, ORG } from "@/lib/structured";
import { COUNTRIES, history, mission, questions, reach, vision } from "@/lib/about";
import { Icon, type IconName } from "@/components/video/icon";
import { Explore } from "@/components/explore";

/** Jean 15, 1 à 5, texte exact : Louis Segond 1910 et World English Bible, libres de droits. */
const VERSES: [string, string][] = [
  ["Je suis le vrai cep, et mon Père est le vigneron.", "I am the true vine, and my Father is the farmer."],
  ["Tout sarment qui est en moi et qui ne porte pas de fruit, il le retranche ; et tout sarment qui porte du fruit, il l'émonde, afin qu'il porte encore plus de fruit.", "Every branch in me that doesn't bear fruit, he takes away. Every branch that bears fruit, he prunes, that it may bear more fruit."],
  ["Déjà vous êtes purs, à cause de la parole que je vous ai annoncée.", "You are already pruned clean because of the word which I have spoken to you."],
  ["Demeurez en moi, et je demeurerai en vous. Comme le sarment ne peut de lui-même porter du fruit, s'il ne demeure attaché au cep, ainsi vous ne le pouvez non plus, si vous ne demeurez en moi.", "Remain in me, and I in you. As the branch can't bear fruit by itself, unless it remains in the vine, so neither can you, unless you remain in me."],
  ["Je suis le cep, vous êtes les sarments. Celui qui demeure en moi et en qui je demeure porte beaucoup de fruit, car sans moi vous ne pouvez rien faire.", "I am the vine. You are the branches. He who remains in me, and I in him, the same bears much fruit, for apart from me you can do nothing."],
];

/** Les moyens d'y arriver, chacun vers la page qui le montre. */
const goals = (say: Say): { icon: IconName; title: string; text: string; href: string; label: string }[] => [
  { icon: "sun", title: say("Vacances bibliques", "Vacation Bible School"), text: say("Organiser des écoles bibliques de vacances, pour que les enfants découvrent la Parole de Dieu.", "Organise Vacation Bible Schools, so that children discover the Word of God."), href: "/programmes#vacances-bibliques", label: say("Les vacances bibliques", "Our holiday Bible camps") },
  { icon: "hands", title: say("Écoute et suivi", "Counselling and follow-up"), text: say("Aller vers les familles, écouter et conseiller, avec une équipe qui suit chaque enfant.", "Reach out to communities through counselling, with a team that follows up."), href: "/programmes#mentorat-des-jeunes", label: say("Le mentorat des jeunes", "Our youth mentoring") },
  { icon: "calendar", title: say("Concerts gospel", "Gospel concerts"), text: say("Organiser des concerts en faveur des enfants, pour répondre à leurs besoins précis.", "Hold gospel concerts in favour of unreached children, to respond to their specific needs."), href: "/evenements", label: say("Concerts et événements", "Concerts and events") },
  { icon: "film", title: say("Musique et télévision", "Music and television"), text: say("Produire des albums gospel et des programmes de télévision de qualité, porteurs de valeurs chrétiennes, avec un studio à Abidjan.", "Produce quality gospel albums and television programmes with Christian values, from a studio in Abidjan."), href: "/webtv", label: say("Regarder la Web TV", "Watch our Web TV") },
  { icon: "share", title: say("Diffusion dans toute l'Afrique", "Broadcasting across Africa"), text: say("Partager ces programmes par les chaînes de télévision, le satellite et les réseaux sociaux, et dans les églises, les écoles et les centres de jeunes.", "Share these programmes through television stations, satellite channels and social networks, and in churches, schools, youth and community centres."), href: "/partenariat", label: say("Devenir partenaire", "Become a partner") },
  { icon: "book", title: say("Une école pour les enfants", "A school for children"), text: say("Construire, avec des partenaires, une école gratuite et de qualité. C'est un projet : elle n'existe pas encore.", "Build a good and free school with the help of partners. This is a goal: the school does not exist yet."), href: "/don", label: say("Soutenir ce projet", "Support this goal") },
];

export async function generateMetadata(): Promise<Metadata> {
  const say = await getSay();
  return pageMeta({
    title: say("À propos : histoire, vision et mission", "About us: our story, vision and mission"),
    description: say("Né en 2004 à Abidjan, Children's Fruit fait connaître Christ aux enfants en Côte d'Ivoire, au Liberia et au Ghana. Notre histoire, vision et mission.", "Started in Abidjan in 2004, Children's Fruit helps children know Christ in Côte d'Ivoire, Liberia and Ghana. Discover our story, vision and mission."),
    path: "/a-propos",
  });
}

export default async function Page() {
  const lang = await getLang(), say = speak(lang), url = SITE_URL + to(lang, "/a-propos"), faq = questions(say);
  const summary = [["histoire", say("Notre histoire", "Our story")], ["vision", say("Vision", "Vision")], ["notre-mission", say("Mission", "Mission")], ["pays", say("Pays", "Countries")], ["objectifs", say("Objectifs", "Goals")], ["equipe", say("Équipe", "Team")], ["questions", say("Questions", "Questions")]];
  return (
    <>
      <JsonLd data={{ "@context": "https://schema.org", "@graph": [
        { "@type": "AboutPage", "@id": `${url}#page`, name: say("À propos de Children's Fruit", "About Children's Fruit"), description: history(say), url, inLanguage: lang, about: ORG, mainEntity: ORG },
        organization(lang),
        { "@type": "FAQPage", "@id": `${url}#questions`, url: `${url}#questions`, inLanguage: lang, about: ORG, mainEntity: faq.map((x) => ({ "@type": "Question", name: x.q, acceptedAnswer: { "@type": "Answer", text: x.a } })) },
      ] }} />
      <header className="h-page navy"><div className="container"><h1>{say("À propos de Children's Fruit", "About Children's Fruit")}</h1><Breadcrumb items={[{ name: say("Accueil", "Home"), href: "/" }, { name: say("À propos", "About"), href: "/a-propos" }]} /></div></header>
      <nav className="container h-toc" aria-label={say("Sur cette page", "On this page")}><ul className="filters">{summary.map(([id, label]) => <li key={id}><a href={`#${id}`}>{label}</a></li>)}</ul></nav>
      <section className="section">
        <div className="container split">
          <div>
            <h2>{say("Qui sommes-nous ?", "Who we are")}</h2>
            <p>{say("Children's Fruit est une organisation chrétienne à but non lucratif, basée à Abidjan, en Côte d'Ivoire. Depuis 2004, nous aidons les enfants et les jeunes à connaître Jésus-Christ et à grandir dans la foi.", "Children's Fruit is a non-profit Christian organisation based in Abidjan, Côte d'Ivoire. Since 2004, we have been helping children and young people to know Jesus Christ and grow in faith.")}</p>
            <p>{say("Les enfants sont la génération de demain. Nous voulons former des modèles inspirants, capables de faire avancer le Royaume de Dieu sur cette terre.", "Children are the future generation. We want to raise inspiring role models who will uplift the Kingdom of God on this earth.")}</p>
            <p>{lang === "fr" ? <>Pour cela, nous produisons des <Link href="/webtv/categorie/films">films chrétiens</Link> et des <Link href="/webtv/series">séries</Link>, nous proposons des <Link href="/webtv/categorie/enseignements">enseignements bibliques</Link> et des <Link href="/formations">formations gratuites</Link>, et nous organisons des <Link href="/programmes#vacances-bibliques">vacances bibliques</Link> et des <Link href="/evenements">concerts</Link>.</>
              : <>To do this, we produce <Link href="/webtv/categorie/films">Christian films</Link> and <Link href="/webtv/series">series</Link>, offer <Link href="/webtv/categorie/enseignements">Bible teachings</Link> and <Link href="/formations">free online courses</Link>, and organise <Link href="/programmes#vacances-bibliques">holiday Bible camps</Link> and <Link href="/evenements">concerts</Link>.</>}</p>
            <p className="actions"><Link href="/programmes" className="btn btn-green">{say("Voir nos programmes", "See our programmes")}</Link><Link href="/webtv" className="btn btn-outline">{say("Regarder la Web TV", "Watch the Web TV")}</Link></p>
          </div>
          <Image src="/accueil/choeur.webp" alt={say("Le chœur de Children's Fruit sur scène", "The Children's Fruit choir on stage")} width={1800} height={1197} sizes="(max-width: 1000px) 100vw, 560px" className="rounded" />
        </div>
      </section>
      <section className="section tint" id="histoire">
        <div className="container narrow">
          <h2>{say("Comment Children's Fruit est né", "How Children's Fruit came into existence")}</h2>
          <p>{lang === "fr" ? <>Tout commence en <strong>2004</strong>, dans le quartier Gobelet de Cocody, à <strong>Abidjan</strong>. Un groupe de jeunes femmes et de jeunes hommes voit le besoin d&apos;élever des enfants pour le Royaume de notre Seigneur Jésus-Christ. Ils fondent le <strong lang="en">Little Angel International Children&apos;s Ministry (LAICM)</strong>, qui s&apos;appelle aujourd&apos;hui <strong>Children&apos;s Fruit</strong>.</>
            : <>It all started in <strong>2004</strong>, in the Gobelet community of Cocody, in <strong>Abidjan</strong>, Côte d&apos;Ivoire. A group of young men and women saw the need to raise up godly children for the Kingdom of our Lord Jesus Christ. They began the <strong>Little Angel International Children&apos;s Ministry (LAICM)</strong>, known today as <strong>Children&apos;s Fruit</strong>.</>}</p>
          <p>{lang === "fr" ? <><Link href="/a-propos/rancy-kaizer">Rancy Kaizer</Link> et son équipe rassemblent alors des enfants dont les parents ne peuvent pas couvrir les besoins. Ils les accueillent tous, sans regarder leur milieu social ni leur langue.</>
            : <><Link href="/a-propos/rancy-kaizer">Rancy Kaizer</Link> and his team gathered children whose parents could not afford to meet their needs. They brought all of them together, regardless of social class or language.</>}</p>
          <p>{say("Les moyens manquent, mais la vision ne les décourage pas : elle les motive. Ils soutiennent eux-mêmes beaucoup d'enfants et organisent des programmes pour réunir des fonds, pour leur croissance spirituelle, leur éducation et leur santé.", "Resources were few, but the vision never discouraged them; it motivated them. They supported many of the children themselves, and organised programmes to raise funds for their spiritual growth, education and health care.")}</p>
          <p>{say("Pour aller plus loin, il fallait une organisation et une vision plus large. Children's Fruit a beaucoup lutté, par ses propres forces, pour arriver jusqu'ici.", "To go further, they needed an organisation and a broader vision. Children's Fruit has struggled on its own to come this far.")}</p>
          <h3>{say("Les questions que posent les enfants", "The questions children ask")}</h3>
          <ul className="h-asks"><li>{say("« Comment recevoir une bonne éducation ? »", "“How can one get a good education?”")}</li><li>{say("« L'éducation est-elle importante sans la Parole de Dieu ? »", "“Is education important without the word of God?”")}</li></ul>
          <p>{say("Pour nous, les deux vont ensemble. L'école prépare un meilleur avenir sur la terre. L'éducation spirituelle conduit à la vie éternelle. La Bible nous demande d'élever les enfants dans le Seigneur (Éphésiens 6, 1 à 6) et de prendre soin de ceux qui sont dans le besoin (Matthieu 25, 34 à 36).", "For us, the two go together. School prepares a better future on earth. Spiritual education leads to eternal life. The Bible calls us to bring children up in the Lord (Ephesians 6:1-6) and to care for those in need (Matthew 25:34-36).")}</p>
        </div>
      </section>
      <section className="section h-vision" id="vision">
        <div className="container narrow">
          <h2>{say("Notre vision", "Our vision")}</h2>
          <p className="h-motto">{vision(say)}</p>
          <h3>{say("D'où vient cette vision", "Where this vision comes from")}</h3>
          <p>{say("La vision de Children's Fruit vient de ces paroles de Jésus.", "The vision of Children's Fruit comes from these words of Jesus.")}</p>
          <blockquote>{VERSES.map((v, i) => <p key={i}><sup>{i + 1}</sup> {say(...v)}</p>)}</blockquote>
          <p className="h-vision-ref"><strong>{say("Jean 15, 1 à 5", "John 15:1-5")}</strong> {say("Bible Louis Segond, 1910", "World English Bible")}</p>
        </div>
      </section>
      <section className="section" id="notre-mission">
        <div className="container narrow">
          <h2>{say("Notre mission", "Our mission")}</h2>
          <p><strong>{mission(say)}</strong></p>
          <p>{say("Nous voulons leur offrir :", "We want to provide them with:")}</p>
          <ul>
            <li>{lang === "fr" ? <>une <Link href="/programmes#education-chretienne">éducation spirituelle</Link>, à partir de la Parole de Dieu, qui est le cœur de notre mission ;</> : <><Link href="/programmes#education-chretienne">spiritual education</Link> from the Word of God, the heart of our mission;</>}</li>
            <li>{say("une place dans un centre éducatif ;", "a place in an education centre;")}</li>
            <li>{say("des soins de santé gratuits ;", "free health care;")}</li>
            <li>{lang === "fr" ? <>un accompagnement pour <Link href="/programmes#mentorat-des-jeunes">grandir sur le plan émotionnel et social</Link>.</> : <>support for their <Link href="/programmes#mentorat-des-jeunes">emotional and social development</Link>.</>}</li>
          </ul>
        </div>
      </section>
      <section className="section navy h-world" id="pays">
        <div className="container narrow center">
          <h2>{say("De l'Afrique vers le monde", "From Africa to the world")}</h2>
          <p>{reach(say)}</p>
          <ul>{COUNTRIES.map((c) => <li key={c.code}><Icon name="pin" />{say(...c.name)}</li>)}</ul>
          <p>{say("Votre église ou votre organisation est dans un autre pays ? Écrivez-nous : nous cherchons des partenaires partout.", "Is your church or organisation in another country? Write to us: we are looking for partners everywhere.")}</p>
          <p className="actions center"><Link href="/partenariat" className="btn btn-orange">{say("Écrire à l'équipe", "Write to the team")}</Link></p>
        </div>
      </section>
      <section className="section tint" id="objectifs">
        <div className="container">
          <h2 className="center">{say("Nos objectifs", "Our goals")}</h2>
          <p className="center">{say("Voici comment nous voulons accomplir cette mission, avec l'aide des chrétiens, des églises et des organisations chrétiennes.", "This is how we want to fulfil this mission, with the help of Christians, churches and Christian organisations.")}</p>
          <ul className="h-goals">{goals(say).map((g) => <li key={g.title}><span className="h-icon"><Icon name={g.icon} /></span><h3>{g.title}</h3><p>{g.text}</p><Link href={g.href}>{g.label}</Link></li>)}</ul>
        </div>
      </section>
      <div className="section h-pillars-page"><MissionPillars /></div>
      <TeamSection />
      <section className="section h-letter">
        <div className="container narrow">
          <h2>{say("Un mot du fondateur", "A word from the founder")}</h2>
          <blockquote>
            <p>{say("« Nous avons remarqué que l'éducation spirituelle est la clé de la vie éternelle. Là où les enfants ne sont pas formés, il n'y aura pas d'adultes ni de parents formés.", "“We've noticed that spiritual education is the key to eternal life, and where there are no trained children, there will be no trained adults or parents.")}</p>
            <p>{say("Merci pour vos prières et pour le temps que vous avez donnés à cette organisation. Que Dieu vous bénisse, vous qui travaillez à la vision de Children's Fruit. »", "Thank you for your support in prayers and time that you have given to this organisation. And may God bless you as you work toward the vision of Children's Fruit.”")}</p>
          </blockquote>
          <p><Link href="/a-propos/rancy-kaizer">Rancy Kaizer</Link>, {say("fondateur de Children's Fruit", "founder of Children's Fruit")}</p>
        </div>
      </section>
      <section className="section" id="questions">
        <div className="container narrow">
          <h2>{say("Questions fréquentes", "Frequently asked questions")}</h2>
          {faq.map((x) => <div key={x.q} className="h-faq"><h3>{x.q}</h3><p>{x.a}</p><p>{x.link.href.startsWith("#") ? <a href={x.link.href}>{x.link.label}</a> : <Link href={x.link.href}>{x.link.label}</Link>}</p></div>)}
        </div>
      </section>
      <section className="section tint">
        <div className="container center">
          <h2>{say("Marchons ensemble", "Let's walk together")}</h2>
          <p>{say("Bénévole, partenaire ou donateur : il y a une place pour vous.", "Volunteer, partner or donor: there is a place for you.")}</p>
          <p className="actions center"><Link href="/connexion/creer-un-compte?type=benevole" className="btn btn-green">{say("Devenir bénévole", "Become a volunteer")}</Link><Link href="/connexion/creer-un-compte?type=partenaire" className="btn btn-outline">{say("Devenir partenaire", "Become a partner")}</Link><Link href="/don" className="btn btn-orange">{say("Faire un don", "Donate")}</Link></p>
        </div>
      </section>
      <Explore pages={["programmes", "evenements", "blog", "webtv"]} />
    </>
  );
}
