import Link from "next/link";

export function BlogPagination({ page, pages, href }: { page: number; pages: number; href: (page: number) => string }) {
  if (pages < 2) return null;
  // Première, dernière et voisines : 1 … 4 5 6 … 12
  const shown = Array.from({ length: pages }, (_, i) => i + 1).filter((n) => n === 1 || n === pages || Math.abs(n - page) < 2);
  return (
    <nav className="pages" aria-label="Pages du blog">
      {page > 1 && <Link href={href(page - 1)} rel="prev">Précédent</Link>}
      <ol>
        {shown.map((n, i) => (
          <li key={n}>
            {i > 0 && n - shown[i - 1] > 1 && <span aria-hidden="true">…</span>}
            <Link href={href(n)} aria-label={`Page ${n}`} aria-current={n === page ? "page" : undefined}>{n}</Link>
          </li>
        ))}
      </ol>
      {page < pages && <Link href={href(page + 1)} rel="next">Suivant</Link>}
    </nav>
  );
}
