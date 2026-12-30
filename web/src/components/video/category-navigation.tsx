import Link from "next/link";
import { CATEGORIES, CATEGORY_IDS, type CategoryId } from "@/lib/video";

export function CategoryNavigation({ current }: { current?: CategoryId | "series" }) {
  const links = [
    { key: "", href: "/webtv/videos", label: "Toutes les vidéos" },
    { key: "series", href: "/webtv/series", label: "Séries" },
    ...CATEGORY_IDS.map((c) => ({ key: c, href: `/webtv/categorie/${c}`, label: CATEGORIES[c].label })),
  ];
  return (
    <nav className="chips" aria-label="Catégories">
      {links.map((l) => <Link key={l.key} href={l.href} aria-current={l.key === current ? "page" : undefined}>{l.label}</Link>)}
    </nav>
  );
}
