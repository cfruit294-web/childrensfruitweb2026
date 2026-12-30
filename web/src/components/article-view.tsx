import Image from "next/image";
import Link from "next/link";
import type { Article } from "@/lib/articles";

export function ArticleView({ article, lang }: { article: Article; lang: "fr" | "en" }) {
  const text = article[lang];
  const base = `/blog/${article.slug}`;
  return (
    <article lang={lang}>
      <header className="page-head">
        <div className="container narrow">
          <p className="filters">
            <Link href={base} hrefLang="fr" aria-current={lang === "fr" ? "page" : undefined}>Français</Link>
            <Link href={`${base}/en`} hrefLang="en" aria-current={lang === "en" ? "page" : undefined}>English</Link>
          </p>
          <h1>{text.title}</h1>
          <p>{text.minutes} {lang === "fr" ? "min de lecture" : "min read"}</p>
        </div>
      </header>
      <div className="container narrow section">
        <div className="cover"><Image src={article.image} alt="" fill sizes="(max-width: 860px) 100vw, 820px" priority /></div>
        {/* HTML écrit par l'équipe et livré avec le code : aucun contenu de visiteur. */}
        <div className="prose" dangerouslySetInnerHTML={{ __html: text.html }} />
        <p><Link href="/blog" className="btn btn-outline">{lang === "fr" ? "Tous les articles" : "All articles"}</Link></p>
      </div>
    </article>
  );
}
