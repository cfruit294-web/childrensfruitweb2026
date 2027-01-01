"use client";

import NextForm from "next/form";
import type { ComponentProps } from "react";
import { useLang } from "@/components/lang";
import { to } from "@/lib/lang";

/** Formulaire de recherche : l'adresse s'écrit en français, comme pour les liens. */
export default function Form({ action, ...props }: Omit<ComponentProps<typeof NextForm>, "action"> & { action: string }) {
  return <NextForm action={to(useLang(), action)} {...props} />;
}
