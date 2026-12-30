"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { deleteComment, postComment, reportComment } from "@/app/webtv/actions";
import { ActionForm } from "@/components/dons/action-form";
import type { CommentList } from "@/lib/comments";

const when = (d: string) => new Intl.DateTimeFormat("fr-FR", { dateStyle: "medium", timeZone: "Africa/Abidjan" }).format(new Date(d));

/** La page de la vidéo est la même pour tous ; les commentaires sont lus à part, avec le compte de la personne. */
export function Comments({ video, href }: { video: string; href: string }) {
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
      <h2 id="commentaires">Commentaires{list && list.total > 0 && ` (${list.total})`}</h2>
      {failed && !list && <p className="soft">Les commentaires ne sont pas disponibles pour le moment.</p>}
      {!failed && !list && <p className="soft">Chargement…</p>}
      {list && (!list.me ? (
        <div className="cmt-join"><p>Connectez-vous pour écrire un commentaire.</p>
          <p className="vactions"><Link href={`/connexion?retour=${encodeURIComponent(href)}`} className="btn btn-orange">Me connecter</Link><Link href="/connexion/creer-un-compte" className="btn btn-ghost">Créer un compte</Link></p></div>
      ) : !list.me.ready ? (
        <div className="cmt-join"><p>Confirmez votre adresse e-mail pour écrire un commentaire.</p><p><Link href="/espace" className="btn btn-orange">Ouvrir mon espace</Link></p></div>
      ) : (
        <ActionForm action={(fd) => then(postComment(video, fd))} submit="Publier" className="cmt-form" button="btn btn-orange" clear>
          <label>Votre commentaire<textarea name="body" required maxLength={1000} rows={3} aria-describedby="cmt-aide" /></label>
          <p id="cmt-aide" className="soft">Publié sous le nom « {list.me.name} », visible par tous. Restez respectueux.</p>
        </ActionForm>
      ))}
      {list && !list.comments.length && <p className="soft">Aucun commentaire. Soyez le premier à réagir.</p>}
      {list && list.comments.length > 0 && <ul>{list.comments.map((c) => (
        <li key={c.id}>
          <p className="cmt-head"><strong>{c.name}</strong>{c.team && <span className="cmt-team">Équipe Children&apos;s Fruit</span>}<time dateTime={c.date}>{when(c.date)}</time></p>
          <p className="cmt-body">{c.body}</p>
          {c.mine ? <ActionForm action={() => then(deleteComment(c.id))} submit="Supprimer" className="" button="cmt-link" confirm="Supprimer votre commentaire ?" />
            : list.me && (c.reported ? <p className="soft">Signalé à notre équipe.</p> : <ActionForm action={() => reportComment(c.id)} submit="Signaler" className="" button="cmt-link" once confirm="Signaler ce commentaire à notre équipe ?" />)}
        </li>
      ))}</ul>}
      {list?.more && <button type="button" className="btn btn-ghost" onClick={more} disabled={busy}>{busy ? "Un instant…" : "Voir plus de commentaires"}</button>}
    </section>
  );
}
