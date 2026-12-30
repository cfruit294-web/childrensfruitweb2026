import "server-only";
import { today } from "@/lib/accounting";
import { fileArticles, type Article } from "@/lib/articles";
import { audit } from "@/lib/audit";
import { BLOG_CATEGORIES, type BlogCategory } from "@/lib/blog-categories";
import { CONTENT_KINDS, isVideo, titleOf, type ArticleData, type ArticleText, type ContentKind, type ContentRow, type VideoData } from "@/lib/content-types";
import { one, type Q } from "@/lib/db";
import { UserError } from "@/lib/errors";
import type { reader } from "@/lib/form";
import { notifyMember, notifyStaff } from "@/lib/notify";
import { can, type Role, type User } from "@/lib/permissions";
import { getSetting } from "@/lib/settings";
import { CATEGORY_IDS, slugify } from "@/lib/video";
import { findVideo } from "@/lib/youtube";

type Form = ReturnType<typeof reader>;
const path = (id: number) => `/gestion/contenus/${id}`;
const COVER = "/accueil/hero.webp";

async function readText(f: Form, prefix: string, post: boolean, body: string | null | undefined): Promise<ArticleText> {
  const get = (k: string, label: string, o: { max?: number; required?: boolean }) => f.text(prefix + k, label, o), written = get("body", "Texte", { max: 60_000 });
  if (!written && body !== null) throw new UserError("Texte : ce champ est obligatoire.");
  const plain = written.replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1").replace(/^https?:\S+$/gm, "").replace(/[#*_>`]+|\[!\w+\]/g, " ").replace(/\s+/g, " ").trim(), title = get("title", "Titre", { max: 150, required: true });
  return { title, subtitle: get("subtitle", "Sous-titre", { max: 200 }), excerpt: get("excerpt", "Résumé", { max: 400, required: !post }) || (plain.length > 160 ? `${plain.slice(0, 160).replace(/\s+\S*$/, "")}…` : plain) || title, body: written || null, seoTitle: get("seoTitle", "Titre pour Google", { max: 100 }), seoDescription: get("seoDescription", "Description pour Google", { max: 300 }) };
}
/** L'image vient de l'envoi de photos de la gestion, ou des photos déjà livrées avec le site. */
async function readImage(run: Q, f: Form, required: boolean): Promise<string> {
  const v = f.raw("image"), id = /^\/media\/([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})$/.exec(v)?.[1];
  if (!v && !required) return COVER;
  if (id ? await one("select 1 from files where id = $1::uuid and kind = 'media'", [id], run) : /^\/(?:blog|accueil)\/(?:[\w-]+\/)*[\w-]+\.(?:webp|jpe?g|png)$/.test(v)) return v;
  throw new UserError("Ajoutez une photo principale.");
}
async function readArticle(run: Q, f: Form, kind: ContentKind, user: User, before?: ArticleData): Promise<ArticleData> {
  const post = kind === "post", categories = (Object.keys(BLOG_CATEGORIES) as BlogCategory[]).filter((c) => f.checked(`cat_${c}`));
  if (!post && !categories.length) throw new UserError("Choisissez au moins une catégorie.");
  return {
    date: f.date("date", "Date de publication", true), image: await readImage(run, f, !post), imageAlt: f.text("imageAlt", "Description de la photo", { max: 200 }), author: f.text("author", "Auteur", { max: 80 }) || user.name,
    categories: categories.length ? categories : ["actualites"], tags: [...new Set(f.text("tags", "Mots-clés", { max: 300 }).split(",").map((t) => t.trim()).filter(Boolean))].slice(0, 12), featured: f.checked("featured"),
    fr: await readText(f, "", post, before?.fr.body), en: !post && f.raw("en_title") ? await readText(f, "en_", false, before?.en?.body) : null,
  };
}
const readVideo = (f: Form, before: VideoData): VideoData => ({ ...before, title: f.text("title", "Titre", { max: 150 }), short: f.text("short", "Résumé", { max: 400 }), categories: CATEGORY_IDS.filter((c) => f.checked(`cat_${c}`)), featured: f.checked("featured") });

const insert = async (run: Q, user: User, kind: ContentKind, slug: string, draft: object, live: object | null) =>
  (await one<{ id: number }>("insert into contents (kind, slug, draft, live, online, state, author_id) values ($1, $2, $3::jsonb, $4::jsonb, $4::jsonb is not null, case when $4::jsonb is null then 'draft' else 'live' end, $5) on conflict do nothing returning id", [kind, slug, JSON.stringify(draft), live && JSON.stringify(live), user.id], run))?.id;

