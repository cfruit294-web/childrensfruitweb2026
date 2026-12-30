import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { BlogArticleCard } from "@/components/blog/article-card";
import { Breadcrumb, JsonLd } from "@/components/blog/breadcrumb";
import { ShareArticle } from "@/components/blog/share";
import { VideoCard } from "@/components/video/video-card";
import { Icon } from "@/components/video/icon";
import { relatedArticles, type Article } from "@/lib/articles";
import { autolink } from "@/lib/autolink";
import { getCatalog } from "@/lib/catalog";
import { programsForArticle, videosForArticle } from "@/lib/links";
import { clip } from "@/lib/seo";
import { BLOG_CATEGORIES } from "@/lib/blog-categories";
import { SITE_NAME, SITE_URL } from "@/lib/site";

type Lang = "fr" | "en";
const day = (iso: string, lang: Lang) => new Intl.DateTimeFormat(lang === "fr" ? "fr-FR" : "en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(iso));

export function articleMetadata(article: Article, lang: Lang): Metadata {
  const text = article[lang]!;
  const url = lang === "fr" ? article.href : `${article.href}/en`;
  return {
    title: text.seoTitle,
    description: clip(text.seoDescription),
    authors: [{ name: article.author }],
    alternates: { canonical: url, languages: article.en ? { fr: article.href, en: `${article.href}/en`, "x-default": article.href } : undefined },
    openGraph: { title: text.title, description: text.excerpt, url, siteName: SITE_NAME, type: "article", locale: lang === "fr" ? "fr_FR" : "en_GB", publishedTime: article.date, modifiedTime: article.updated, authors: [article.author], tags: article.tags, images: [{ url: article.image, alt: article.imageAlt }] },
    twitter: { card: "summary_large_image" },
    robots: article.online ? undefined : { index: false },
  };
}

export async function SingleArticle({ article, lang }: { article: Article; lang: Lang }) {
  const text = article[lang]!;
  const fr = lang === "fr";
  const url = fr ? article.href : `${article.href}/en`;
  const related = await relatedArticles(article);
  const programs = await programsForArticle(article);
  const videos = videosForArticle(article, await getCatalog());
  return (
    <>
      <article lang={lang} className="story">
        <header className="h-page navy story-head">
          <div className="container">
            <Breadcrumb items={[{ name: fr ? "Accueil" : "Home", href: "/" }, { name: "Blog", href: "/blog" }, { name: text.title, href: url }]} />
            <p className="post-cats" lang="fr">{!article.online && <strong className="post-draft">Non publié</strong>}{article.categories.map((c) => <Link key={c} href={`/blog?categorie=${c}`}>{BLOG_CATEGORIES[c]}</Link>)}</p>
            <h1>{text.title}</h1>
            {text.subtitle && <p className="story-sub">{text.subtitle}</p>}
            <p className="post-meta">
              <span>{fr ? "Par" : "By"} {article.author}</span>
              <span><Icon name="calendar" /><time dateTime={article.date}>{day(article.date, lang)}</time></span>
              <span>{text.minutes} {fr ? "min de lecture" : "min read"}</span>
            </p>
            {article.en && (
              <p className="langs">
                <Link href={article.href} hrefLang="fr" lang="fr" aria-current={fr ? "page" : undefined}>Français</Link>
                <Link href={`${article.href}/en`} hrefLang="en" lang="en" aria-current={fr ? undefined : "page"}>English</Link>
              </p>
            )}
          </div>
        </header>
        <div className="container">
          <div className="story-cover"><Image src={article.image} alt={article.imageAlt} fill priority sizes="(max-width: 1000px) 100vw, 960px" /></div>
          {/* Fichiers livrés avec le code, ou texte de l'équipe rendu sans HTML (renderSafe) : aucun contenu de visiteur. */}
          <div className="prose" dangerouslySetInnerHTML={{ __html: autolink(text.html, lang) }} />
          <footer className="story-end">
            {article.tags.length > 0 && <ul className="tags" lang="fr" aria-label="Mots-clés">{article.tags.map((t) => <li key={t}><Link href={`/blog?q=${encodeURIComponent(t)}`}>{t}</Link></li>)}</ul>}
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
          inLanguage: lang,
          mainEntityOfPage: SITE_URL + url,
          articleSection: article.categories.map((c) => BLOG_CATEGORIES[c]),
          keywords: article.tags,
          author: { "@type": article.author === SITE_NAME ? "Organization" : "Person", name: article.author },
          publisher: { "@type": "Organization", name: SITE_NAME, logo: { "@type": "ImageObject", url: `${SITE_URL}/logo.webp` } },
        }} />
      </article>
      {programs.length > 0 && (
        <nav className="story-programs container" aria-labelledby="programs-t">
          <h2 id="programs-t">{fr ? "Nos programmes liés à cet article" : "Related programmes (in French)"}</h2>
          <ul>{programs.map((p) => <li key={p.id} lang="fr"><Link href={`/programmes#${p.id}`}>{p.title}</Link><p>{p.text}</p></li>)}</ul>
        </nav>
      )}
      {videos.length > 0 && (
        <section className="dark story-videos">
          <div className="container">
            <h2>{fr ? "À regarder sur la Web TV" : "Watch on our Web TV"}</h2>
            <div className="vgrid" lang="fr">{videos.map((v) => <VideoCard key={v.id} video={v} />)}</div>
            <p><Link href="/webtv">{fr ? "Toute la Web TV chrétienne" : "Open the Web TV"}</Link></p>
          </div>
        </section>
      )}
      {related.length > 0 && (
        <section className="related">
          <div className="container">
            <h2>{fr ? "À lire aussi" : "Read next"}</h2>
            <div className="posts">{related.map((a) => <BlogArticleCard key={a.slug} article={a} lang={lang} />)}</div>
          </div>
        </section>
      )}
    </>
  );
}
