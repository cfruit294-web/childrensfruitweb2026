"use client";

import Form from "next/form";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Header } from "@/components/header";
import { Icon, type IconName } from "@/components/video/icon";
import { setSidebar, useLibrary } from "@/lib/library";

type Item = { href: string; label: string; icon: IconName };
const GROUPS: { title: string; items: Item[] }[] = [
  { title: "Web TV", items: [
    { href: "/webtv", label: "Accueil", icon: "home" },
    { href: "/webtv/decouvrir", label: "Découvrir", icon: "compass" },
    { href: "/webtv/videos", label: "Toutes les vidéos", icon: "grid" },
  ] },
  { title: "Catégories", items: [
    { href: "/webtv/categorie/films", label: "Films", icon: "film" },
    { href: "/webtv/series", label: "Séries", icon: "series" },
    { href: "/webtv/categorie/enseignements", label: "Enseignements", icon: "book" },
    { href: "/webtv/categorie/enfants", label: "Programmes pour enfants", icon: "child" },
  ] },
  { title: "Ma sélection", items: [
    { href: "/webtv/favoris", label: "Favoris", icon: "heart" },
    { href: "/webtv/historique", label: "Historique", icon: "clock" },
    { href: "/webtv/abonnements", label: "Mes abonnements", icon: "bell" },
  ] },
];
const TABS: Item[] = [
  { href: "/webtv", label: "Accueil", icon: "home" },
  { href: "/webtv/videos", label: "Vidéos", icon: "search" },
  { href: "/webtv/series", label: "Séries", icon: "series" },
  { href: "/webtv/favoris", label: "Favoris", icon: "heart" },
];

function Logo() {
  return <Link href="/webtv" className="tv-logo" aria-label="Children's Fruit, accueil de la Web TV"><Image src="/logo.webp" alt="" width={154} height={44} priority /></Link>;
}

export function VideoShell({ children }: { children: ReactNode }) {
  const path = usePathname();
  const mode = useLibrary()?.sidebar ?? "auto";
  const side = useRef<HTMLElement>(null);
  const opener = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const isActive = (href: string) => path === href || (href === "/webtv/series" && path.startsWith("/webtv/serie/"));
  const close = () => setOpen(false);

  useEffect(() => {
    if (!open) return;
    const button = opener.current;
    side.current?.querySelector<HTMLElement>("a, button")?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
      button?.focus();
    };
  }, [open]);

  return (
    <>
    <div className="tv-bar" inert={open}><Header /></div>
    <div className="tv" data-side={mode} data-open={open || undefined}>
      <aside className="tv-side" id="tv-menu" ref={side}>
        <div className="tv-side-head">
          <Logo />
          <button type="button" className="round tv-toggle" aria-label="Réduire ou agrandir le menu" onClick={() => setSidebar(side.current!.offsetWidth > 150 ? "mini" : "full")}><Icon name="menu" /></button>
          <button type="button" className="round tv-close" aria-label="Fermer le menu" onClick={close}><Icon name="close" /></button>
        </div>
        <Form action="/webtv/videos" className="tv-search" role="search" onSubmit={close}>
          <Icon name="search" />
          <input type="search" name="q" maxLength={100} placeholder="Rechercher" aria-label="Rechercher une vidéo" />
        </Form>
        <nav aria-label="Web TV">
          {GROUPS.map((g) => (
            <div key={g.title} className="tv-group">
              <p>{g.title}</p>
              <ul>
                {g.items.map((i) => (
                  <li key={i.href}>
                    <Link href={i.href} title={i.label} onClick={close} aria-current={isActive(i.href) ? "page" : undefined}><Icon name={i.icon} /><span>{i.label}</span></Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </nav>
      </aside>
      <div className="tv-veil" onClick={close} />
      <main id="contenu" className="tv-main" inert={open}>
        {children}
        <footer className="tv-foot">© Children&apos;s Fruit · <Link href="/partenariat">Contact</Link> · <Link href="/blog">Blog</Link></footer>
      </main>
      <nav className="tv-tabs" aria-label="Navigation rapide" inert={open}>
        {TABS.map((i) => <Link key={i.href} href={i.href} aria-current={isActive(i.href) ? "page" : undefined}><Icon name={i.icon} /><span>{i.label}</span></Link>)}
        <button ref={opener} type="button" aria-expanded={open} aria-controls="tv-menu" onClick={() => setOpen(true)}><Icon name="menu" /><span>Rubriques</span></button>
      </nav>
    </div>
    </>
  );
}
