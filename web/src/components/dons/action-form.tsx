"use client";

import { to } from "@/lib/lang";
import { useLang } from "@/components/lang";
import { useRef, useState, useTransition } from "react";
import { reply, speak, type Lang } from "@/lib/learn-text";

type State = { ok?: string; error?: string; link?: string; go?: string; at?: number };
type Props = {
  action: (fd: FormData) => Promise<State>;
  submit: string;
  children?: React.ReactNode;
  className?: string;
  button?: string;
  /** Question posée avant l'envoi. */
  confirm?: string;
  /** Remplace le formulaire par le message de réussite. */
  once?: boolean;
  /** Vide les champs après une réussite. */
  clear?: boolean;
  /** Nom complet du bouton pour les lecteurs d'écran. */
  label?: string;
  /** Une formation en anglais garde ses boutons en anglais, même depuis le site français. */
  lang?: Lang;
};

export function ActionForm({ action, submit, children, className = "form", button = "btn btn-green", confirm: question, once, clear, label, lang: asked }: Props) {
  const site = useLang(), lang = asked ?? site, say = speak(lang);
  const [state, setState] = useState<State>({});
  const [pending, start] = useTransition();
  const key = useRef("");
  const status = useRef<HTMLParagraphElement>(null);
  const ask = useRef<HTMLDialogElement>(null);

  function send(form: HTMLFormElement) {
    if (pending) return;
    const fd = new FormData(form);
    for (const v of fd.values()) {
      if (v instanceof File && v.size > 4 * 1024 * 1024) return setState({ error: "Ce fichier dépasse 4 Mo. Envoyez une capture d'écran ou une photo plus légère." });
    }
    // Le même numéro sert tant que l'envoi n'a pas réussi : un double envoi ne compte qu'une fois.
    key.current ||= crypto.randomUUID();
    fd.set("form_key", key.current);
    start(async () => {
      let result: State;
      try { result = await action(fd); } catch { result = { error: "La connexion a été interrompue. Vérifiez votre réseau, puis réessayez." }; }
      if (result.go) return window.location.assign(to(site, result.go));
      if (!result.error) { key.current = ""; if (clear) form.reset(); }
      setState(result);
      requestAnimationFrame(() => status.current?.focus());
    });
  }

  const message = (state.ok || state.error) && (
    <p ref={status} tabIndex={-1} className={state.error ? "note note-bad" : "note note-ok"} role={state.error ? "alert" : "status"}>
      {reply(lang, state.error ?? state.ok ?? "")}{state.link && <> <a href={to(site, state.link)}>{state.link.startsWith("http") ? state.link : say("Ouvrir", "Open")}</a></>}
    </p>
  );
  if (once && state.ok) return message;
  return (
    <form className={className} onSubmit={(e) => { e.preventDefault(); if (question && ask.current) ask.current.showModal(); else send(e.currentTarget); }}>
      {children}
      {message}
      <button className={button} aria-label={label} disabled={pending} aria-busy={pending}>{pending ? say("Un instant…", "One moment…") : submit}</button>
      {question && <dialog ref={ask} className="ask" aria-label={say("Confirmation", "Please confirm")}><p>{question}</p><div><button type="button" onClick={() => ask.current?.close()}>{say("Annuler", "Cancel")}</button><button type="button" className="ask-ok" onClick={(e) => { const form = e.currentTarget.form; ask.current?.close(); if (form) send(form); }}>{say("Confirmer", "Confirm")}</button></div></dialog>}
    </form>
  );
}
