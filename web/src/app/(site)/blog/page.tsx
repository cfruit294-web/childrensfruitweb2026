import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { BlogArticleCard } from "@/components/blog/article-card";
import { Breadcrumb } from "@/components/blog/breadcrumb";
import { NewsletterSection } from "@/components/blog/newsletter";
import { BlogPagination } from "@/components/blog/pagination";
import { BlogSidebar } from "@/components/blog/sidebar";
import { Explore } from "@/components/explore";
import { pageMeta } from "@/lib/seo";
import { findArticles, loadArticles } from "@/lib/articles";
import { BLOG_CATEGORIES, isBlogCategory } from "@/lib/blog-categories";
import { plural } from "@/lib/video";

type Search = Promise<Record<string, string | string[] | undefined>>;

async function read(searchParams: Search) {
  const params = await searchParams;
  const one = (k: string) => { const v = params[k]; return (Array.isArray(v) ? v[0] : v) ?? ""; };
  const q = one("q").trim().slice(0, 100);
  const category = isBlogCategory(one("categorie")) ? (one("categorie") as keyof typeof BLOG_CATEGORIES) : undefined;
  const page = /^[1-9]\d{0,3}$/.test(one("page")) ? Number(one("page")) : 1;
  const href = (n: number) => {
    const s = new URLSearchParams({ ...(q && { q }), ...(category && { categorie: category }), ...(n > 1 && { page: String(n) }) }).toString();
    return s ? `/blog?${s}` : "/blog";
  };
  return { q, category, page, href };
}

export async function generateMetadata({ searchParams }: { searchParams: Search }): Promise<Metadata> {
  const { q, category, page, href } = await read(searchParams);
  const name = category ? `${BLOG_CATEGORIES[category]} : le blog` : "Blog chrétien : récits et enseignements";
  return {
    ...pageMeta({
    title: page > 1 ? `${name}, page ${page}` : name,
    description: category
      ? `Les articles de Children's Fruit dans la catégorie « ${BLOG_CATEGORIES[category]} »${page > 1 ? `, page ${page}` : ""} : concerts, vacances bibliques et vie de l'organisation à Abidjan.`
      : `Récits, enseignements et nouvelles des actions de Children's Fruit à Abidjan : concerts, vacances bibliques, évangélisation${page > 1 ? `, page ${page}` : ""}.`,
    path: href(page),
    }),
    robots: q ? { index: false, follow: true } : undefined,
  };
}

export default async function Page({ searchParams }: { searchParams: Search }) {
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
          <p>Récits, enseignements et nouvelles de Children&apos;s Fruit</p>
          <Breadcrumb items={[{ name: "Accueil", href: "/" }, { name: "Blog", href: "/blog" }, ...(category ? [{ name: BLOG_CATEGORIES[category], href: `/blog?categorie=${category}` }] : [])]} />
        </div>
      </header>
      <div className="container blog-cols">
        <BlogSidebar q={q} category={category} />
        <div className="blog-main">
          {featured.length > 0 && (
            <section className="blog-featured"><h2>À la une</h2><div className="posts">{featured.map((a) => <BlogArticleCard key={a.slug} article={a} />)}</div></section>
          )}
          {filtered ? (
            <div className="blog-filter">
              <h2>{category ? BLOG_CATEGORIES[category] : "Résultats"}{q && ` : « ${q} »`}</h2>
              <p role="status">{plural(total, "article")}</p>
              <Link href="/blog">Tout afficher</Link>
            </div>
          ) : <h2 className={featured.length ? "" : "sr"}>Derniers articles</h2>}
          {items.length ? <div className="posts">{items.map((a, i) => <BlogArticleCard key={a.slug} article={a} priority={i === 0} />)}</div> : (
            <div className="blog-empty">
              <h3>{filtered ? "Aucun article trouvé" : "Les premiers articles arrivent bientôt"}</h3>
              <p>{filtered ? "Essayez un autre mot ou une autre catégorie." : "En attendant, découvrez nos films et nos séries."}</p>
              <Link href={filtered ? "/blog" : "/webtv"} className="btn btn-green">{filtered ? "Voir tous les articles" : "Voir les vidéos"}</Link>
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
