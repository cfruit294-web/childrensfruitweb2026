import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ArticleView } from "@/components/article-view";
import { articles } from "@/lib/articles";

export const dynamicParams = false;
type Props = { params: Promise<{ slug: string }> };

export const generateStaticParams = () => articles.map(({ slug }) => ({ slug }));

async function load({ params }: Props) {
  const { slug } = await params;
  return articles.find((a) => a.slug === slug) ?? notFound();
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const article = await load(props);
  const { title, excerpt } = article.en;
  const fr = `/blog/${article.slug}`;
  const en = `${fr}/en`;
  return {
    title,
    description: excerpt,
    alternates: { canonical: en, languages: { fr, en } },
    openGraph: { title, description: excerpt, type: "article", images: [article.image] },
  };
}

export default async function Page(props: Props) {
  return <ArticleView article={await load(props)} lang="en" />;
}
