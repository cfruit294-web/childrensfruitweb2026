import { speak } from "@/lib/lang";
import { getLang } from "@/lib/lang-server";
import Link from "@/components/link";
import { categoryText, CATEGORY_IDS, type CategoryId } from "@/lib/video";

export async function CategoryNavigation({ current }: { current?: CategoryId | "series" }) {
  const lang = await getLang(), say = speak(lang);
  const links = [
    { key: "", href: "/webtv/videos", label: say("Toutes les vidéos", "All videos") },
    { key: "series", href: "/webtv/series", label: say("Séries", "Series") },
    ...CATEGORY_IDS.map((c) => ({ key: c, href: `/webtv/categorie/${c}`, label: categoryText(lang, c).label })),
  ];
  return (
    <nav className="chips" aria-label={say("Catégories", "Categories")}>
      {links.map((l) => <Link key={l.key} href={l.href} aria-current={l.key === current ? "page" : undefined}>{l.label}</Link>)}
    </nav>
  );
}
