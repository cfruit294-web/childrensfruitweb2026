import { counted, speak } from "@/lib/lang";
import { getLang } from "@/lib/lang-server";
import type { Metadata } from "next";
import Link from "@/components/link";
import { notFound } from "next/navigation";
import { BlogArticleCard } from "@/components/blog/article-card";
import { Breadcrumb } from "@/components/blog/breadcrumb";
import { NewsletterSection } from "@/components/blog/newsletter";
import { BlogPagination } from "@/components/blog/pagination";
import { BlogSidebar } from "@/components/blog/sidebar";
import { Explore } from "@/components/explore";
import { pageMeta } from "@/lib/seo";
import { findArticles, loadArticles } from "@/lib/articles";
import { blogCategory, isBlogCategory, type BlogCategory } from "@/lib/blog-categories";

type Search = Promise<Record<string, string | string[] | undefined>>;

async function read(searchParams: Search) {
  const params = await searchParams;
  const one = (k: string) => { const v = params[k]; return (Array.isArray(v) ? v[0] : v) ?? ""; };
  const q = one("q").trim().slice(0, 100);
  const category = isBlogCategory(one("categorie")) ? (one("categorie") as BlogCategory) : undefined;
  const page = /^[1-9]\d{0,3}$/.test(one("page")) ? Number(one("page")) : 1;
  const href = (n: number) => {
    const s = new URLSearchParams({ ...(q && { q }), ...(category && { categorie: category }), ...(n > 1 && { page: String(n) }) }).toString();
    return s ? `/blog?${s}` : "/blog";
  };
  return { q, category, page, href };
}

export async function generateMetadata({ searchParams }: { searchParams: Search }): Promise<Metadata> {
  const lang = await getLang(), say = speak(lang);
  const { q, category, page, href } = await read(searchParams);
  const name = category ? say(`${blogCategory(lang, category)} : le blog`, `${blogCategory(lang, category)}: the blog`) : say("Blog chrétien : récits et enseignements", "Christian blog: stories and teachings");
  return {
    ...(await pageMeta({
    title: page > 1 ? `${name}, page ${page}` : name,
    description: category
      ? say(`Les articles de Children's Fruit dans la catégorie « ${blogCategory(lang, category)} »${page > 1 ? `, page ${page}` : ""} : concerts, vacances bibliques et vie de l'organisation à Abidjan.`, `Children's Fruit articles in the “${blogCategory(lang, category)}” category${page > 1 ? `, page ${page}` : ""}: concerts, holiday Bible camps and the life of the organisation in Abidjan.`)
      : say(`Récits, enseignements et nouvelles des actions de Children's Fruit à Abidjan : concerts, vacances bibliques, évangélisation${page > 1 ? `, page ${page}` : ""}.`, `Stories, teachings and news of Children's Fruit's work in Abidjan: concerts, holiday Bible camps, evangelism${page > 1 ? `, page ${page}` : ""}.`),
    path: href(page),
    })),
    robots: q ? { index: false, follow: true } : undefined,
  };
}

export default async function Page({ searchParams }: { searchParams: Search }) {
  const lang = await getLang(), say = speak(lang);
  const { q, category, page, href } = await read(searchParams);
  const { items, total, pages } = await findArticles({ q, category, page });
  if (page > pages) notFound();
  const featured = !q && !category && page === 1 ? (await loadArticles()).filter((a) => a.featured).slice(0, 2) : [];
  const filtered = Boolean(q || category);

  return (
    <>
      <header className="h-page navy">
        <div className="container">
          <h1>Blog</h1>
          <p>{say("Récits, enseignements et nouvelles de Children's Fruit", "Stories, teachings and news from Children's Fruit")}</p>
          <Breadcrumb items={[{ name: say("Accueil", "Home"), href: "/" }, { name: "Blog", href: "/blog" }, ...(category ? [{ name: blogCategory(lang, category), href: `/blog?categorie=${category}` }] : [])]} />
        </div>
      </header>
      <div className="container blog-cols">
        <BlogSidebar q={q} category={category} />
        <div className="blog-main">
          {featured.length > 0 && (
            <section className="blog-featured"><h2>{say("À la une", "Featured")}</h2><div className="posts">{featured.map((a) => <BlogArticleCard key={a.slug} article={a} />)}</div></section>
          )}
          {filtered ? (
            <div className="blog-filter">
              <h2>{category ? blogCategory(lang, category) : say("Résultats", "Results")}{q && say(` : « ${q} »`, `: “${q}”`)}</h2>
              <p role="status">{counted(lang)(total, "article", "article")}</p>
              <Link href="/blog">{say("Tout afficher", "Show all")}</Link>
            </div>
          ) : <h2 className={featured.length ? "" : "sr"}>{say("Derniers articles", "Latest articles")}</h2>}
          {items.length ? <div className="posts">{items.map((a, i) => <BlogArticleCard key={a.slug} article={a} priority={i === 0} />)}</div> : (
            <div className="blog-empty">
              <h3>{filtered ? say("Aucun article trouvé", "No article found") : say("Les premiers articles arrivent bientôt", "The first articles are coming soon")}</h3>
              <p>{filtered ? say("Essayez un autre mot ou une autre catégorie.", "Try another word or another category.") : say("En attendant, découvrez nos films et nos séries.", "In the meantime, discover our films and series.")}</p>
              <Link href={filtered ? "/blog" : "/webtv"} className="btn btn-green">{filtered ? say("Voir tous les articles", "See all articles") : say("Voir les vidéos", "Watch the videos")}</Link>
            </div>
          )}
          <BlogPagination page={page} pages={pages} href={href} />
        </div>
      </div>
      <NewsletterSection />
      <Explore pages={["webtv", "programmes", "evenements", "aPropos"]} />
    </>
  );
}
