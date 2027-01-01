"use client";

import NextLink from "next/link";
import type { ComponentProps } from "react";
import { useLang } from "@/components/lang";
import { to } from "@/lib/lang";

/** Lien du site : l'adresse s'écrit toujours en français, /en s'ajoute sur les pages anglaises. */
export default function Link({ href, ...props }: Omit<ComponentProps<typeof NextLink>, "href"> & { href: string }) {
  return <NextLink href={to(useLang(), href)} {...props} />;
}
