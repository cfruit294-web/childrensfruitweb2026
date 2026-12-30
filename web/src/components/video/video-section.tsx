import Link from "next/link";
import type { ReactNode } from "react";
import { Rail } from "@/components/video/rail";

type Props = { title: string; intro?: string; href?: string; children: ReactNode; layout?: "rail" | "grid" | "wide" };

export function VideoSection({ title, intro, href, children, layout = "rail" }: Props) {
  return (
    <section className="vsection" aria-label={title}>
      <div className="vsection-head">
        <div><h2>{title}</h2>{intro && <p>{intro}</p>}</div>
        {href && <Link href={href} className="see-all">Voir tout<span className="sr"> : {title}</span></Link>}
      </div>
      {layout === "rail" ? <Rail label={title}>{children}</Rail> : <div className={layout === "wide" ? "vgrid vgrid-wide" : "vgrid"}>{children}</div>}
    </section>
  );
}
