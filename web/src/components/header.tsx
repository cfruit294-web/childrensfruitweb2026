"use client";

import Image from "next/image";
import Link from "@/components/link";
import { useRef, useState } from "react";
import { useLang, usePath, useSay } from "@/components/lang";
import { Icon } from "@/components/video/icon";
import { to } from "@/lib/lang";

type Text = readonly [fr: string, en: string];
type Item = { href: string; label: Text; also?: string; sub?: (readonly [string, Text])[] };
const LINKS: Item[] = [
  { href: "/", label: ["Accueil", "Home"] },
  { href: "/a-propos", label: ["À propos", "About"] },
  { href: "/programmes", label: ["Nos programmes", "Our programmes"], sub: [
    ["/programmes#education-chretienne", ["Éducation chrétienne", "Christian education"]],
    ["/programmes#vacances-bibliques", ["Vacances bibliques", "Holiday Bible camps"]],
    ["/programmes#films-et-productions", ["Films et productions", "Films and productions"]],
    ["/programmes#mentorat-des-jeunes", ["Mentorat des jeunes", "Youth mentoring"]],
    ["/programmes#concerts-et-evenements", ["Concerts et événements", "Concerts and events"]],
    ["/programmes#famille-et-societe", ["Famille et société", "Family and society"]],
  ] },
  { href: "/webtv", label: ["Films et productions", "Films and productions"], also: "/live", sub: [
    ["/webtv", ["Web TV", "Web TV"]],
    ["/webtv/categorie/films", ["Films", "Films"]],
    ["/webtv/series", ["Séries", "Series"]],
    ["/webtv/categorie/enseignements", ["Enseignements", "Teachings"]],
    ["/live", ["Live", "Live"]],
  ] },
  { href: "/formations", label: ["Formations", "Classroom"], sub: [
    ["/formations", ["Toutes les formations", "All courses"]],
    ["/espace/formations", ["Mes formations", "My courses"]],
    ["/certificat", ["Vérifier un certificat", "Verify a certificate"]],
  ] },
  { href: "/blog", label: ["Blog", "Blog"] },
  { href: "/evenements", label: ["Événements", "Events"] },
  { href: "/partenariat", label: ["Contact", "Contact"] },
];

/** Compte étudiant, ouvert dès la confirmation de l'e-mail. Sa page mène aussi aux comptes bénévole et partenaire. */
const SIGN_UP = "/connexion/creer-un-compte?type=etudiant";

/** Passe à l'autre langue en restant sur la même page. */
function LangSwitch({ path }: { path: string }) {
  const other = useLang() === "en" ? "fr" : "en", href = to(other, path);
  return (
    <a href={href} hrefLang={other} lang={other} className="nav-lang" aria-label={other === "en" ? "English version" : "Version française"} onClick={(e) => {
      if (!location.search || e.ctrlKey || e.metaKey || e.shiftKey) return;
      e.preventDefault();
      location.assign(href + location.search);
    }}>{other.toUpperCase()}</a>
  );
}

export function Header() {
  const path = usePath(), lang = useLang(), say = useSay();
  const [open, setOpen] = useState(false);
  const [sub, setSub] = useState("");
  const search = useRef<HTMLDialogElement>(null);
  const close = () => { setOpen(false); setSub(""); };

  return (
    <header className="nav">
      <div className="container nav-row">
        <Link href="/" onClick={close} aria-label={say("Children's Fruit, accueil", "Children's Fruit, home")}>
          <Image src="/logo.webp" alt="" width={154} height={44} priority />
        </Link>
        <nav id="menu" className={open ? "nav-links open" : "nav-links"} aria-label={say("Navigation principale", "Main navigation")} onKeyDown={(e) => {
          if (e.key !== "Escape") return;
          // D'abord le sous-menu, puis le menu.
          if (sub) {
            e.currentTarget.querySelector<HTMLElement>("[aria-expanded=true]")?.focus();
            setSub("");
          } else close();
        }}>
          {LINKS.map(({ href, label: names, also, sub: items }) => {
            const label = say(...names);
            const active = href === "/" ? path === "/" : path.startsWith(href) || (also !== undefined && path.startsWith(also));
            const link = <Link href={href} onClick={close} aria-current={active ? "page" : undefined}>{label}</Link>;
            if (!items) return <div key={href} className="nav-item">{link}</div>;
            return (
              <div key={href} className="nav-item" data-open={sub === href || undefined}
                onPointerEnter={(e) => e.pointerType === "mouse" && !open && setSub(href)}
                onPointerLeave={(e) => e.pointerType === "mouse" && !open && setSub("")}
                onBlur={(e) => !open && !e.currentTarget.contains(e.relatedTarget) && setSub("")}>
                {link}
                <button type="button" className="nav-sub-btn" aria-label={say(`Sous-menu ${label}`, `${label} submenu`)} aria-expanded={sub === href} onClick={() => setSub(sub === href ? "" : href)}><Icon name="down" /></button>
                <ul className="nav-sub">{items.map(([to, text]) => <li key={to}><Link href={to} onClick={close}>{say(...text)}</Link></li>)}</ul>
              </div>
            );
          })}
          <Link href={SIGN_UP} onClick={close} className="btn btn-green btn-sm">{say("Créer un compte", "Create an account")}</Link>
          <Link href="/don" onClick={close} className="btn btn-orange btn-sm">{say("Soutenir la mission", "Support the mission")}</Link>
          <Link href="/connexion" onClick={close} className="nav-login">{say("J'ai déjà un compte : me connecter", "I already have an account: sign in")}</Link>
        </nav>
        <div className="nav-tools">
          <Link href={SIGN_UP} onClick={close} className="btn btn-green btn-sm nav-join">{say("S'inscrire", "Sign up")}</Link>
          <LangSwitch path={path} />
          <button type="button" className="nav-icon" aria-label={say("Rechercher", "Search")} onClick={() => { close(); search.current?.showModal(); }}><Icon name="search" /></button>
          <button type="button" className="nav-icon nav-toggle" aria-label={open ? say("Fermer le menu", "Close the menu") : say("Ouvrir le menu", "Open the menu")} aria-expanded={open} aria-controls="menu" onClick={() => { setOpen(!open); setSub(""); }}><Icon name={open ? "close" : "menu"} /></button>
        </div>
      </div>
      <dialog ref={search} className="site-search" aria-labelledby="site-search-title" onClick={(e) => e.target === e.currentTarget && e.currentTarget.close()}>
        <form action={to(lang, "/blog")} role="search">
          <h2 id="site-search-title">{say("Que cherchez-vous ?", "What are you looking for?")}</h2>
          <input type="search" name="q" required maxLength={100} autoFocus aria-label={say("Votre recherche", "Your search")} placeholder={say("Ex. : concert, Énigme…", "E.g. concert, Énigme…")} />
          <div className="actions">
            <button className="btn btn-green">{say("Dans les articles", "In the articles")}</button>
            <button className="btn btn-outline" formAction={to(lang, "/webtv/videos")}>{say("Dans les vidéos", "In the videos")}</button>
            <button type="button" className="btn btn-plain" onClick={() => search.current?.close()}>{say("Fermer", "Close")}</button>
          </div>
        </form>
      </dialog>
    </header>
  );
}
