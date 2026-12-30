import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { Breadcrumb } from "@/components/blog/breadcrumb";
import { getPrograms } from "@/lib/home";
import { pageMeta } from "@/lib/seo";
import { Explore } from "@/components/explore";

export const revalidate = 600;
export const metadata: Metadata = pageMeta({
  title: "Programmes pour enfants et jeunes à Abidjan",
  description: "Éducation chrétienne, vacances bibliques, films, mentorat des jeunes, concerts gospel et vie de famille : découvrez les programmes de Children's Fruit.",
  path: "/programmes",
});

export default async function Page() {
  const programs = await getPrograms();
  return (
    <>
      <header className="h-page navy"><div className="container"><h1>Nos programmes et activités</h1><Breadcrumb items={[{ name: "Accueil", href: "/" }, { name: "Nos programmes", href: "/programmes" }]} /></div></header>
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
      <section className="section tint">
        <div className="container center">
          <h2>Envie de participer ?</h2>
          <p>Dites-nous quel programme vous intéresse, pour vous ou pour votre enfant.</p>
          <Link href="/partenariat" className="btn btn-green">Nous écrire</Link>
        </div>
      </section>
      <Explore pages={["evenements", "webtv", "blog", "don"]} />
    </>
  );
}
