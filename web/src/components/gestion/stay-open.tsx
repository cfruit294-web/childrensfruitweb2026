"use client";

import { useState } from "react";

/** Garde son état de départ : le message de confirmation reste visible après l'enregistrement. */
export function StayOpen({ title, open, children }: { title: string; open: boolean; children: React.ReactNode }) {
  const [start] = useState(open);
  return <details open={start}><summary>{title}</summary>{children}</details>;
}
