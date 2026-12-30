import "server-only";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { Marked } from "marked";
import { cache } from "react";
import { BLOG_CATEGORIES, isBlogCategory, type BlogCategory } from "@/lib/blog-categories";
import { SITE_NAME } from "@/lib/site";
import { normalize } from "@/lib/video";

const DIR = path.join(process.cwd(), "src/content/blog");
// Brouillons et articles programmés : visibles en local et sur les aperçus Vercel, jamais en ligne.
const PREVIEW = process.env.NODE_ENV === "development" || process.env.VERCEL_ENV === "preview";
export const PER_PAGE = 6;

export type Text = { title: string; subtitle: string; excerpt: string; html: string; minutes: number; seoTitle: string; seoDescription: string };
export type Article = {
  slug: string;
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

function render(body: string): string {
  // Un texte qui commence par une balise est déjà du HTML : on le garde tel quel.
  if (body.startsWith("<")) return body;
  return (markdown.parse(body, { async: false }) as string)
    .replace(VIDEO, '<div class="embed"><iframe src="https://www.youtube-nocookie.com/embed/$1" title="Vidéo" loading="lazy" allowfullscreen></iframe></div>')
    .replace(/<blockquote>\s*<p>\[!(VERSET|INFO)\]\s*/g, (_, kind) => `<blockquote class="${kind.toLowerCase()}"><p>`)
    .replace(/<img /g, '<img loading="lazy" ');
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
  const words = html.replace(/<style[\s\S]*?<\/style>/g, "").replace(/<[^>]+>/g, " ").split(/\s+/).filter(Boolean).length;
  const title = need("title"), excerpt = need("excerpt");
  const text: Text = { title, excerpt, subtitle: meta.subtitle ?? "", html, minutes: Math.max(1, Math.round(words / 200)), seoTitle: meta.seoTitle || title, seoDescription: meta.seoDescription || excerpt };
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

/** Du plus récent au plus ancien. */
export const getArticles = cache((): Article[] =>
  readdirSync(DIR, { withFileTypes: true })
    .filter((d) => d.isDirectory() && existsSync(path.join(DIR, d.name, "fr.md")))
    .map((d) => load(d.name))
    .filter((a) => a.online || PREVIEW)
    .sort((a, b) => b.date.localeCompare(a.date) || b.slug.localeCompare(a.slug)),
);

export const getArticle = (slug: string) => getArticles().find((a) => a.slug === slug);

export function findArticles({ q, category, page }: { q: string; category?: BlogCategory; page: number }) {
  const words = normalize(q).split(/\s+/).filter(Boolean);
  const inTitle = (a: Article) => words.every((w) => normalize(a.fr.title).includes(w));
  const found = getArticles()
    .filter((a) => !category || a.categories.includes(category))
    .filter((a) => {
      if (!words.length) return true;
      const text = normalize([a.fr.title, a.fr.subtitle, a.fr.excerpt, a.author, ...a.tags, ...a.categories.map((c) => BLOG_CATEGORIES[c]), a.fr.html.replace(/<style[\s\S]*?<\/style>|<[^>]+>/g, " "), a.en?.title].join(" "));
      return words.every((w) => text.includes(w));
    })
    .sort((a, b) => (words.length ? Number(inTitle(b)) - Number(inTitle(a)) : 0));
  return { total: found.length, pages: Math.max(1, Math.ceil(found.length / PER_PAGE)), items: found.slice((page - 1) * PER_PAGE, page * PER_PAGE) };
}

export function countCategories() {
  const articles = getArticles();
  return Object.entries(BLOG_CATEGORIES)
    .map(([id, label]) => ({ id: id as BlogCategory, label, count: articles.filter((a) => a.categories.some((c) => c === id)).length }))
    .filter((c) => c.count);
}

/** Mots-clés et catégories communs d'abord, puis les plus récents. */
export function relatedArticles(article: Article, max = 3) {
  const score = (a: Article) => a.tags.filter((t) => article.tags.includes(t)).length * 2 + a.categories.filter((c) => article.categories.includes(c)).length;
  return getArticles().filter((a) => a.slug !== article.slug && score(a) > 0).sort((a, b) => score(b) - score(a)).slice(0, max);
}
