"use client";

import Link from "next/link";
import { useId, useRef } from "react";
import { Icon } from "@/components/video/icon";
import { share } from "@/components/video/share";
import { removeFromHistory, toggleFavorite, useLibrary } from "@/lib/library";

type Props = { id: string; title: string; href: string; series: { title: string; href: string } | null };

export function CardMenu({ id, title, href, series }: Props) {
  const lib = useLibrary();
  const menuId = useId();
  const button = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const favorite = lib?.favorites.includes(id);
  const close = () => menu.current?.hidePopover();

  // Le menu s'affiche au-dessus de tout : il se place à côté de son bouton.
  function place() {
    const b = button.current!.getBoundingClientRect();
    const m = menu.current!;
    const width = 230, height = 190;
    m.style.left = `${Math.max(8, Math.min(b.right - width, innerWidth - width - 8))}px`;
    m.style.top = `${b.bottom + height > innerHeight ? Math.max(8, b.top - height) : b.bottom + 4}px`;
  }

  return (
    <>
      <button ref={button} type="button" className="vmore" popoverTarget={menuId} onClick={place} aria-label={`Options : ${title}`}><Icon name="more" /></button>
      <div ref={menu} id={menuId} popover="auto" className="vmenu">
        <button type="button" onClick={() => { toggleFavorite(id); close(); }}><Icon name="heart" filled={favorite} />{favorite ? "Retirer des favoris" : "Ajouter aux favoris"}</button>
        <button type="button" onClick={() => { close(); share(title, href); }}><Icon name="share" />Partager</button>
        {series && <Link href={series.href} onClick={close}><Icon name="series" />Voir la série</Link>}
        {lib?.history.some((h) => h.id === id) && <button type="button" onClick={() => { close(); removeFromHistory(id); }}><Icon name="close" />Retirer de l&apos;historique</button>}
      </div>
    </>
  );
}
