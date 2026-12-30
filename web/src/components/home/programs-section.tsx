import Image from "next/image";
import Link from "next/link";
import { SectionTitle } from "@/components/home/section-title";
import { getPrograms } from "@/lib/home";

export async function ProgramsSection() {
  const programs = await getPrograms();
  return (
    <section className="section tint">
      <div className="container">
        <SectionTitle label="Ce que nous faisons" title="Nos programmes et nos activités">
          Par différentes initiatives, Children&apos;s Fruit éduque, encourage et influence positivement les personnes et les communautés.
        </SectionTitle>
        <div className="h-cards">
          {programs.map((p) => (
            <article key={p.id} className="h-card">
              <div className="h-card-img"><Image src={p.image} alt={p.imageAlt} fill sizes="(max-width: 700px) 100vw, 400px" /></div>
              <div className="h-card-text">
                <p className="h-cat">{p.category}</p>
                <h3><Link href={`/programmes#${p.id}`}>{p.title}</Link></h3>
                <p>{p.text}</p>
                <span className="h-more" aria-hidden="true">En savoir plus</span>
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
