"use client";

import { useState } from "react";

/** Toujours visible sur grand écran, replié derrière un bouton sur téléphone. */
export function Menu({ children }: { children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  return <><button type="button" className="btn btn-dark btn-sm g-toggle" aria-expanded={open} aria-controls="menu-gestion" onClick={() => setOpen(!open)}>Menu de gestion</button><div id="menu-gestion" className={open ? "g-menu open" : "g-menu"}>{children}</div></>;
}
