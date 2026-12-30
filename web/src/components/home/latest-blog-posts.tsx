import Link from "next/link";
import { BlogArticleCard } from "@/components/blog/article-card";
import { SectionTitle } from "@/components/home/section-title";
import { getArticles } from "@/lib/articles";

export function LatestBlogPosts() {
  const articles = getArticles().slice(0, 3);
  if (!articles.length) return null;
  return (
    <section className="section tint">
      <div className="container">
        <SectionTitle label="Notre blog" title="Des enseignements, des récits et des nouvelles pour votre chemin" />
        <div className="h-posts">{articles.map((a) => <BlogArticleCard key={a.slug} article={a} />)}</div>
        <p className="actions center"><Link href="/blog" className="btn btn-green">Visiter le blog</Link></p>
      </div>
    </section>
  );
}