export async function createArticle(run: Q, user: User, kind: "article" | "post", f: Form): Promise<number> {
  const data = await readArticle(run, f, kind, user), base = slugify(data.fr.title) || kind, used = new Set(fileArticles().map((a) => a.slug));
  for (let i = 1; i < 200; i++) {
    const slug = i === 1 ? base : `${base}-${i}`, id = used.has(slug) ? undefined : await insert(run, user, kind, slug, data, null);
    if (id) { await audit(run, user, `${CONTENT_KINDS[kind]} : brouillon créé`, "content", id, null, { title: data.fr.title }); return id; }
  }
  throw new UserError("Changez le titre : trop de contenus portent déjà ce nom.");
}
const fromFile = (a: Article): ArticleData => {
  const text = (t: Article["fr"]): ArticleText => ({ title: t.title, subtitle: t.subtitle, excerpt: t.excerpt, body: null, seoTitle: t.seoTitle === t.title ? "" : t.seoTitle, seoDescription: t.seoDescription === t.excerpt ? "" : t.seoDescription });
  return { date: a.date.slice(0, 10), image: a.image, imageAlt: a.imageAlt, author: a.author, categories: a.categories, tags: a.tags, featured: a.featured, fr: text(a.fr), en: a.en && text(a.en) };
};
/** Prend en main un contenu déjà en ligne (article livré avec le site ou vidéo de la chaîne), sans rien changer pour le public. */
export async function adopt(run: Q, user: User, kind: "article" | "video", key: string): Promise<number> {
  const old = await one<{ id: number }>("select id from contents where slug = $1 and (kind = 'video') = ($2 = 'video')", [key, kind], run);
  if (old) return old.id;
  let data: ArticleData | VideoData;
  if (kind === "video") {
    const v = /^[\w-]{11}$/.test(key) ? await findVideo(key) : null;
    if (!v) throw new UserError("Cette vidéo est introuvable sur YouTube.");
    data = { name: v.title, title: "", short: "", categories: [], featured: false, added: false };
  } else {
    const a = fileArticles().find((x) => x.slug === key);
    if (!a) throw new UserError("Cet article est introuvable.");
    data = fromFile(a);
  }
  const id = await insert(run, user, kind, key, data, data);
  if (!id) throw new UserError("Cet élément vient d'être ouvert par une autre personne. Rechargez la page.");
  return id;
}
export async function addVideo(run: Q, user: User, link: string, inChannel: (id: string) => Promise<boolean>): Promise<number> {
  const key = /^(?:https?:\/\/)?(?:www\.|m\.)?(?:youtube\.com\/(?:watch\?(?:[^#]*&)?v=|live\/|shorts\/|embed\/)|youtu\.be\/)([\w-]{11})(?:[?&#/].*)?$/.exec(link)?.[1];
  if (!key) throw new UserError("Collez le lien d'une vidéo YouTube, par exemple https://youtu.be/…");
  if (await one("select 1 from contents where kind = 'video' and slug = $1", [key], run)) throw new UserError("Cette vidéo est déjà gérée ici. Cherchez-la dans la liste.");
  const v = await findVideo(key);
  if (!v) throw new UserError("Cette vidéo est introuvable ou privée. Sur YouTube, choisissez « Publique » ou « Non répertoriée ».");
  if (await inChannel(key)) throw new UserError("Cette vidéo est déjà sur le site. Cherchez-la dans la liste.");
  if (!v.embeddable) throw new UserError("Le propriétaire de cette vidéo interdit de l'afficher sur un autre site.");
  const id = await insert(run, user, "video", key, { name: v.title, title: "", short: "", categories: [], featured: false, added: true } satisfies VideoData, null);
  await audit(run, user, "Vidéo ajoutée par son lien", "content", id!, null, { title: v.title, video: key });
  return id!;
}

const lock = async (run: Q, id: number, rev?: number): Promise<ContentRow> => {
  const c = Number.isSafeInteger(id) ? await one<ContentRow>("select * from contents where id = $1 for update", [id], run) : undefined;
  if (!c) throw new UserError("Ce contenu est introuvable.");
  if (rev !== undefined && c.rev !== rev) throw new UserError("Ce contenu a changé entre-temps. Rechargez la page pour voir la dernière version.");
  return c;
};
export async function saveContent(run: Q, user: User, id: number, rev: number, f: Form) {
  const c = await lock(run, id, rev), next = isVideo(c.draft) ? readVideo(f, c.draft) : await readArticle(run, f, c.kind, user, c.draft);
  await run("update contents set draft = $2::jsonb, state = 'draft', rev = rev + 1, updated_at = now(), submitted_by = null, submitted_at = null where id = $1", [id, JSON.stringify(next)]);
  await audit(run, user, `${CONTENT_KINDS[c.kind]} : brouillon modifié`, "content", id, null, { title: titleOf(next) });
}
async function publish(run: Q, user: User, c: ContentRow) {
  await run("update contents set live = draft, online = true, state = 'live', note = '', approved_by = $2, approved_at = now(), updated_at = now() where id = $1", [c.id, user.id]);
  await audit(run, user, `${CONTENT_KINDS[c.kind]} : publié sur le site`, "content", c.id, null, { title: titleOf(c.draft) });
}
/** Rend vrai si le contenu est en ligne tout de suite. */
export async function submitContent(run: Q, user: User, id: number, rev: number): Promise<boolean> {
  const c = await lock(run, id, rev), { accounts } = await getSetting("publishing", run);
  if (c.state === "submitted" || (c.state === "live" && c.online)) throw new UserError("Ce contenu a déjà changé d'état. Rechargez la page.");
  await run("update contents set state = 'submitted', submitted_by = $2, submitted_at = now(), note = '' where id = $1", [id, user.id]);
  if (accounts === 1) { await publish(run, user, c); return true; }
  await audit(run, user, `${CONTENT_KINDS[c.kind]} : publication demandée`, "content", id, null, { title: titleOf(c.draft) });
  await notifyStaff(run, "content.write", { title: `${CONTENT_KINDS[c.kind]} à relire`, body: `${user.name} demande la publication de « ${titleOf(c.draft)} ».`, link: path(id) }, user.id);
  return false;
}
const tell = async (run: Q, c: ContentRow, user: User, title: string, body: string) => {
  const author = c.submitted_by && c.submitted_by !== user.id ? await one<{ id: number; email: string }>("select id, email from users where id = $1 and active", [c.submitted_by], run) : undefined;
  if (author) await notifyMember(run, author, { title, body, link: path(c.id) });
};
export async function approveContent(run: Q, user: User, id: number, rev: number) {
  const c = await lock(run, id, rev);
  if (c.state !== "submitted") throw new UserError("Ce contenu n'attend plus d'accord. Rechargez la page.");
  if (c.submitted_by === user.id) throw new UserError("Vous avez demandé cette publication : l'accord doit venir d'un autre compte de l'équipe.");
  await publish(run, user, c);
  await tell(run, c, user, "Votre contenu est publié", `« ${titleOf(c.draft)} » est en ligne, avec l'accord de ${user.name}.`);
}
export async function returnContent(run: Q, user: User, id: number, rev: number, reason: string) {
  const c = await lock(run, id, rev);
  if (c.state !== "submitted") throw new UserError("Ce contenu n'attend plus d'accord. Rechargez la page.");
  await run("update contents set state = 'draft', note = $2 where id = $1", [id, reason]);
  await audit(run, user, `${CONTENT_KINDS[c.kind]} : à corriger`, "content", id, null, { title: titleOf(c.draft), reason });
  await tell(run, c, user, "Votre contenu est à corriger", `« ${titleOf(c.draft)} » : ${reason}`);
}
export async function withdrawContent(run: Q, user: User, id: number) {
  const c = await lock(run, id);
  if (!c.online) throw new UserError("Ce contenu n'est déjà plus en ligne.");
  await run("update contents set online = false, rev = rev + 1, state = case state when 'submitted' then 'draft' else state end, updated_at = now() where id = $1", [id]);
  await audit(run, user, `${CONTENT_KINDS[c.kind]} : retiré du site`, "content", id, { online: true }, { title: titleOf(c.live!), online: false });
}
export async function deleteDraft(run: Q, user: User, id: number) {
  const c = await lock(run, id);
  if (c.live) throw new UserError("Ce contenu a déjà été publié : il se retire du site, mais ne se supprime pas.");
  await run("delete from contents where id = $1", [id]);
  await audit(run, user, `${CONTENT_KINDS[c.kind]} : brouillon supprimé`, "content", id, { title: titleOf(c.draft) });
}
/** Comptes actifs qui peuvent écrire et donner leur accord. */
export const writers = async (run: Q) => (await run<{ role: Role; can_verify: boolean }>("select role, can_verify from users where active and role not in ('partner','volunteer')")).filter((u) => can(u, "content.write")).length;

export function stateOf(c: Pick<ContentRow, "state" | "online" | "live" | "note" | "draft">): [badge: string, label: string] {
  if (c.state === "submitted") return ["submitted", "Attend un accord"];
  if (c.state === "draft") return c.note ? ["rejected", "À corriger"] : ["draft", c.online ? "En ligne, modification en cours" : "Brouillon"];
  if (!c.online) return ["cancelled", "Retiré"];
  return !isVideo(c.draft) && c.draft.date > today() ? ["pending", "Programmé"] : ["verified", "En ligne"];
}
