import Image from "next/image";
import Link from "next/link";
import { Icon } from "@/components/video/icon";
import type { Article } from "@/lib/articles";
import { BLOG_CATEGORIES } from "@/lib/blog-categories";
import { formatDate } from "@/lib/site";

export function BlogArticleCard({ article, heading: Heading = "h3", priority, lang = "fr" }: { article: Article; lang?: "fr" | "en"; heading?: "h2" | "h3"; priority?: boolean }) {
  const text = (lang === "en" && article.en) || article.fr;
  const en = text === article.en;
  return (
    <article className="post" lang={en ? "en" : undefined}>
      <div className="post-img"><Image src={article.image} alt={article.imageAlt} fill priority={priority} sizes="(max-width: 700px) 100vw, 430px" /></div>
      <p className="post-cats">
        {!article.online && <strong className="post-draft">Non publié</strong>}
        {article.post && <span className="post-short">Post</span>}
        {article.categories.slice(0, 2).map((c) => <Link key={c} href={`/blog?categorie=${c}`}>{BLOG_CATEGORIES[c]}</Link>)}
      </p>
      <Heading className="post-title"><Link href={en ? `${article.href}/en` : article.href}>{text.title}</Link></Heading>
      <p className="post-meta">
        <span><Icon name="calendar" /><time dateTime={article.date}>{formatDate(article.date)}</time></span>
        <span>{text.minutes} {en ? "min read" : "min de lecture"}</span>
      </p>
      <p className="post-excerpt">{text.excerpt}</p>
      <span className="post-more" aria-hidden="true">{en ? "Read the article" : "Lire l'article"}</span>
    </article>
  );
}
