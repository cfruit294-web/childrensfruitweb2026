import type { Metadata } from "next";
import { ArticleCard } from "@/components/article-card";
import { articles } from "@/lib/articles";

export const metadata: Metadata = { title: "Blog", description: "Actualités et récits des actions de Children's Fruit.", alternates: { canonical: "/blog" } };

export default function Page() {
  return (
    <>
      <section className="page-head"><div className="container"><h1>Blog</h1></div></section>
      <div className="container section grid">{articles.map((a) => <ArticleCard key={a.slug} article={a} />)}</div>
    </>
  );
}
