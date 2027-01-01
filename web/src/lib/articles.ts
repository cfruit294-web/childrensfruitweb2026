import "server-only";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { Marked } from "marked";
import { cache } from "react";
import { BLOG_CATEGORIES, blogCategory, isBlogCategory, type BlogCategory } from "@/lib/blog-categories";
import type { ArticleData, ArticleText } from "@/lib/content-types";
import { liveContents } from "@/lib/live-contents";
import { SITE_NAME } from "@/lib/site";
import { normalize } from "@/lib/video";

const DIR = path.join(process.cwd(), "src/content/blog");
// Brouillons et articles programmés : visibles en local et sur les aperçus Vercel, jamais en ligne.
const PREVIEW = process.env.NODE_ENV === "development" || process.env.VERCEL_ENV === "preview";
export const PER_PAGE = 6;

export type Text = { title: string; subtitle: string; excerpt: string; html: string; minutes: number; imageAlt?: string; seoTitle: string; seoDescription: string };
export type Article = {
  slug: string;
  /** Un post est court : pas de sous-titre ni de version anglaise. */
  post: boolean;
  href: string;
  date: string;
  updated: string;
  image: string;
  imageAlt: string;
  author: string;
  categories: BlogCategory[];
  tags: string[];
  featured: boolean;
  /** Publié et date atteinte. */
  online: boolean;
  fr: Text;
  en: Text | null;
};

