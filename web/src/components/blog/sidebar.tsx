import Form from "next/form";
import Image from "next/image";
import Link from "next/link";
import { Icon } from "@/components/video/icon";
import { countCategories, loadArticles } from "@/lib/articles";
import type { BlogCategory } from "@/lib/blog-categories";
import { formatDate } from "@/lib/site";

export function BlogSearch({ q, category }: { q: string; category?: BlogCategory }) {
  return (
    <Form action="/blog" className="blog-search" role="search">
      <input type="search" name="q" defaultValue={q} key={q} maxLength={100} placeholder="Rechercher un article…" aria-label="Rechercher un article" />
      {category && <input type="hidden" name="categorie" value={category} />}
      <button aria-label="Lancer la recherche"><Icon name="search" /></button>
    </Form>
  );
}

export async function BlogCategories({ current }: { current?: BlogCategory }) {
  const total = (await loadArticles()).length;
  return (
    <ul className="blog-cats">
      <li><Link href="/blog" aria-current={current ? undefined : "true"}><span>Tous les articles</span><span className="count">{total}</span></Link></li>
      {(await countCategories()).map((c) => (
        <li key={c.id}><Link href={`/blog?categorie=${c.id}`} aria-current={c.id === current ? "true" : undefined}><span>{c.label}</span><span className="count">{c.count}</span></Link></li>
      ))}
    </ul>
  );
}

export async function RecentPosts() {
  return (
    <ul className="blog-recent">
      {(await loadArticles()).slice(0, 5).map((a) => (
        <li key={a.slug}>
          <div className="recent-img"><Image src={a.image} alt="" fill sizes="84px" /></div>
          <div><Link href={a.href}>{a.fr.title}</Link><time dateTime={a.date}>{formatDate(a.date)}</time></div>
        </li>
      ))}
    </ul>
  );
}

export function BlogSidebar({ q, category }: { q: string; category?: BlogCategory }) {
  return (
    <aside className="blog-side" aria-label="Recherche et catégories">
      <BlogSearch q={q} category={category} />
      <section className="blog-side-cats">
        <h2>Catégories</h2>
        <BlogCategories current={category} />
      </section>
      <section className="blog-side-recent">
        <h2>Articles récents</h2>
        <RecentPosts />
      </section>
    </aside>
  );
}
