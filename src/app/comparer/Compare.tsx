"use client";
/* eslint-disable @next/next/no-img-element */
import { asset } from "@/lib/config";
import { useEffect, useState, type CSSProperties } from "react";
import Link from "@/components/ui/Link";
import { ProductName } from "@/components/product/ProductName";
import { Scale, X } from "lucide-react";
import { allCards, type SearchDoc } from "@/lib/search";
import { speciesLabel } from "@/lib/types";
import { cardNow } from "@/lib/availability";
import { useLive } from "@/lib/live";
import { usePrefs } from "@/store/prefs";
import { useHydrated } from "@/lib/hooks";
import { formatPrice, plural } from "@/lib/format";

const LIFE: Record<string, string> = { chaton: "Chaton", chiot: "Chiot", adulte: "Adulte", senior: "Senior" };
/** Colonne des critères : elle reste visible quand le tableau glisse sous le doigt. */
const CRITERION = "sticky left-0 z-[1] bg-white p-2.5 text-left text-xs sm:p-4 sm:text-sm";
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
    ["Prix", (p) => <span className="font-display text-base font-extrabold tabular-nums sm:text-lg">{p.variantCount > 1 ? "dès " : ""}{formatPrice(now.get(p.id)!.min)}</span>],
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
      {items.length > 2 && <p className="mt-2 text-sm text-navy-600 sm:hidden">Faites glisser le tableau pour voir tous les produits.</p>}
      <div className="mt-6 overflow-x-auto rounded-[var(--radius-card)] bg-white shadow-[var(--shadow-card)]">
        {/* Téléphone : colonnes resserrées, deux produits côte à côte ; au-delà, le tableau glisse et les critères restent à gauche. */}
        <table style={{ "--n": items.length } as CSSProperties} className="w-full min-w-[calc(5.5rem+var(--n)*7.5rem)] table-fixed border-separate border-spacing-0 text-sm sm:min-w-[40rem]">
          <thead>
            <tr>
              <th className={`${CRITERION} w-[5.5rem] align-bottom font-display text-navy-500 sm:w-40`} scope="col">Critère</th>
              {items.map((p) => (
                <th key={p.id} scope="col" className="p-2.5 text-left align-top font-normal sm:p-4">
                  <div className="relative">
                    <button type="button" onClick={() => toggle(p.id)} aria-label={`Retirer ${p.name} de la comparaison`} className="tap absolute right-0 top-0 grid h-8 w-8 place-items-center rounded-full text-navy-500 hover:bg-navy-50"><X size={16} aria-hidden /></button>
                    <img src={img(p.image)} alt="" width={120} height={120} className="h-20 w-20 object-contain sm:h-28 sm:w-28" />
                    <Link href={`/p/${p.slug}/`} className="mt-2 block font-medium leading-snug text-navy-900 hover:underline"><ProductName name={p.name} /></Link>
                  </div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map(([label, cell]) => (
              <tr key={label}>
                <th scope="row" className={`${CRITERION} border-t border-line font-semibold text-navy-700`}>{label}</th>
                {items.map((p) => <td key={p.id} className="border-t border-line p-2.5 text-navy-900 sm:p-4">{cell(p)}</td>)}
              </tr>
            ))}
            <tr>
              <th scope="row" className={`${CRITERION} border-t border-line`}><span className="sr-only">Action</span></th>
              {items.map((p) => <td key={p.id} className="border-t border-line p-2.5 sm:p-4"><Link href={`/p/${p.slug}/`} className="btn btn-primary btn-sm whitespace-nowrap max-sm:px-2.5">Voir la fiche</Link></td>)}
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  );
}
