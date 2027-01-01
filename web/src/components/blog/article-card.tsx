import { speak } from "@/lib/lang";
import { getLang } from "@/lib/lang-server";
import Image from "next/image";
import Link from "@/components/link";
import { Icon } from "@/components/video/icon";
import type { Article } from "@/lib/articles";
import { blogCategory } from "@/lib/blog-categories";
import { formatDate } from "@/lib/site";

export async function BlogArticleCard({ article, heading: Heading = "h3", priority }: { article: Article; heading?: "h2" | "h3"; priority?: boolean }) {
  const lang = await getLang(), say = speak(lang);
  const text = (lang === "en" && article.en) || article.fr;
  return (
    <article className="post">
      <div className="post-img"><Image src={article.image} alt={text.imageAlt || article.imageAlt} fill priority={priority} sizes="(max-width: 700px) 100vw, 430px" /></div>
      <p className="post-cats">
        {!article.online && <strong className="post-draft">{say("Non publié", "Not published")}</strong>}
        {article.post && <span className="post-short">Post</span>}
        {article.categories.slice(0, 2).map((c) => <Link key={c} href={`/blog?categorie=${c}`}>{blogCategory(lang, c)}</Link>)}
      </p>
      <Heading className="post-title"><Link href={article.href} lang={lang === "en" && !article.en ? "fr" : undefined}>{text.title}</Link></Heading>
      <p className="post-meta">
        <span><Icon name="calendar" /><time dateTime={article.date}>{formatDate(article.date, lang)}</time></span>
        <span>{text.minutes} {say("min de lecture", "min read")}</span>
      </p>
      <p className="post-excerpt" lang={lang === "en" && !article.en ? "fr" : undefined}>{text.excerpt}</p>
      <span className="post-more" aria-hidden="true">{say("Lire l'article", "Read the article")}</span>
    </article>
  );
}
