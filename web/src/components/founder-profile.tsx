import type { Metadata } from "next";
import Image from "next/image";
import Link from "@/components/link";
import { Breadcrumb, JsonLd } from "@/components/blog/breadcrumb";
import profile from "@/content/fondateur.json";
import { pageMeta } from "@/lib/seo";
import { to, type Lang } from "@/lib/lang";
import { SITE_URL } from "@/lib/site";
import { ORG } from "@/lib/structured";

const NAME = "Rancy Kaizer Sr. (C. Stain)";
const BOOK = "The Mentor's Transparent Faith";
const PATH = "/a-propos/rancy-kaizer";
const TEACHINGS = "/webtv/categorie/enseignements";

const LABELS = {
  fr: {
    home: "Accueil", aboutUs: "À propos", portrait: "Portrait de Rancy Kaizer Sr., fondateur de Children's Fruit",
    description: "Biographie de Rancy Kaizer Sr. (C. Stain), écrivain, journaliste et cinéaste, fondateur de Children's Fruit et de CSTV26, auteur de The Mentor's Transparent Faith.",
    about: "À propos de l'auteur", childrensFruit: "Fondateur de Children's Fruit", cstv: "Fondateur de CSTV26", book: "Son premier livre", purpose: "Vocation éducative et ministère",
    teaching: "Enseignement biblique et certification", vision: "Sa vision et son message", programs: "Voir nos programmes", story: "L'histoire de Children's Fruit", watch: "Regarder CSTV26",
    cover: `Couverture du livre ${BOOK}`, toTeaching: "Découvrir l'enseignement biblique", teachings: "Voir les enseignements bibliques",
    notice: "Le cours n'est pas encore ouvert sur le site. L'accès, les étapes à suivre et les conditions de certification seront publiés ici dès que Children's Fruit les aura confirmés. En attendant, nos enseignements bibliques sont à regarder sur la Web TV.",
  },
  en: {
    home: "Home", aboutUs: "About us", portrait: "Portrait of Rancy Kaizer Sr., founder of Children's Fruit",
    description: "Biography of Rancy Kaizer Sr. (C. Stain), writer, journalist and filmmaker, founder of Children's Fruit and CSTV26, author of The Mentor's Transparent Faith.",
    about: "About the Author", childrensFruit: "Founder of Children's Fruit", cstv: "Founder of CSTV26", book: "His first book", purpose: "Educational and Ministry Purpose",
    teaching: "Bible Teaching and Certification", vision: "His Vision and Message", programs: "See our programmes", story: "The story of Children's Fruit", watch: "Watch CSTV26",
    cover: `Cover of the book ${BOOK}`, toTeaching: "Discover the Bible Teaching", teachings: "Watch our Bible teachings",
    notice: "The course is not open on the website yet. How to access it, what completion involves and how certification is awarded will be published here once Children's Fruit has confirmed them. In the meantime, our Bible teachings are available on the Web TV.",
  },
};

export const founderMetadata = (lang: Lang): Promise<Metadata> =>
  pageMeta({ title: `${NAME}, ${lang === "fr" ? "fondateur" : "founder"}`, description: LABELS[lang].description, path: PATH, image: profile.portrait, imageAlt: LABELS[lang].portrait });

const Text = ({ of }: { of: string[] }) => of.map((p) => <p key={p}>{p}</p>);

/** La page du fondateur. Textes, couverture du livre et adresse de CSTV26 : src/content/fondateur.json. */
export function FounderProfile({ lang }: { lang: Lang }) {
  const t = LABELS[lang];
  const text = profile[lang];
  return (
    <div lang={lang} className="founder">
      <header className="h-page navy">
        <div className="container">
          <Breadcrumb items={[{ name: t.home, href: "/" }, { name: t.aboutUs, href: "/a-propos" }, { name: "Rancy Kaizer Sr.", href: PATH }]} />
          <Image src={profile.portrait} alt={t.portrait} width={480} height={480} sizes="220px" priority className="founder-portrait" />
          <h1>{NAME}</h1>
          <p>{text.titles}</p>
          <p><strong>{text.founder}</strong></p>
        </div>
      </header>
      <section className="section"><div className="container narrow"><h2>{t.about}</h2><Text of={text.about} /></div></section>
      <section className="section tint">
        <div className="container narrow">
          <h2>{t.childrensFruit}</h2>
          <Text of={text.childrensFruit} />
          <p className="actions"><Link href="/a-propos#histoire" className="btn btn-green">{t.story}</Link><Link href="/programmes" className="btn btn-outline">{t.programs}</Link></p>
        </div>
      </section>
      <section className="section">
        <div className="container narrow">
          <h2>{t.cstv}</h2>
          <Text of={text.cstv} />
          {profile.cstvUrl && <p className="actions"><a href={profile.cstvUrl} target="_blank" rel="noopener noreferrer" className="btn btn-outline">{t.watch}</a></p>}
        </div>
      </section>
      <section className="section tint">
        <div className={profile.bookCover ? "container founder-book" : "container narrow"}>
          {profile.bookCover && <div className="founder-cover"><Image src={profile.bookCover} alt={t.cover} fill sizes="(max-width: 860px) 260px, 320px" /></div>}
          <div>
            <h2>{t.book}{lang === "fr" ? " : " : ": "}<span lang="en">{BOOK}</span></h2>
            <Text of={text.book} />
            <h3>{t.purpose}</h3>
            <p>{text.purposeIntro}</p>
            <ul>{text.purpose.map((p) => <li key={p}>{p}</li>)}</ul>
            <p className="actions"><a href="#enseignement" className="btn btn-green">{t.toTeaching}</a></p>
          </div>
        </div>
      </section>
      <section className="section" id="enseignement">
        <div className="container narrow">
          <h2>{t.teaching}</h2>
          <Text of={text.teaching} />
          <p className="founder-notice">{t.notice}</p>
          <p className="actions"><Link href={TEACHINGS} className="btn btn-green">{t.teachings}</Link></p>
        </div>
      </section>
      <section className="section tint">
        <div className="container narrow">
          <h2>{t.vision}</h2>
          <Text of={text.vision} />
          <blockquote>{lang === "fr" ? `« ${text.quote} »` : `“${text.quote}”`}</blockquote>
          <p>{text.closing}</p>
          <p className="founder-call"><strong lang="en">{BOOK}</strong>{text.call}</p>
        </div>
      </section>
      <JsonLd data={{
        "@context": "https://schema.org", "@type": "ProfilePage", url: SITE_URL + to(lang, PATH), inLanguage: lang,
        mainEntity: { "@type": "Person", "@id": `${SITE_URL}/a-propos/rancy-kaizer#personne`, name: "Rancy Kaizer Sr.", alternateName: ["Rancy Kaizer", "C. Stain"], description: t.description, image: SITE_URL + profile.portrait, url: SITE_URL + PATH, affiliation: ORG },
      }} />
    </div>
  );
}
