"use client";

import Image from "next/image";
import Link from "next/link";
import Form from "next/form";
import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Icon, type IconName } from "@/components/video/icon";

export type NavLink = { href: string; label: string; badge?: number };
export type NavGroup = { title: string; icon: IconName; links: NavLink[] };
type Props = { groups: NavGroup[]; theme: "light" | "dark"; mini: boolean; unread: number; notes: React.ReactNode; quick: NavLink[]; name: string; role: string; account: React.ReactNode; children: React.ReactNode };

const remember = (key: string, value: string) => { document.cookie = `${key}=${value}; path=/gestion; max-age=31536000; samesite=lax`; };
const initials = (name: string) => name.trim().split(/\s+/).map((w) => [...w][0]).slice(0, 2).join("").toUpperCase();

/** Menu déroulant : se ferme au clic ailleurs, avec Échap, ou quand on change de page. */
function Drop({ label, title, className = "", children }: { label: React.ReactNode; title: string; className?: string; children: React.ReactNode }) {
  const ref = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const away = (e: Event) => { if (ref.current?.open && !ref.current.contains(e.target as Node)) ref.current.open = false; };
    const escape = (e: KeyboardEvent) => { if (e.key === "Escape" && ref.current?.open) { ref.current.open = false; ref.current.querySelector("summary")?.focus(); } };
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", escape);
    return () => { document.removeEventListener("pointerdown", away); document.removeEventListener("keydown", escape); };
  }, []);
  return <details ref={ref} className={`a-drop ${className}`}><summary aria-label={title} title={title}>{label}</summary><div className="a-pop" onClick={(e) => { if ((e.target as Element).closest("a") && ref.current) ref.current.open = false; }}>{children}</div></details>;
}

export function Shell({ groups, theme: saved, mini: savedMini, unread, notes, quick, name, role, account, children }: Props) {
  const path = usePathname(), params = useSearchParams();
  const [theme, setTheme] = useState(saved), [mini, setMini] = useState(savedMini), [drawer, setDrawer] = useState(false), [toggled, setToggled] = useState<Record<string, boolean>>({});
  // Le lien le plus précis gagne : « Dons vérifiés » plutôt que « Tous les dons ».
  const score = (href: string) => {
    const [base, query] = href.split("?"), wanted = [...new URLSearchParams(query)];
    if (base === "/gestion" ? path !== base : path !== base && !path.startsWith(`${base}/`)) return 0;
    if (wanted.some(([k, v]) => params.get(k) !== v)) return 0;
    return base.length * 10 + wanted.length;
  };
  const best = Math.max(1, ...groups.flatMap((g) => g.links.map((l) => score(l.href))));
  const active = groups.flatMap((g) => g.links).find((l) => score(l.href) === best);

  function toggleNav() {
    if (window.matchMedia("(max-width: 1000px)").matches) return setDrawer(!drawer);
    remember("cf_nav", mini ? "full" : "mini");
    setMini(!mini);
  }
  function toggleTheme() {
    const next = theme === "dark" ? "light" : "dark";
    remember("cf_theme", next);
    setTheme(next);
  }
  useEffect(() => {
    if (!drawer) return;
    const escape = (e: KeyboardEvent) => { if (e.key === "Escape") setDrawer(false); };
    document.addEventListener("keydown", escape);
    return () => document.removeEventListener("keydown", escape);
  }, [drawer]);

  return (
    <div className="don adm" data-theme={theme} data-mini={mini || undefined} data-drawer={drawer || undefined}>
      <aside className="g-side" id="menu-gestion" aria-label="Menu de gestion">
        <Link className="a-logo" href="/gestion" onClick={() => setDrawer(false)}><Image src="/logo.webp" alt="Children's Fruit, gestion" width={160} height={48} priority /></Link>
        <nav aria-label="Gestion">
          {groups.map((g) => {
            const here = g.links.some((l) => l === active), open = toggled[g.title] ?? here, total = g.links.reduce((s, l) => s + (l.badge ?? 0), 0);
            return (
              <div key={g.title} className="a-group" data-here={here || undefined}>
                <button type="button" aria-expanded={open && !mini} title={mini ? g.title : undefined} onClick={() => { if (mini) { remember("cf_nav", "full"); setMini(false); setToggled({ ...toggled, [g.title]: true }); } else setToggled({ ...toggled, [g.title]: !open }); }}>
                  <Icon name={g.icon} /><span>{g.title}</span>{total > 0 && !(open && !mini) && <b className="a-count">{total}</b>}<Icon name="down" />
                </button>
                <ul hidden={!open || mini}>{g.links.map((l) => <li key={l.href}><Link href={l.href} aria-current={l === active ? "page" : undefined} onClick={() => setDrawer(false)}>{l.label}{l.badge ? <> <b className="a-count">{l.badge}</b></> : null}</Link></li>)}</ul>
              </div>
            );
          })}
        </nav>
      </aside>
      <button type="button" className="a-veil" aria-label="Fermer le menu" tabIndex={drawer ? 0 : -1} hidden={!drawer} onClick={() => setDrawer(false)} />
      <div className="a-body">
        <header className="a-top">
          <button type="button" className="a-btn" aria-label="Ouvrir ou réduire le menu" aria-controls="menu-gestion" onClick={toggleNav}><Icon name="menu" /></button>
          <Form action="/gestion/recherche" className="a-search" role="search"><Icon name="search" /><input name="q" type="search" minLength={2} maxLength={100} required placeholder="Rechercher un don, un projet…" aria-label="Rechercher dans la gestion" /></Form>
          <div className="a-tools">
            {quick.length > 0 && <Drop title="Actions rapides" label={<span className="a-btn"><Icon name="plus" /></span>}><p className="a-pop-title">Actions rapides</p><ul>{quick.map((l) => <li key={l.label}><Link href={l.href}>{l.label}</Link></li>)}</ul></Drop>}
            <button type="button" className="a-btn a-full" aria-label="Plein écran" title="Plein écran" onClick={() => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.())?.catch(() => {})}><Icon name="expand" /></button>
            <button type="button" className="a-btn" aria-label={theme === "dark" ? "Passer au thème clair" : "Passer au thème sombre"} title={theme === "dark" ? "Thème clair" : "Thème sombre"} onClick={toggleTheme}><Icon name={theme === "dark" ? "sun" : "moon"} /></button>
            <Drop className="a-bell" title={`Notifications, ${unread} non lue(s)`} label={<span className="a-btn"><Icon name="bell" />{unread > 0 && <b className="a-dot">{unread > 99 ? "99+" : unread}</b>}</span>}>{notes}</Drop>
            <Drop className="a-user" title={`Mon compte, ${name}`} label={<><span className="a-avatar" aria-hidden="true">{initials(name)}</span><span className="a-who"><strong>{name}</strong><small>{role}</small></span></>}><p className="a-pop-title">{name}<small>{role}</small></p>{account}</Drop>
          </div>
        </header>
        <main id="contenu" className="g-main">{children}</main>
      </div>
    </div>
  );
}
