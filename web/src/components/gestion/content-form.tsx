import { ActionForm } from "@/components/dons/action-form";
import { Area, Check, Field } from "@/components/dons/fields";
import { Editor, PhotoField } from "@/components/gestion/editor";
import { BLOG_CATEGORIES } from "@/lib/blog-categories";
import type { ArticleData, VideoData } from "@/lib/content-types";
import { CATEGORIES } from "@/lib/video";

type Action = (fd: FormData) => Promise<{ ok?: string; error?: string; go?: string }>;
const KEEP = "Ce texte a une mise en page faite à la main. Laissez cette case vide pour le garder. Si vous écrivez ici, votre texte le remplace.";
export function ArticleForm({ action, post, d, author, date }: { action: Action; post: boolean; d?: ArticleData; author: string; date: string }) {
  const fr = d?.fr, en = d?.en;
  return (
    <ActionForm action={action} submit="Enregistrer le brouillon">
      <Field label="Titre" name="title" required maxLength={150} defaultValue={fr?.title} />
      {!post && <><Field label="Sous-titre (facultatif)" name="subtitle" defaultValue={fr?.subtitle} /><Area label="Résumé" name="excerpt" required maxLength={400} rows={2} defaultValue={fr?.excerpt} /></>}
      <PhotoField name="image" label={post ? "Photo (facultative)" : "Photo principale"} value={d?.image ?? ""} hint="Vérifiez que les personnes visibles, ou les parents des enfants, sont d'accord." />
      <Field label="Description de la photo" name="imageAlt" defaultValue={d?.imageAlt} hint="Lue aux personnes aveugles, et utile pour Google" />
      <Editor name="body" label="Texte" value={fr?.body ?? ""} rows={post ? 7 : 18} required={!d || fr?.body !== null} hint={d && fr?.body === null ? KEEP : "Laissez une ligne vide entre deux paragraphes."} />
      <div className="two"><Field label="Date de publication" name="date" type="date" required defaultValue={d?.date ?? date} hint="Une date future programme la parution" /><Field label="Auteur" name="author" maxLength={80} defaultValue={d?.author ?? author} /></div>
      <fieldset><legend>Catégories{post && " (facultatif)"}</legend><div className="c-checks">{Object.entries(BLOG_CATEGORIES).map(([id, label]) => <Check key={id} label={label} name={`cat_${id}`} defaultChecked={d?.categories.some((c) => c === id)} />)}</div></fieldset>
      <Field label="Mots-clés, séparés par des virgules (facultatif)" name="tags" maxLength={300} defaultValue={d?.tags.join(", ")} />
      <Check label="Mettre à la une du blog" name="featured" defaultChecked={d?.featured} />
      {!post && <><details><summary>Référencement Google (facultatif)</summary><Field label="Titre pour Google" name="seoTitle" maxLength={100} defaultValue={fr?.seoTitle} /><Area label="Description pour Google" name="seoDescription" maxLength={300} rows={2} defaultValue={fr?.seoDescription} /></details>
        <details open={Boolean(en)}><summary>Version anglaise (facultatif)</summary><Field label="Titre anglais" name="en_title" maxLength={150} defaultValue={en?.title} hint="Sans titre anglais, l'article reste en français seulement" /><Field label="Sous-titre anglais" name="en_subtitle" defaultValue={en?.subtitle} /><Area label="Résumé anglais" name="en_excerpt" maxLength={400} rows={2} defaultValue={en?.excerpt} /><Editor name="en_body" label="Texte anglais" value={en?.body ?? ""} hint={en?.body === null ? KEEP : undefined} /><input type="hidden" name="en_seoTitle" value={en?.seoTitle ?? ""} /><input type="hidden" name="en_seoDescription" value={en?.seoDescription ?? ""} /></details></>}
    </ActionForm>
  );
}
export const VideoForm = ({ action, d }: { action: Action; d: VideoData }) => (
  <ActionForm action={action} submit="Enregistrer le brouillon">
    <Field label="Titre sur le site" name="title" maxLength={150} defaultValue={d.title} placeholder={d.name} hint="Vide : le titre de YouTube" />
    <Area label="Résumé sur le site" name="short" maxLength={400} defaultValue={d.short} placeholder="Vide : le début de la description YouTube" />
    <fieldset><legend>Catégories</legend><p className="meta">Si vous ne cochez rien, la vidéo garde son classement actuel.</p><div className="c-checks">{Object.entries(CATEGORIES).map(([id, c]) => <Check key={id} label={c.label} name={`cat_${id}`} defaultChecked={d.categories.some((x) => x === id)} />)}</div></fieldset>
    <Check label="Mettre à la une de l'accueil et de la Web TV" name="featured" defaultChecked={d.featured} />
  </ActionForm>
);
