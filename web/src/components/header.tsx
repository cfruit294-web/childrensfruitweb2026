"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useRef, useState } from "react";
import { Icon } from "@/components/video/icon";

type Item = { href: string; label: string; also?: string; sub?: (readonly [string, string])[] };
const LINKS: Item[] = [
  { href: "/", label: "Accueil" },
  { href: "/a-propos", label: "À propos" },
  { href: "/programmes", label: "Nos programmes", sub: [
    ["/programmes#education-chretienne", "Éducation chrétienne"],
    ["/programmes#vacances-bibliques", "Vacances bibliques"],
    ["/programmes#films-et-productions", "Films et productions"],
    ["/programmes#mentorat-des-jeunes", "Mentorat des jeunes"],
    ["/programmes#concerts-et-evenements", "Concerts et événements"],
    ["/programmes#famille-et-societe", "Famille et société"],
  ] },
  { href: "/webtv", label: "Films et productions", also: "/live", sub: [
    ["/webtv", "Web TV"],
    ["/webtv/categorie/films", "Films"],
    ["/webtv/series", "Séries"],
    ["/webtv/categorie/enseignements", "Enseignements"],
    ["/live", "Live"],
  ] },
  { href: "/blog", label: "Blog" },
  { href: "/evenements", label: "Événements" },
  { href: "/partenariat", label: "Contact" },
];

export function Header() {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const [sub, setSub] = useState("");
  const search = useRef<HTMLDialogElement>(null);
  const close = () => { setOpen(false); setSub(""); };

  return (
    <header className="nav">
      <div className="container nav-row">
        <Link href="/" onClick={close} aria-label="Children's Fruit, accueil">
          <Image src="/logo.webp" alt="" width={154} height={44} priority />
        </Link>
        <nav id="menu" className={open ? "nav-links open" : "nav-links"} aria-label="Navigation principale" onKeyDown={(e) => {
          if (e.key !== "Escape") return;
          // D'abord le sous-menu, puis le menu.
          if (sub) {
            e.currentTarget.querySelector<HTMLElement>("[aria-expanded=true]")?.focus();
            setSub("");
          } else close();
        }}>
          {LINKS.map(({ href, label, also, sub: items }) => {
            const active = href === "/" ? path === "/" : path.startsWith(href) || (also !== undefined && path.startsWith(also));
            const link = <Link href={href} onClick={close} aria-current={active ? "page" : undefined}>{label}</Link>;
            if (!items) return <div key={href} className="nav-item">{link}</div>;
            return (
              <div key={href} className="nav-item" data-open={sub === href || undefined}
                onPointerEnter={(e) => e.pointerType === "mouse" && !open && setSub(href)}
                onPointerLeave={(e) => e.pointerType === "mouse" && !open && setSub("")}
                onBlur={(e) => !open && !e.currentTarget.contains(e.relatedTarget) && setSub("")}>
                {link}
                <button type="button" className="nav-sub-btn" aria-label={`Sous-menu ${label}`} aria-expanded={sub === href} onClick={() => setSub(sub === href ? "" : href)}><Icon name="down" /></button>
                <ul className="nav-sub">{items.map(([to, text]) => <li key={to}><Link href={to} onClick={close}>{text}</Link></li>)}</ul>
              </div>
            );
          })}
          <Link href="/don" onClick={close} className="btn btn-orange btn-sm">Soutenir la mission</Link>
        </nav>
        <div className="nav-tools">
          <button type="button" className="nav-icon" aria-label="Rechercher" onClick={() => { close(); search.current?.showModal(); }}><Icon name="search" /></button>
          <button type="button" className="nav-icon nav-toggle" aria-label={open ? "Fermer le menu" : "Ouvrir le menu"} aria-expanded={open} aria-controls="menu" onClick={() => { setOpen(!open); setSub(""); }}><Icon name={open ? "close" : "menu"} /></button>
        </div>
      </div>
      <dialog ref={search} className="site-search" aria-labelledby="site-search-title" onClick={(e) => e.target === e.currentTarget && e.currentTarget.close()}>
        <form action="/blog" role="search">
          <h2 id="site-search-title">Que cherchez-vous ?</h2>
          <input type="search" name="q" required maxLength={100} autoFocus aria-label="Votre recherche" placeholder="Ex. : concert, Énigme…" />
          <div className="actions">
            <button className="btn btn-green">Dans les articles</button>
            <button className="btn btn-outline" formAction="/webtv/videos">Dans les vidéos</button>
            <button type="button" className="btn btn-plain" onClick={() => search.current?.close()}>Fermer</button>
          </div>
        </form>
      </dialog>
    </header>
  );
}