const VIDEO = /^<p>(?:<a href="[^"]*">)?https:\/\/(?:www\.)?(?:youtube\.com\/watch\?v=|youtu\.be\/)([\w-]{11})[^<]*(?:<\/a>)?<\/p>$/gm;
const markdown = new Marked({ gfm: true });
const escape = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
// Texte écrit dans le tableau de bord : jamais de HTML, de script ni d'image d'un autre site.
const safe = new Marked({
  gfm: true,
  breaks: true,
  walkTokens(t) { if (t.type === "heading" && t.depth === 1) t.depth = 2; },
  renderer: {
    html: ({ text }) => escape(text),
    link(t) { return /^(https?:\/\/|mailto:|tel:|\/(?!\/)|#)/i.test(t.href) ? false : this.parser.parseInline(t.tokens); },
    image: ({ href, text }) => (/^\/(?!\/)[\w./-]+$/.test(href) ? `<img src="${href}" alt="${escape(text)}">` : escape(text)),
  },
});
const finish = (html: string) => html
  .replace(VIDEO, '<div class="embed"><iframe src="https://www.youtube-nocookie.com/embed/$1" title="Vidéo" loading="lazy" allowfullscreen></iframe></div>')
  .replace(/<blockquote>\s*<p>\[!(VERSET|INFO)\]\s*(?:<br>)?/g, (_, kind) => `<blockquote class="${kind.toLowerCase()}"><p>`)
  .replace(/<img /g, '<img loading="lazy" ');
export const renderSafe = (body: string) => finish(safe.parse(body, { async: false }) as string);
const minutesOf = (html: string) => Math.max(1, Math.round(html.replace(/<style[\s\S]*?<\/style>/g, "").replace(/<[^>]+>/g, " ").split(/\s+/).filter(Boolean).length / 200));

function render(body: string): string {
  // Un texte qui commence par une balise est déjà du HTML : on le garde tel quel.
  if (body.startsWith("<")) return body;
  return finish(markdown.parse(body, { async: false }) as string);
}

function readFile(file: string) {
  const raw = readFileSync(file, "utf8").replace(/^\uFEFF/, "").replace(/\r\n/g, "\n");
  const match = /^---\n([\s\S]*?)\n---\n?([\s\S]*)$/.exec(raw);
  if (!match) throw new Error(`${file} : l'en-tête entre deux lignes « --- » est absent`);
  const meta: Record<string, string> = {};
  for (const line of match[1].split("\n")) {
    const at = line.indexOf(":");
    if (at > 0) meta[line.slice(0, at).trim()] = line.slice(at + 1).trim();
  }
  const need = (key: string) => {
    if (!meta[key]) throw new Error(`${file} : « ${key}: » est obligatoire`);
    return meta[key];
  };
  const html = render(match[2].trim());
  const title = need("title"), excerpt = need("excerpt");
  const text: Text = { title, excerpt, subtitle: meta.subtitle ?? "", html, minutes: minutesOf(html), imageAlt: meta.imageAlt, seoTitle: meta.seoTitle || title, seoDescription: meta.seoDescription || excerpt };
  return { meta, need, text };
}

const list = (s = "") => s.split(",").map((x) => x.trim()).filter(Boolean);

function load(slug: string): Article {
  const { meta, need, text } = readFile(path.join(DIR, slug, "fr.md"));
  const date = need("date");
  if (Number.isNaN(Date.parse(date))) throw new Error(`${slug} : date incorrecte « ${date} » (attendu : 2026-05-30)`);
  const unknown = list(meta.categories).filter((c) => !isBlogCategory(c));
  if (unknown.length) throw new Error(`${slug} : catégorie inconnue « ${unknown.join(", ")} » (possibles : ${Object.keys(BLOG_CATEGORIES).join(", ")})`);
  const en = path.join(DIR, slug, "en.md");
  return {
    slug,
    post: false,
    href: `/blog/${slug}`,
    date,
    updated: meta.updated || date,
    image: need("image"),
    imageAlt: meta.imageAlt ?? "",
    author: meta.author || SITE_NAME,
    categories: list(meta.categories).filter(isBlogCategory),
    tags: list(meta.tags),
    featured: meta.featured === "oui",
    online: /^publi/i.test(meta.status ?? "") && Date.parse(date) <= Date.now(),
    fr: text,
    en: existsSync(en) ? readFile(en).text : null,
  };
}

/** Les articles livrés avec le site, brouillons compris. */
export const fileArticles = cache((): Article[] =>
  readdirSync(DIR, { withFileTypes: true }).filter((d) => d.isDirectory() && existsSync(path.join(DIR, d.name, "fr.md"))).map((d) => load(d.name)),
);

/** Un contenu du tableau de bord, prêt à afficher. */
export function toArticle(slug: string, d: ArticleData, { post = false, updated = "", online = true } = {}): Article {
  const file = fileArticles().find((a) => a.slug === slug), changed = updated || file?.updated || "";
  const read = (t: ArticleText, own?: Text | null): Text => {
    const html = t.body === null ? own?.html ?? "" : renderSafe(t.body);
    return { title: t.title, subtitle: t.subtitle, excerpt: t.excerpt, html, minutes: minutesOf(html), seoTitle: t.seoTitle || t.title, seoDescription: t.seoDescription || t.excerpt };
  };
  return { slug, post, href: `/blog/${slug}`, date: d.date, updated: changed > d.date ? changed : d.date, image: d.image, imageAlt: d.imageAlt, author: d.author, categories: d.categories, tags: d.tags, featured: d.featured, online: online && Date.parse(d.date) <= Date.now(), fr: read(d.fr, file?.fr), en: d.en ? read(d.en, file?.en) : null };
}

/** Du plus récent au plus ancien. Un contenu publié dans la gestion remplace le fichier de même adresse ; retiré, il le cache. */
const merge = (rows: Awaited<ReturnType<typeof liveContents>>) => {
  const mine = rows.filter((r) => r.kind !== "video"), taken = new Set(mine.map((r) => r.slug));
  return [
    ...fileArticles().filter((a) => !taken.has(a.slug) && (a.online || PREVIEW)),
    ...mine.filter((r) => r.online).map((r) => toArticle(r.slug, r.live as ArticleData, { post: r.kind === "post", updated: r.approved_at?.toISOString().slice(0, 10) })).filter((a) => a.online),
  ].sort((a, b) => b.date.localeCompare(a.date) || b.slug.localeCompare(a.slug));
};
export const loadArticles = cache(async () => merge(await liveContents()));
const forFooter = cache(() => loadArticles().catch(() => merge([])));
/** Pour le pied de page : une panne de la base ne doit jamais bloquer une page. */
export const getArticles = (): Promise<Article[]> => forFooter();

export const getArticle = async (slug: string) => (await loadArticles()).find((a) => a.slug === slug);

export async function findArticles({ q, category, page }: { q: string; category?: BlogCategory; page: number }) {
  const words = normalize(q).split(/\s+/).filter(Boolean);
  const inTitle = (a: Article) => words.every((w) => normalize(`${a.fr.title} ${a.en?.title ?? ""}`).includes(w));
  const found = (await loadArticles())
    .filter((a) => !category || a.categories.includes(category))
    .filter((a) => {
      if (!words.length) return true;
      const text = normalize([a.fr.title, a.fr.subtitle, a.fr.excerpt, a.author, ...a.tags, ...a.categories.map((c) => BLOG_CATEGORIES[c]), a.fr.html.replace(/<style[\s\S]*?<\/style>|<[^>]+>/g, " "), a.en?.title, a.en?.excerpt, a.en?.html.replace(/<style[\s\S]*?<\/style>|<[^>]+>/g, " "), ...a.categories.map((c) => blogCategory("en", c))].join(" "));
      return words.every((w) => text.includes(w));
    })
    .sort((a, b) => (words.length ? Number(inTitle(b)) - Number(inTitle(a)) : 0));
  return { total: found.length, pages: Math.max(1, Math.ceil(found.length / PER_PAGE)), items: found.slice((page - 1) * PER_PAGE, page * PER_PAGE) };
}

export async function countCategories(lang: "fr" | "en" = "fr") {
  const articles = await loadArticles();
  return Object.entries(BLOG_CATEGORIES)
    .map(([id]) => ({ id: id as BlogCategory, label: blogCategory(lang, id as BlogCategory), count: articles.filter((a) => a.categories.some((c) => c === id)).length }))
    .filter((c) => c.count);
}

/** Mots-clés et catégories communs d'abord, puis les plus récents. */
export async function relatedArticles(article: Article, max = 3) {
  const score = (a: Article) => a.tags.filter((t) => article.tags.includes(t)).length * 2 + a.categories.filter((c) => article.categories.includes(c)).length;
  return (await loadArticles()).filter((a) => a.slug !== article.slug && score(a) > 0).sort((a, b) => score(b) - score(a)).slice(0, max);
}
