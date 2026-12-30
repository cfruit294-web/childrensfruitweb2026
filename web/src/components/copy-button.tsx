"use client";

import { useState } from "react";

export function CopyButton({ value, label }: { value: string; label: string }) {
  const [state, setState] = useState("Copier");
  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setState("Copié");
    } catch {
      setState("Copie impossible");
    }
    setTimeout(() => setState("Copier"), 2000);
  }
  return (
    <button type="button" className="btn btn-outline btn-sm" onClick={copy} aria-label={`${state} : numéro ${label}`}>{state}</button>
  );
}
