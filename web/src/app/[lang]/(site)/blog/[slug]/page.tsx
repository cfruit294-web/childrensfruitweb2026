import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { articleMetadata, SingleArticle } from "@/components/blog/single-article";
import { getArticle, loadArticles } from "@/lib/articles";
import { getLang } from "@/lib/lang-server";

export const revalidate = 600; // un article programmé apparaît à sa date
type Props = { params: Promise<{ slug: string }> };

export const generateStaticParams = async () => (await loadArticles()).map(({ slug }) => ({ slug }));

async function load({ params }: Props) {
  const article = await getArticle((await params).slug);
  return article ? article : notFound();
}

export const generateMetadata = async (props: Props): Promise<Metadata> => articleMetadata(await load(props), await getLang());

export default async function Page(props: Props) {
  return <SingleArticle article={await load(props)} lang={await getLang()} />;
}
