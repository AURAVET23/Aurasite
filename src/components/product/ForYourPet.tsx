"use client";
import { useEffect, useState } from "react";
import Link from "@/components/ui/Link";
import { ArrowRight } from "lucide-react";
import { backend, type Pet } from "@/lib/backend";
import { allCards, type SearchDoc } from "@/lib/search";
import { finderQuery, matchFoods, petAnswers } from "@/lib/finder";
import { ProductRow } from "./ProductRow";

/** Suggestions pour les animaux enregistrés dans le compte : aliments adaptés à l'espèce, à l'âge et à la stérilisation.
 *  Ne s'affiche que pour un client connecté ayant renseigné au moins un animal. */
export function ForYourPet({ className = "" }: { className?: string }) {
  const [rows, setRows] = useState<{ pet: Pet; items: SearchDoc[]; href: string }[]>([]);
  useEffect(() => {
    let alive = true;
    const load = async () => {
      try {
        const account = await backend.currentAccount();
        if (!account) { if (alive) setRows([]); return; }
        const [pets, cards] = await Promise.all([backend.pets(), allCards()]);
        const out = pets.slice(0, 2).map((pet) => { const a = petAnswers(pet); return { pet, items: matchFoods(cards, a).filter((c) => c.image).slice(0, 10), href: `/trouver-son-alimentation/${finderQuery({ ...a, ...(pet.species === "chien" ? { taille: "tous" } : {}), type: "tout" })}` }; }).filter((r) => r.items.length >= 3);
        if (alive) setRows(out);
      } catch { /* hors ligne : pas de suggestions */ }
    };
    load();
    const off = backend.onAuthChange(load);
    return () => { alive = false; off(); };
  }, []);
  if (!rows.length) return null;
  return (
    <div className={className}>
      {rows.map(({ pet, items, href }) => (
        <section key={pet.id} className="mt-12 first:mt-0" aria-label={`Suggestions pour ${pet.name}`}>
          <div className="mb-6 flex items-end justify-between gap-4">
            <div>
              <h2 className="text-2xl font-extrabold sm:text-[1.75rem]">Pour {pet.name}</h2>
              <p className="mt-1 text-sm text-navy-600">Des aliments choisis d'après sa fiche : {pet.species}, {petAnswers(pet).age}{pet.species === "chat" && pet.sterilised ? ", stérilisé" : ""}.</p>
            </div>
            <Link href={href} className="group hidden min-h-11 items-center gap-1 text-sm font-bold hover:text-coral-700 sm:inline-flex">Tout voir <ArrowRight size={16} aria-hidden className="transition-transform group-hover:translate-x-0.5" /></Link>
          </div>
          <ProductRow items={items} label={`Suggestions pour ${pet.name}`} />
        </section>
      ))}
    </div>
  );
}
