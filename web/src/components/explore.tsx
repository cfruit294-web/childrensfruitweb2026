import Link from "next/link";
import { Icon } from "@/components/video/icon";
import { PAGES, type PageId } from "@/lib/links";

/** Bas de page : trois ou quatre pages du site qui prolongent la lecture. */
export function Explore({ pages, title = "À découvrir aussi" }: { pages: PageId[]; title?: string }) {
  return (
    <nav className="explore" aria-labelledby="explore-t">
      <div className="container">
        <h2 id="explore-t">{title}</h2>
        <ul>
          {pages.map((id) => {
            const p = PAGES[id];
            return <li key={id}><Icon name={p.icon} /><div><Link href={p.href}>{p.title}</Link><p>{p.text}</p></div></li>;
          })}
        </ul>
      </div>
    </nav>
  );
}
