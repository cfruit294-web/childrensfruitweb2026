"use client";

import { type Lang, speak } from "@/lib/lang";
import { useLang } from "@/components/lang";
import Link from "@/components/link";
import { useCallback, useEffect, useState } from "react";
import { deleteComment, postComment, reportComment } from "@/app/[lang]/webtv/actions";
import { ActionForm } from "@/components/dons/action-form";
import type { CommentList } from "@/lib/comments";

const when = (d: string, lang: Lang) => new Intl.DateTimeFormat(lang === "en" ? "en-GB" : "fr-FR", { dateStyle: "medium", timeZone: "Africa/Abidjan" }).format(new Date(d));

/** La page de la vidéo est la même pour tous ; les commentaires sont lus à part, avec le compte de la personne. */
export function Comments({ video, href }: { video: string; href: string }) {
  const lang = useLang(), say = speak(lang);
  const [list, setList] = useState<CommentList | null>(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);

  const read = useCallback(async (before?: number): Promise<CommentList | null> => {
    try {
      const r = await fetch(`/api/commentaires/${video}${before ? `?avant=${before}` : ""}`);
      return r.ok ? ((await r.json()) as CommentList) : null;
    } catch { return null; }
  }, [video]);
  const show = useCallback((r: CommentList | null) => { setFailed(!r); if (r) setList(r); }, []);
  useEffect(() => {
    let here = true;
    read().then((r) => { if (here) show(r); });
    return () => { here = false; };
  }, [read, show]);

  async function more() {
    if (!list) return;
    setBusy(true);
    const r = await read(list.comments.at(-1)?.id);
    setBusy(false);
    if (r) setList({ ...r, comments: [...list.comments, ...r.comments] });
  }
  const then = async (result: ReturnType<typeof postComment>) => {
    const r = await result;
    if (!r.error) show(await read());
    return r;
  };

  return (
    <section className="cmts" aria-labelledby="commentaires">
      <h2 id="commentaires">{say("Commentaires", "Comments")}{list && list.total > 0 && ` (${list.total})`}</h2>
      {failed && !list && <p className="soft">{say("Les commentaires ne sont pas disponibles pour le moment.", "Comments are not available right now.")}</p>}
      {!failed && !list && <p className="soft">{say("Chargement…", "Loading…")}</p>}
      {list && (!list.me ? (
        <div className="cmt-join"><p>{say("Connectez-vous pour écrire un commentaire.", "Sign in to write a comment.")}</p>
          <p className="vactions"><Link href={`/connexion?retour=${encodeURIComponent(href)}`} className="btn btn-orange">{say("Me connecter", "Sign in")}</Link><Link href="/connexion/creer-un-compte" className="btn btn-ghost">{say("Créer un compte", "Create an account")}</Link></p></div>
      ) : !list.me.ready ? (
        <div className="cmt-join"><p>{say("Confirmez votre adresse e-mail pour écrire un commentaire.", "Confirm your e-mail address to write a comment.")}</p><p><Link href="/espace" className="btn btn-orange">{say("Ouvrir mon espace", "Open my space")}</Link></p></div>
      ) : (
        <ActionForm action={(fd) => then(postComment(video, fd))} submit={say("Publier", "Post")} className="cmt-form" button="btn btn-orange" clear>
          <label>{say("Votre commentaire", "Your comment")}<textarea name="body" required maxLength={1000} rows={3} aria-describedby="cmt-aide" /></label>
          <p id="cmt-aide" className="soft">{say(`Publié sous le nom « ${list.me.name} », visible par tous. Restez respectueux.`, `Posted under the name “${list.me.name}”, visible to everyone. Please be respectful.`)}</p>
        </ActionForm>
      ))}
      {list && !list.comments.length && <p className="soft">{say("Aucun commentaire. Soyez le premier à réagir.", "No comments yet. Be the first to respond.")}</p>}
      {list && list.comments.length > 0 && <ul>{list.comments.map((c) => (
        <li key={c.id}>
          <p className="cmt-head"><strong>{c.name}</strong>{c.team && <span className="cmt-team">{say("Équipe Children's Fruit", "Children's Fruit team")}</span>}<time dateTime={c.date}>{when(c.date, lang)}</time></p>
          <p className="cmt-body">{c.body}</p>
          {c.mine ? <ActionForm action={() => then(deleteComment(c.id))} submit={say("Supprimer", "Delete")} className="" button="cmt-link" confirm={say("Supprimer votre commentaire ?", "Delete your comment?")} />
            : list.me && (c.reported ? <p className="soft">{say("Signalé à notre équipe.", "Reported to our team.")}</p> : <ActionForm action={() => reportComment(c.id)} submit={say("Signaler", "Report")} className="" button="cmt-link" once confirm={say("Signaler ce commentaire à notre équipe ?", "Report this comment to our team?")} />)}
        </li>
      ))}</ul>}
      {list?.more && <button type="button" className="btn btn-ghost" onClick={more} disabled={busy}>{busy ? say("Un instant…", "One moment…") : say("Voir plus de commentaires", "Show more comments")}</button>}
    </section>
  );
}
