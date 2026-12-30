"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";

const LINKS = [
  ["/", "Accueil"],
  ["/webtv", "Web TV"],
  ["/live", "Live"],
  ["/blog", "Blog"],
  ["/partenariat", "Contact"],
] as const;

export function Header() {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);

  return (
    <header className="nav">
      <div className="container nav-row">
        <Link href="/" onClick={close} aria-label="Children's Fruit, accueil">
          <Image src="/logo.webp" alt="Children's Fruit" width={154} height={44} priority />
        </Link>
        <button className="nav-toggle" aria-expanded={open} aria-controls="menu" onClick={() => setOpen(!open)}>
          {open ? "Fermer" : "Menu"}
        </button>
        <nav id="menu" className={open ? "nav-links open" : "nav-links"} aria-label="Navigation principale">
          {LINKS.map(([href, label]) => {
            const active = href === "/" ? path === "/" : path.startsWith(href);
            return (
              <Link key={href} href={href} onClick={close} aria-current={active ? "page" : undefined}>
                {label}
              </Link>
            );
          })}
          <Link href="/don" onClick={close} className="btn btn-orange btn-sm">Faire un don</Link>
        </nav>
      </div>
    </header>
  );
}
