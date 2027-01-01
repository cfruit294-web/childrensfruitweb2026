import { counted, speak, to } from "@/lib/lang";
import { getLang } from "@/lib/lang-server";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Breadcrumb, JsonLd } from "@/components/blog/breadcrumb";
import { Explore } from "@/components/explore";
import { clip, pageMeta } from "@/lib/seo";
import { SITE_URL } from "@/lib/site";
import { CategoryNavigation } from "@/components/video/category-navigation";
import { VideoCard } from "@/components/video/video-card";
import { getCatalog } from "@/lib/catalog";
import { categoryText, CATEGORY_IDS, isCategory } from "@/lib/video";

export const revalidate = 600;
export const dynamicParams = false;
type Props = { params: Promise<{ categorie: string }> };

export const generateStaticParams = () => CATEGORY_IDS.map((categorie) => ({ categorie }));

async function load({ params }: Props) {
  const { categorie } = await params;
  if (!isCategory(categorie)) notFound();
  return { id: categorie, ...categoryText(await getLang(), categorie) };
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const lang = await getLang(), say = speak(lang);
  const { id, title, intro } = await load(props);
  const list = (await getCatalog()).inCategory(id);
  return {
    ...(await pageMeta({ title, path: `/webtv/categorie/${id}`, image: list[0]?.thumbnail, description: clip(say(`${intro} ${list.length ? `${counted(lang)(list.length, "vidéo", "video")} à regarder gratuitement` : "À regarder gratuitement"} sur Children's Fruit, la Web TV chrétienne d'Abidjan.`, `${intro} ${list.length ? `${counted(lang)(list.length, "vidéo", "video")} to watch for free` : "Watch for free"} on Children's Fruit, the Christian Web TV from Abidjan.`)) })),
    // Une page vide n'a rien à montrer dans les résultats de recherche.
    robots: list.length ? undefined : { index: false },
  };
}

export default async function Page(props: Props) {
  const lang = await getLang(), say = speak(lang);
  const { id, title, intro } = await load(props);
  const videos = (await getCatalog()).inCategory(id);
  return (
    <>
      <JsonLd data={{ "@context": "https://schema.org", "@type": "CollectionPage", name: title, description: intro, url: SITE_URL + to(lang, `/webtv/categorie/${id}`), mainEntity: { "@type": "ItemList", itemListElement: videos.map((v, i) => ({ "@type": "ListItem", position: i + 1, name: v.title, url: SITE_URL + to(lang, v.href) })) } }} />
      <Breadcrumb items={[{ name: "Web TV", href: "/webtv" }, { name: title, href: `/webtv/categorie/${id}` }]} />
      <header className="vhead"><h1>{title}</h1><p>{intro}</p></header>
      <CategoryNavigation current={id} />
      <h2 className="sr">{say("Vidéos", "Videos")}</h2>
      {videos.length ? <div className="vgrid">{videos.map((v) => <VideoCard key={v.id} video={v} variant={id === "films" ? "film" : "card"} />)}</div>
        : <div className="vempty"><h3>{say("Bientôt des vidéos ici", "Videos coming soon")}</h3><p>{say("Aucune vidéo n'est encore rangée dans cette catégorie.", "There are no videos in this category yet.")}</p></div>}
      <Explore pages={id === "enfants" ? ["programmes", "decouvrir", "evenements", "partenariat"] : ["series", "decouvrir", "programmes", "blog"]} />
    </>
  );
}
