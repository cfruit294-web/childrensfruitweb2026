import { getSay } from "@/lib/lang-server";
import Link from "@/components/link";
import { Icon } from "@/components/video/icon";
import { PAGES, type PageId } from "@/lib/links";

/** Bas de page : trois ou quatre pages du site qui prolongent la lecture. */
export async function Explore({ pages, title }: { pages: PageId[]; title?: string }) {
  const say = await getSay();
  return (
    <nav className="explore" aria-labelledby="explore-t">
      <div className="container">
        <h2 id="explore-t">{title ?? say("À découvrir aussi", "You may also like")}</h2>
        <ul>
          {pages.map((id) => {
            const p = PAGES[id];
            return <li key={id}><Icon name={p.icon} /><div><Link href={p.href}>{say(p.title, p.titleEn)}</Link><p>{say(p.text, p.textEn)}</p></div></li>;
          })}
        </ul>
      </div>
    </nav>
  );
}
