import { getSay } from "@/lib/lang-server";
import Link from "@/components/link";

export async function BlogPagination({ page, pages, href }: { page: number; pages: number; href: (page: number) => string }) {
  const say = await getSay();
  if (pages < 2) return null;
  // Première, dernière et voisines : 1 … 4 5 6 … 12
  const shown = Array.from({ length: pages }, (_, i) => i + 1).filter((n) => n === 1 || n === pages || Math.abs(n - page) < 2);
  return (
    <nav className="pages" aria-label={say("Pages du blog", "Blog pages")}>
      {page > 1 && <Link href={href(page - 1)} rel="prev">{say("Précédent", "Previous")}</Link>}
      <ol>
        {shown.map((n, i) => (
          <li key={n}>
            {i > 0 && n - shown[i - 1] > 1 && <span aria-hidden="true">…</span>}
            <Link href={href(n)} aria-label={`Page ${n}`} aria-current={n === page ? "page" : undefined}>{n}</Link>
          </li>
        ))}
      </ol>
      {page < pages && <Link href={href(page + 1)} rel="next">{say("Suivant", "Next")}</Link>}
    </nav>
  );
}
