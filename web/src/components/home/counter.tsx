"use client";

import { useEffect, useRef } from "react";
import { useLang } from "@/components/lang";
import { formatNumber } from "@/lib/site";

/** Le vrai chiffre est déjà dans la page : seule son apparition est animée. */
export function Counter({ value }: { value: number }) {
  const ref = useRef<HTMLSpanElement>(null), lang = useLang();
  useEffect(() => {
    const el = ref.current;
    if (!el || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let frame = 0;
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      observer.disconnect();
      const start = performance.now();
      const step = (now: number) => {
        const t = Math.min(1, Math.max(0, now - start) / 1200);
        el.textContent = formatNumber(Math.round(value * (1 - (1 - t) ** 3)), lang);
        if (t < 1) frame = requestAnimationFrame(step);
      };
      frame = requestAnimationFrame(step);
    }, { threshold: 0.6 });
    observer.observe(el);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
      el.textContent = formatNumber(value, lang);
    };
  }, [value, lang]);
  return <span ref={ref} aria-hidden="true">{formatNumber(value, lang)}</span>;
}
