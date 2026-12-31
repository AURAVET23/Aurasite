"use client";
import { useEffect, useState } from "react";

/** Sommaire d'un guide : la partie en cours de lecture est repérée au fil du défilement. */
export function GuideToc({ items }: { items: { id: string; label: string }[] }) {
  const [current, setCurrent] = useState<string | null>(null);
  useEffect(() => {
    if (typeof IntersectionObserver === "undefined") return;
    // La partie « lue » est celle qui traverse le tiers supérieur de l'écran.
    const io = new IntersectionObserver((entries) => { for (const e of entries) if (e.isIntersecting) setCurrent(e.target.id); }, { rootMargin: "-30% 0px -60% 0px" });
    for (const { id } of items) { const el = document.getElementById(id); if (el) io.observe(el); }
    return () => io.disconnect();
  }, [items]);
  return (
    <ul className="mt-3 grid gap-0.5 border-l-2 border-line">
      {items.map(({ id, label }) => (
        <li key={id}><a href={`#${id}`} aria-current={current === id ? "true" : undefined} className={`-ml-0.5 block border-l-2 py-1.5 pl-4 text-sm font-semibold leading-snug transition-colors hover:border-coral-500 hover:text-coral-700 ${current === id ? "border-coral-500 text-coral-700" : "border-transparent text-navy-700"}`}>{label}</a></li>
      ))}
    </ul>
  );
}
