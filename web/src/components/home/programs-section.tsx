import { speak } from "@/lib/lang";
import { getLang } from "@/lib/lang-server";
import Image from "next/image";
import Link from "@/components/link";
import { SectionTitle } from "@/components/home/section-title";
import { getPrograms } from "@/lib/home";

export async function ProgramsSection() {
  const lang = await getLang(), say = speak(lang);
  const programs = await getPrograms(lang);
  return (
    <section className="section tint">
      <div className="container">
        <SectionTitle label={say("Ce que nous faisons", "What we do")} title={say("Nos programmes et nos activités", "Our programmes and activities")}>
          {say("Par différentes initiatives, Children's Fruit éduque, encourage et influence positivement les personnes et les communautés.", "Through a range of initiatives, Children's Fruit educates, encourages and has a positive influence on people and communities.")}
        </SectionTitle>
        <div className="h-cards">
          {programs.map((p) => (
            <article key={p.id} className="h-card">
              <div className="h-card-img"><Image src={p.image} alt={p.imageAlt} fill sizes="(max-width: 700px) 100vw, 400px" /></div>
              <div className="h-card-text">
                <p className="h-cat">{p.category}</p>
                <h3><Link href={`/programmes#${p.id}`}>{p.title}</Link></h3>
                <p>{p.text}</p>
                <span className="h-more" aria-hidden="true">{say("En savoir plus", "Find out more")}</span>
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
