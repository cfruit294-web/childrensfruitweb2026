"use client";

import { useSay } from "@/components/lang";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Icon } from "@/components/video/icon";

/** Rangée défilante : doigt, molette, clavier ou flèches. */
export function Rail({ label, children }: { label: string; children: ReactNode }) {
  const say = useSay();
  const track = useRef<HTMLDivElement>(null);
  const [edge, setEdge] = useState({ start: true, end: true });

  useEffect(() => {
    const el = track.current!;
    const update = () => {
      const start = el.scrollLeft < 8, end = el.scrollLeft + el.clientWidth > el.scrollWidth - 8;
      setEdge((e) => (e.start === start && e.end === end ? e : { start, end }));
    };
    const observer = new ResizeObserver(update);
    observer.observe(el);
    el.addEventListener("scroll", update, { passive: true });
    return () => { observer.disconnect(); el.removeEventListener("scroll", update); };
  }, []);

  const move = (way: 1 | -1) => track.current?.scrollBy({ left: way * track.current.clientWidth * 0.85, behavior: "smooth" });
  return (
    <div className="rail">
      <div className="rail-track" ref={track}>{children}</div>
      {!(edge.start && edge.end) && (
        <>
          <button type="button" className="rail-btn rail-prev" disabled={edge.start} onClick={() => move(-1)} aria-label={say(`${label} : précédentes`, `${label}: previous`)}><Icon name="left" /></button>
          <button type="button" className="rail-btn rail-next" disabled={edge.end} onClick={() => move(1)} aria-label={say(`${label} : suivantes`, `${label}: next`)}><Icon name="right" /></button>
        </>
      )}
    </div>
  );
}
