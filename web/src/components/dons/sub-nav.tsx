"use client";

import Link from "@/components/link";
import { usePath } from "@/components/lang";

export function SubNav({ links, label, root }: { links: [string, string][]; label: string; root: string }) {
  const path = usePath();
  return <nav aria-label={label}>{links.map(([href, text]) => <Link key={href} href={href} aria-current={(href === root ? path === href : path.startsWith(href)) ? "page" : undefined}>{text}</Link>)}</nav>;
}
