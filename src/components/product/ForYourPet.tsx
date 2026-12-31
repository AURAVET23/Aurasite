"use client";
import { useEffect, useState } from "react";
import Link from "@/components/ui/Link";
import { ArrowRight } from "lucide-react";
import { backend, type Pet } from "@/lib/backend";
import { allCards, type SearchDoc } from "@/lib/search";
import { finderQuery, matchFoods, petAnswers } from "@/lib/finder";
import { sells } from "@/lib/availability";
import { useLive } from "@/lib/live";
import { ProductRow } from "./ProductRow";

const SIZE: Record<string, string> = { mini: "petite taille", medium: "taille moyenne", maxi: "grande taille" };

/** Suggestions pour les animaux enregistrés dans le compte : aliments adaptés à l'espèce, à l'âge, à la taille et à la stérilisation.
 *  Ne s'affiche que pour un client connecté ayant renseigné au moins un animal. */
export function ForYourPet({ className = "" }: { className?: string }) {
  const [data, setData] = useState<{ pets: Pet[]; cards: SearchDoc[] } | null>(null);
  const live = useLive();
  useEffect(() => {
    let alive = true;
    const load = async () => {
      try {
        const account = await backend.currentAccount();
        const next = account && { pets: await backend.pets(), cards: await allCards() };
        if (alive) setData(next);
      } catch { /* hors ligne : pas de suggestions */ }
    };
    load();
    const off = backend.onAuthChange(load);
    return () => { alive = false; off(); };
  }, []);
  const rows = (data?.pets ?? []).slice(0, 2).map((pet) => {
    const a = petAnswers(pet);
    return {
      pet, a, items: matchFoods(data!.cards, a, (sku) => sells(live, sku)).filter((c) => c.image).slice(0, 10),
      // Ce que la fiche ne dit pas reste à demander par l'assistant ; pour la taille, « Je ne sais pas » est une réponse.
      href: `/trouver-son-alimentation/${finderQuery({ ...a, ...(pet.species === "chien" ? { taille: a.taille ?? "tous" } : {}), type: "tout" })}`,
    };
  }).filter((r) => r.items.length);
  if (!rows.length) return null;
  return (
    <div className={className}>
      {rows.map(({ pet, a, items, href }) => (
        <section key={pet.id} className="mt-12 first:mt-0" aria-label={`Suggestions pour ${pet.name}`}>
          <div className="mb-6 flex items-end justify-between gap-4">
            <div>
              <h2 className="text-2xl font-extrabold sm:text-[1.75rem]">Pour {pet.name}</h2>
              <p className="mt-1 text-sm text-navy-600">Des aliments {a.age ? "" : "pour adulte, "}choisis d'après sa fiche : {[pet.species, a.age, a.taille && SIZE[a.taille], a.sterilise === "oui" && "stérilisé"].filter(Boolean).join(", ")}.{a.age ? "" : " Ajoutez sa date de naissance pour les affiner."}</p>
            </div>
            <Link href={href} className="group hidden min-h-11 items-center gap-1 text-sm font-bold hover:text-coral-700 sm:inline-flex">Tout voir <ArrowRight size={16} aria-hidden className="transition-transform group-hover:translate-x-0.5" /></Link>
          </div>
          <ProductRow items={items} label={`Suggestions pour ${pet.name}`} />
        </section>
      ))}
    </div>
  );
}
