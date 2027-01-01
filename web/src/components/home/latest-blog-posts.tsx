import { getSay } from "@/lib/lang-server";
import Link from "@/components/link";
import { BlogArticleCard } from "@/components/blog/article-card";
import { SectionTitle } from "@/components/home/section-title";
import { loadArticles } from "@/lib/articles";

export async function LatestBlogPosts() {
  const say = await getSay();
  const articles = (await loadArticles()).slice(0, 3);
  if (!articles.length) return null;
  return (
    <section className="section tint">
      <div className="container">
        <SectionTitle label={say("Notre blog", "Our blog")} title={say("Des enseignements, des récits et des nouvelles pour votre chemin", "Teachings, stories and news for your journey")} />
        <div className="h-posts">{articles.map((a) => <BlogArticleCard key={a.slug} article={a} />)}</div>
        <p className="actions center"><Link href="/blog" className="btn btn-green">{say("Visiter le blog", "Visit the blog")}</Link></p>
      </div>
    </section>
  );
}
