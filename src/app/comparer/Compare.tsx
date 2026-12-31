"use client";
/* eslint-disable @next/next/no-img-element */
import { asset } from "@/lib/config";
import { useEffect, useState } from "react";
import Link from "@/components/ui/Link";
import { Scale, X } from "lucide-react";
import { allCards, type SearchDoc } from "@/lib/search";
import { speciesLabel } from "@/lib/types";
import { cardNow } from "@/lib/availability";
import { useLive } from "@/lib/live";
import { usePrefs } from "@/store/prefs";
import { useHydrated } from "@/lib/hooks";
import { formatPrice, plural } from "@/lib/format";

const LIFE: Record<string, string> = { chaton: "Chaton", chiot: "Chiot", adulte: "Adulte", senior: "Senior" };
const img = (file: string | null) => (file ? asset(`/media/p/s/${file.replace(/\.[^.]+$/, "")}.webp`) : asset("/brand/photo-a-venir.webp"));

export function Compare() {
  const hydrated = useHydrated();
  const compare = usePrefs((s) => s.compare);
  const toggle = usePrefs((s) => s.toggleCompare);
  const live = useLive();
  const [all, setAll] = useState<SearchDoc[] | null>(null);
  useEffect(() => { allCards().then(setAll).catch(() => {}); }, []);
  const items = hydrated && all ? (compare.map((id) => all.find((c) => c.id === id)).filter(Boolean) as SearchDoc[]) : null;

  if (items == null) return <div className="container-page py-10"><div className="h-80 animate-pulse rounded-[var(--radius-tile)] bg-white" aria-busy="true" /></div>;
  if (items.length < 2)
    return (
      <div className="container-page py-12">
        <div className="mx-auto flex max-w-lg flex-col items-center gap-4 rounded-[var(--radius-tile)] bg-white p-10 text-center shadow-[var(--shadow-card)]">
          <span className="grid h-16 w-16 place-items-center rounded-full bg-peach text-coral-700"><Scale size={28} aria-hidden /></span>
          <h1 className="text-2xl font-extrabold">Choisissez au moins deux produits</h1>
          <p className="text-navy-600">Dans un rayon, touchez l'icône de balance sur les produits à comparer (quatre au maximum).</p>
          <div className="flex flex-wrap justify-center gap-3"><Link href="/chat/alimentation/croquettes/" className="btn btn-primary">Croquettes chat</Link><Link href="/chien/alimentation/croquettes/" className="btn btn-outline">Croquettes chien</Link></div>
        </div>
      </div>
    );

  const now = new Map(items.map((p) => [p.id, cardNow(p, live)]));
  const unit = (p: SearchDoc) => now.get(p.id)!.unit;
  /** Le moins cher parmi les produits qui se comparent : au kilo entre eux, au litre entre eux. */
  const best = (p: SearchDoc) => { const same = items.filter((x) => x.unitLabel === p.unitLabel && unit(x) != null).map((x) => unit(x)!); return same.length > 1 && unit(p) === Math.min(...same); };
  const rows: [string, (p: SearchDoc) => React.ReactNode][] = [
    ["Marque", (p) => p.brand ?? "—"],
    ["Prix", (p) => <span className="font-display text-lg font-extrabold tabular-nums">{p.variantCount > 1 ? "dès " : ""}{formatPrice(now.get(p.id)!.min)}</span>],
    ["Prix au kilo ou au litre", (p) => unit(p) == null ? "—" : <span className={best(p) ? "font-bold text-leaf-600" : ""}>{formatPrice(unit(p)!)}/{p.unitLabel}{best(p) ? " · le moins cher" : ""}</span>],
    ["Rayon", (p) => p.categoryName],
    ["Pour", (p) => speciesLabel(p.species)],
    ["Âge", (p) => (p.lifeStage.length ? p.lifeStage.map((l) => LIFE[l] ?? l).join(", ") : "—")],
    ["Choix disponibles", (p) => now.get(p.id)!.off ?? (p.variantCount > 1 ? plural(now.get(p.id)!.choices, "format ou modèle", "formats ou modèles") : "Format unique")],
    ["Gamme vétérinaire", (p) => (p.isVet ? "Oui, sur recommandation vétérinaire" : "Non")],
  ];

  return (
    <div className="container-page pb-10 pt-8">
      <h1 className="text-3xl font-extrabold">Comparer {items.length} produits</h1>
      <div className="mt-6 overflow-x-auto rounded-[var(--radius-card)] bg-white shadow-[var(--shadow-card)]">
        <table className="w-full min-w-[40rem] border-collapse text-sm">
          <thead>
            <tr>
              <th className="w-40 p-4 text-left align-bottom font-display text-navy-500" scope="col">Critère</th>
              {items.map((p) => (
                <th key={p.id} scope="col" className="p-4 text-left align-top font-normal">
                  <div className="relative">
                    <button type="button" onClick={() => toggle(p.id)} aria-label={`Retirer ${p.name} de la comparaison`} className="tap absolute right-0 top-0 grid h-8 w-8 place-items-center rounded-full text-navy-500 hover:bg-navy-50"><X size={16} aria-hidden /></button>
                    <img src={img(p.image)} alt="" width={120} height={120} className="h-28 w-28 object-contain" />
                    <Link href={`/p/${p.slug}/`} className="mt-2 block font-medium leading-snug text-navy-900 hover:underline">{p.name}</Link>
                  </div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map(([label, cell]) => (
              <tr key={label} className="border-t border-line">
                <th scope="row" className="p-4 text-left font-semibold text-navy-700">{label}</th>
                {items.map((p) => <td key={p.id} className="p-4 text-navy-900">{cell(p)}</td>)}
              </tr>
            ))}
            <tr className="border-t border-line">
              <th scope="row" className="p-4"><span className="sr-only">Action</span></th>
              {items.map((p) => <td key={p.id} className="p-4"><Link href={`/p/${p.slug}/`} className="btn btn-primary btn-sm">Voir la fiche</Link></td>)}
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  );
}
