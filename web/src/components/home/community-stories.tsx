import Image from "next/image";
import Link from "next/link";
import { SectionTitle } from "@/components/home/section-title";
import { HOME } from "@/lib/home";

export function CommunityStories() {
  if (!HOME.stories.length) return null;
  return (
    <section className="section">
      <div className="container">
        <SectionTitle label="Sur le terrain" title="Transformer des vies par la foi et l'éducation" />
        <div className="h-stories">
          {HOME.stories.slice(0, 3).map((s) => (
            <article key={s.title} className="h-story">
              <div className="h-story-img"><Image src={s.image} alt={s.imageAlt} fill sizes="(max-width: 860px) 100vw, 660px" /></div>
              <div className="h-story-text">
                <p className="h-cat">{s.category}</p>
                <h3><Link href={s.href}>{s.title}</Link></h3>
                <p>{s.text}</p>
                <span className="h-more" aria-hidden="true">Lire la suite</span>
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
