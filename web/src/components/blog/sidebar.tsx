import { speak } from "@/lib/lang";
import { getLang, getSay } from "@/lib/lang-server";
import Form from "@/components/form";
import Image from "next/image";
import Link from "@/components/link";
import { Icon } from "@/components/video/icon";
import { countCategories, loadArticles } from "@/lib/articles";
import type { BlogCategory } from "@/lib/blog-categories";
import { formatDate } from "@/lib/site";

export async function BlogSearch({ q, category }: { q: string; category?: BlogCategory }) {
  const say = await getSay();
  return (
    <Form action="/blog" className="blog-search" role="search">
      <input type="search" name="q" defaultValue={q} key={q} maxLength={100} placeholder={say("Rechercher un article…", "Search for an article…")} aria-label={say("Rechercher un article", "Search for an article")} />
      {category && <input type="hidden" name="categorie" value={category} />}
      <button aria-label={say("Lancer la recherche", "Search")}><Icon name="search" /></button>
    </Form>
  );
}

export async function BlogCategories({ current }: { current?: BlogCategory }) {
  const lang = await getLang(), say = speak(lang);
  const total = (await loadArticles()).length;
  return (
    <ul className="blog-cats">
      <li><Link href="/blog" aria-current={current ? undefined : "true"}><span>{say("Tous les articles", "All articles")}</span><span className="count">{total}</span></Link></li>
      {(await countCategories(lang)).map((c) => (
        <li key={c.id}><Link href={`/blog?categorie=${c.id}`} aria-current={c.id === current ? "true" : undefined}><span>{c.label}</span><span className="count">{c.count}</span></Link></li>
      ))}
    </ul>
  );
}

export async function RecentPosts() {
  const lang = await getLang();
  return (
    <ul className="blog-recent">
      {(await loadArticles()).slice(0, 5).map((a) => (
        <li key={a.slug}>
          <div className="recent-img"><Image src={a.image} alt="" fill sizes="84px" /></div>
          <div><Link href={a.href}>{(lang === "en" && a.en ? a.en : a.fr).title}</Link><time dateTime={a.date}>{formatDate(a.date, lang)}</time></div>
        </li>
      ))}
    </ul>
  );
}

export async function BlogSidebar({ q, category }: { q: string; category?: BlogCategory }) {
  const say = await getSay();
  return (
    <aside className="blog-side" aria-label={say("Recherche et catégories", "Search and categories")}>
      <BlogSearch q={q} category={category} />
      <section className="blog-side-cats">
        <h2>{say("Catégories", "Categories")}</h2>
        <BlogCategories current={category} />
      </section>
      <section className="blog-side-recent">
        <h2>{say("Articles récents", "Recent articles")}</h2>
        <RecentPosts />
      </section>
    </aside>
  );
}
