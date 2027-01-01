import { speak } from "@/lib/lang";
import { getLang } from "@/lib/lang-server";
import Image from "next/image";
import Link from "@/components/link";
import { SectionTitle } from "@/components/home/section-title";
import { getHome } from "@/lib/home";

export async function CommunityStories() {
  const lang = await getLang(), say = speak(lang);
  const { stories } = getHome(lang);
  if (!stories.length) return null;
  return (
    <section className="section">
      <div className="container">
        <SectionTitle label={say("Sur le terrain", "In the community")} title={say("Transformer des vies par la foi et l'éducation", "Transforming lives through faith and education")} />
        <div className="h-stories">
          {stories.slice(0, 3).map((s) => (
            <article key={s.title} className="h-story">
              <div className="h-story-img"><Image src={s.image} alt={s.imageAlt} fill sizes="(max-width: 860px) 100vw, 660px" /></div>
              <div className="h-story-text">
                <p className="h-cat">{s.category}</p>
                <h3><Link href={s.href}>{s.title}</Link></h3>
                <p>{s.text}</p>
                <span className="h-more" aria-hidden="true">{say("Lire la suite", "Read more")}</span>
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
