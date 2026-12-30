import Image from "next/image";
import Link from "next/link";
import type { Article } from "@/lib/articles";

export function ArticleCard({ article }: { article: Article }) {
  return (
    <Link href={`/blog/${article.slug}`} className="card">
      <div className="thumb"><Image src={article.image} alt="" fill sizes="(max-width: 640px) 100vw, 380px" /></div>
      <div className="card-body">
        <p className="kicker">{article.category}</p>
        <h3>{article.fr.title}</h3>
        <p>{article.fr.excerpt}</p>
        <p className="meta">{article.fr.minutes} min de lecture</p>
      </div>
    </Link>
  );
}
