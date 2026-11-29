"use client";
import { useEffect, useState } from "react";
import { Star } from "lucide-react";
import { backend, type ReviewSummary } from "@/lib/backend";

export function Stars({ value, size = 16 }: { value: number; size?: number }) {
  return (
    <span className="inline-flex gap-0.5" role="img" aria-label={`${String(value).replace(".", ",")} sur 5`}>
      {[1, 2, 3, 4, 5].map((i) => <Star key={i} size={size} aria-hidden className={i <= Math.round(value) ? "fill-coral-500 text-coral-500" : "text-navy-200"} />)}
    </span>
  );
}

/** Avis authentiques uniquement : déposés par des clients ayant reçu le produit, publiés après validation. */
export function ProductReviews({ productRef }: { productRef: string }) {
  const [data, setData] = useState<ReviewSummary | null>(null);
  useEffect(() => { backend.reviews(productRef).then(setData).catch(() => setData({ count: 0, average: null, items: [] })); }, [productRef]);
  if (!data) return null;
  return (
    <section className="mt-14" aria-labelledby="t-avis">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
        <h2 id="t-avis" className="text-2xl font-extrabold">Avis clients</h2>
        {data.count > 0 && data.average != null && (
          <p className="flex items-center gap-2 text-sm font-semibold text-navy-700"><Stars value={data.average} /> {String(data.average).replace(".", ",")} sur 5 · {data.count} avis</p>
        )}
      </div>
      {data.count === 0 ? (
        <p className="mt-3 max-w-2xl text-navy-600">Aucun avis pour le moment. Seuls les clients qui ont reçu ce produit peuvent donner leur avis, depuis « Mes commandes ».</p>
      ) : (
        <ul className="mt-5 grid gap-4 md:grid-cols-2">
          {data.items.map((r, i) => (
            <li key={i} className="rounded-[var(--radius-card)] bg-white p-5 shadow-[var(--shadow-card)]">
              <div className="flex items-center justify-between gap-3">
                <Stars value={r.rating} />
                <time className="text-xs text-navy-500" dateTime={r.date}>{new Date(r.date).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" })}</time>
              </div>
              {r.title && <p className="mt-2 font-display font-bold">{r.title}</p>}
              {r.body && <p className="mt-1 text-[0.9375rem] leading-relaxed text-navy-700">{r.body}</p>}
              <p className="mt-3 text-xs font-semibold text-navy-500">{r.author} · achat vérifié</p>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
