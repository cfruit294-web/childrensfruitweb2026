import { speak } from "@/lib/lang";
import { getLang, getSay } from "@/lib/lang-server";
import type { Metadata } from "next";
import Image from "next/image";
import Link from "@/components/link";
import { Breadcrumb } from "@/components/blog/breadcrumb";
import { hasDb } from "@/lib/db";
import { getPrograms } from "@/lib/home";
import { listCourses } from "@/lib/learning";
import { pageMeta } from "@/lib/seo";
import { Explore } from "@/components/explore";

export const revalidate = 600;
export async function generateMetadata(): Promise<Metadata> {
  const say = await getSay();
  return pageMeta({
    title: say("Programmes pour enfants et jeunes à Abidjan", "Programmes for children and young people in Abidjan"),
    description: say("Éducation chrétienne, vacances bibliques, films, mentorat des jeunes, concerts gospel et vie de famille : découvrez les programmes de Children's Fruit.", "Christian education, holiday Bible camps, films, youth mentoring, gospel concerts and family life: discover the Children's Fruit programmes."),
    path: "/programmes",
  });
}

export default async function Page() {
  const lang = await getLang(), say = speak(lang);
  const [programs, courses] = await Promise.all([getPrograms(lang), hasDb() ? listCourses(null, { perPage: 1 }) : { total: 0 }]);
  return (
    <>
      <header className="h-page navy"><div className="container"><h1>{say("Nos programmes et activités", "Our programmes and activities")}</h1><Breadcrumb items={[{ name: say("Accueil", "Home"), href: "/" }, { name: say("Nos programmes", "Our programmes"), href: "/programmes" }]} /></div></header>
      <div className="container section h-programs">
        {programs.map((p) => (
          <section key={p.id} id={p.id} aria-labelledby={`t-${p.id}`}>
            <div className="h-card-img"><Image src={p.image} alt={p.imageAlt} fill sizes="(max-width: 1000px) 100vw, 560px" /></div>
            <div>
              <p className="h-cat">{p.category}</p>
              <h2 id={`t-${p.id}`}>{p.title}</h2>
              <p>{p.text}</p>
              <p className="actions">{p.links.map((l, i) => <Link key={l.href} href={l.href} className={i ? "btn btn-outline" : "btn btn-green"}>{l.label}</Link>)}</p>
            </div>
          </section>
        ))}
      </div>
      {courses.total > 0 && <section className="section"><div className="container center"><h2>{say("Nos formations en ligne", "Our online Classroom")}</h2><p>{say("Apprenez à votre rythme, chapitre par chapitre.", "Learn at your own pace, chapter by chapter.")}</p><Link href="/formations" className="btn btn-green">{say("Voir les formations", "Open the Classroom")}</Link></div></section>}
      <section className="section tint">
        <div className="container center">
          <h2>{say("Envie de participer ?", "Would you like to take part?")}</h2>
          <p>{say("Dites-nous quel programme vous intéresse, pour vous ou pour votre enfant.", "Tell us which programme interests you, for yourself or for your child.")}</p>
          <Link href="/partenariat" className="btn btn-green">{say("Nous écrire", "Write to us")}</Link>
        </div>
      </section>
      <Explore pages={["aPropos", "evenements", "webtv", "don"]} />
    </>
  );
}
