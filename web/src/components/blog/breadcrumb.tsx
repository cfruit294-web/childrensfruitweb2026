import { speak, to } from "@/lib/lang";
import { getLang } from "@/lib/lang-server";
import Link from "@/components/link";
import { SITE_URL } from "@/lib/site";

export type Crumb = { name: string; href: string };

export function JsonLd({ data }: { data: object }) {
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, "\\u003c") }} />;
}

export async function Breadcrumb({ items }: { items: Crumb[] }) {
  const lang = await getLang(), say = speak(lang);
  return (
    <nav className="crumbs" aria-label={say("Fil d'Ariane", "Breadcrumb")}>
      <ol>
        {items.map((c, i) => (
          <li key={c.href}>{i < items.length - 1 ? <Link href={c.href}>{c.name}</Link> : <span aria-current="page">{c.name}</span>}</li>
        ))}
      </ol>
      <JsonLd data={{ "@context": "https://schema.org", "@type": "BreadcrumbList", itemListElement: items.map((c, i) => ({ "@type": "ListItem", position: i + 1, name: c.name, item: SITE_URL + to(lang, c.href) })) }} />
    </nav>
  );
}
