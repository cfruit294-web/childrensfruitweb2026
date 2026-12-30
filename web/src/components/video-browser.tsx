"use client";

import { Children, useState, type ReactNode } from "react";

const normalize = (s: string) => s.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();

/** Recherche instantanée : les cartes sont déjà dans la page. */
export function VideoBrowser({ titles, children }: { titles: string[]; children: ReactNode }) {
  const [query, setQuery] = useState("");
  const q = normalize(query.trim());
  const shown = Children.toArray(children).filter((_, i) => normalize(titles[i]).includes(q));

  return (
    <>
      <label className="search">
        <span>Rechercher une vidéo</span>
        <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Ex. : Énigme" />
      </label>
      <p className="meta" role="status">{shown.length} vidéo{shown.length > 1 ? "s" : ""}</p>
      <div className="grid">{shown}</div>
    </>
  );
}
