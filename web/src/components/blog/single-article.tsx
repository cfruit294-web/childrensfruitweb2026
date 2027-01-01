import { to, type Lang } from "@/lib/lang";
import type { Metadata } from "next";
import Image from "next/image";
import Link from "@/components/link";
import { BlogArticleCard } from "@/components/blog/article-card";
import { Breadcrumb, JsonLd } from "@/components/blog/breadcrumb";
import { ShareArticle } from "@/components/blog/share";
import { VideoCard } from "@/components/video/video-card";
import { Icon } from "@/components/video/icon";
import { relatedArticles, type Article } from "@/lib/articles";
import { autolink } from "@/lib/autolink";
import { getCatalog } from "@/lib/catalog";
import { programsForArticle, videosForArticle } from "@/lib/links";
import { clip, languages, ogLocale } from "@/lib/seo";
import { blogCategory } from "@/lib/blog-categories";
import { SITE_NAME, SITE_URL } from "@/lib/site";

const day = (iso: string, lang: Lang) => new Intl.DateTimeFormat(lang === "fr" ? "fr-FR" : "en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(iso));

export function articleMetadata(article: Article, lang: Lang): Metadata {
  // Sans traduction, la page anglaise montre le texte français et désigne la page française comme officielle.
  const text = article[lang] ?? article.fr, url = article[lang] ? to(lang, article.href) : article.href;
  return {
    title: text.seoTitle,
    description: clip(text.seoDescription),
    authors: [{ name: article.author }],
    alternates: { canonical: url, languages: article.en ? languages(article.href) : undefined },
    openGraph: { title: text.title, description: text.excerpt, url, siteName: SITE_NAME, type: "article", locale: ogLocale(lang), publishedTime: article.date, modifiedTime: article.updated, authors: [article.author], tags: article.tags, images: [{ url: article.image, alt: text.imageAlt || article.imageAlt }] },
    twitter: { card: "summary_large_image" },
    robots: article.online ? undefined : { index: false },
  };
}

export async function SingleArticle({ article, lang }: { article: Article; lang: Lang }) {
  const text = article[lang] ?? article.fr, written = article[lang] ? lang : "fr";
  const fr = lang === "fr";
  const url = to(lang, article.href);
  const related = await relatedArticles(article);
  const programs = await programsForArticle(lang, article);
  const videos = videosForArticle(article, await getCatalog());
  return (
    <>
      <article className="story">
        <header className="h-page navy story-head">
          <div className="container">
            <Breadcrumb items={[{ name: fr ? "Accueil" : "Home", href: "/" }, { name: "Blog", href: "/blog" }, { name: text.title, href: article.href }]} />
            <p className="post-cats">{!article.online && <strong className="post-draft">{fr ? "Non publié" : "Not published"}</strong>}{article.categories.map((c) => <Link key={c} href={`/blog?categorie=${c}`}>{blogCategory(lang, c)}</Link>)}</p>
            <h1 lang={written}>{text.title}</h1>
            {text.subtitle && <p className="story-sub" lang={written}>{text.subtitle}</p>}
            <p className="post-meta">
              <span>{fr ? "Par" : "By"} {article.author}</span>
              <span><Icon name="calendar" /><time dateTime={article.date}>{day(article.date, lang)}</time></span>
              <span>{text.minutes} {fr ? "min de lecture" : "min read"}</span>
            </p>
            {written !== lang && <p className="langs">This article is only available in French for now.</p>}
          </div>
        </header>
        <div className="container">
          <div className="story-cover"><Image src={article.image} alt={text.imageAlt || article.imageAlt} fill priority sizes="(max-width: 1000px) 100vw, 960px" /></div>
          {/* Fichiers livrés avec le code, ou texte de l'équipe rendu sans HTML (renderSafe) : aucun contenu de visiteur. */}
          <div className="prose" lang={written} dangerouslySetInnerHTML={{ __html: autolink(text.html, written).replace(/href="(\/[^"]*)"/g, (_, h) => `href="${to(lang, h)}"`) }} />
          <footer className="story-end">
            {article.tags.length > 0 && <ul className="tags" lang="fr" aria-label={fr ? "Mots-clés" : "Keywords"}>{article.tags.map((t) => <li key={t}><Link href={`/blog?q=${encodeURIComponent(t)}`}>{t}</Link></li>)}</ul>}
            <ShareArticle title={text.title} url={SITE_URL + url} lang={lang} />
            <Link href="/blog" className="btn btn-outline">{fr ? "Tous les articles" : "All articles"}</Link>
          </footer>
        </div>
        <JsonLd data={{
          "@context": "https://schema.org",
          "@type": "BlogPosting",
          headline: text.title,
          description: text.seoDescription,
          image: [SITE_URL + article.image],
          datePublished: article.date,
          dateModified: article.updated,
          inLanguage: written,
          mainEntityOfPage: SITE_URL + url,
          articleSection: article.categories.map((c) => blogCategory(lang, c)),
          keywords: article.tags,
          author: { "@type": article.author === SITE_NAME ? "Organization" : "Person", name: article.author },
          publisher: { "@type": "Organization", name: SITE_NAME, logo: { "@type": "ImageObject", url: `${SITE_URL}/logo.webp` } },
        }} />
      </article>
      {programs.length > 0 && (
        <nav className="story-programs container" aria-labelledby="programs-t">
          <h2 id="programs-t">{fr ? "Nos programmes liés à cet article" : "Related programmes"}</h2>
          <ul>{programs.map((p) => <li key={p.id}><Link href={`/programmes#${p.id}`}>{p.title}</Link><p>{p.text}</p></li>)}</ul>
        </nav>
      )}
      {videos.length > 0 && (
        <section className="dark story-videos">
          <div className="container">
            <h2>{fr ? "À regarder sur la Web TV" : "Watch on our Web TV"}</h2>
            <div className="vgrid">{videos.map((v) => <VideoCard key={v.id} video={v} />)}</div>
            <p><Link href="/webtv">{fr ? "Toute la Web TV chrétienne" : "Open the Web TV"}</Link></p>
          </div>
        </section>
      )}
      {related.length > 0 && (
        <section className="related">
          <div className="container">
            <h2>{fr ? "À lire aussi" : "Read next"}</h2>
            <div className="posts">{related.map((a) => <BlogArticleCard key={a.slug} article={a} />)}</div>
          </div>
        </section>
      )}
    </>
  );
}
