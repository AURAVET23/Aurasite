"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import Link from "@/components/ui/Link";
import { ArrowLeft, Cat, Dog, RotateCcw, Stethoscope } from "lucide-react";
import { allCards, type SearchDoc } from "@/lib/search";
import { backend, type Pet } from "@/lib/backend";
import { site } from "@/lib/config";
import { track } from "@/lib/analytics";
import { scrollToTop } from "@/lib/smooth-scroll";
import { sells } from "@/lib/availability";
import { useLive } from "@/lib/live";
import { ProductCard } from "@/components/product/ProductCard";
import { VetAdvice } from "@/components/ui/VetAdvice";

import { FINDER_KEYS as KEYS, NEED_OPTIONS, breedsWithFood, finderQuery as toQuery, matchFoods, petAnswers, type FinderAnswers as Answers } from "@/lib/finder";

type Step = { key: keyof Answers; question: string; help?: string; options: [string, string][] };

/** Questions posées, dans l'ordre. Chaque réponse est une étape de l'historique : le bouton « retour » du navigateur revient à la question précédente. */
function stepsFor(a: Answers): Step[] {
  const steps: Step[] = [{ key: "animal", question: "Pour qui cherchez-vous ?", options: [["chat", "Un chat"], ["chien", "Un chien"]] }];
  if (!a.animal) return steps;
  steps.push({ key: "age", question: a.animal === "chat" ? "Quel âge a votre chat ?" : "Quel âge a votre chien ?", options: a.animal === "chat" ? [["chaton", "Chaton (moins d'un an)"], ["adulte", "Adulte"], ["senior", "Senior (7 ans et plus)"]] : [["chiot", "Chiot (moins d'un an)"], ["adulte", "Adulte"], ["senior", "Senior (7 ans et plus)"]] });
  if (a.animal === "chien") steps.push({ key: "taille", question: "Quelle est sa taille ?", help: "La taille adulte : elle détermine la forme des croquettes et les besoins en énergie.", options: [["mini", "Petit (moins de 10 kg)"], ["medium", "Moyen (10 à 25 kg)"], ["maxi", "Grand (plus de 25 kg)"], ["tous", "Je ne sais pas"]] });
  else steps.push({ key: "sterilise", question: "Est-il stérilisé ?", help: "Un chat stérilisé prend du poids plus facilement : des aliments lui sont réservés.", options: [["oui", "Oui"], ["non", "Non"]] });
  steps.push({ key: "type", question: "Quel type d'aliment ?", options: [["croquettes", "Croquettes"], ["patees", "Pâtées"], ["tout", "Les deux"]] });
  steps.push({ key: "besoin", question: "A-t-il un besoin particulier ?", help: "Pour un problème de santé, demandez d'abord l'avis de votre vétérinaire.", options: NEED_OPTIONS[a.animal] });
  return steps;
}
/** Réponses portées par l'adresse. Une valeur inconnue (lien abîmé) est ignorée : la question est posée. */
const read = (): Answers => { const q = new URLSearchParams(window.location.search), a: Answers = {}; for (const k of KEYS) { const v = q.get(k); if (v && stepsFor(a).some((s) => s.key === k && s.options.some(([o]) => o === v))) (a as Record<string, string>)[k] = v; } return a; };

export function Finder() {
  const [a, setA] = useState<Answers>({});
  const [cards, setCards] = useState<SearchDoc[] | null>(null);
  const [pets, setPets] = useState<Pet[]>([]);
  const live = useLive();
  // Après une réponse, le bouton touché disparaît : le focus passe au titre de la suite, sinon il retombe en haut de page.
  const title = useRef<HTMLHeadingElement>(null), moved = useRef(false);

  useEffect(() => {
    setA(read());
    const onPop = () => { moved.current = true; setA(read()); };
    window.addEventListener("popstate", onPop);
    allCards().then(setCards).catch(() => {});
    backend.currentAccount().then((acc) => (acc ? backend.pets() : [])).then(setPets).catch(() => {});
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  const steps = stepsFor(a);
  const current = steps.find((s) => !a[s.key]);
  const go = (next: Answers) => { moved.current = true; window.history.pushState(null, "", window.location.pathname + toQuery(next)); setA(next); scrollToTop(); };
  const answer = (key: keyof Answers, value: string) => { const next = { ...a, [key]: value } as Answers; if (key === "animal") { delete next.age; delete next.taille; delete next.sterilise; delete next.type; delete next.besoin; } go(next); };
  const fromPet = (pet: Pet) => { track("finder_pet", { species: pet.species }); go(petAnswers(pet)); };

  // Résultats : aliments du rayon (hors gamme vétérinaire), classés par nombre de critères explicitement remplis.
  const results = useMemo(() => {
    if (!cards || current || !a.animal) return null;
    return matchFoods(cards, a, (sku) => sells(live, sku));
  }, [cards, current, a, live]);
  const step = current?.key ?? (results ? "resultats" : null);
  useEffect(() => { if (moved.current && step) { moved.current = false; title.current?.focus({ preventScroll: true }); } }, [step, a]);
  const breeds = useMemo(() => (cards && a.animal ? breedsWithFood(cards, a.animal) : []), [cards, a.animal]), giant = breeds.includes("Chien géant");
  useEffect(() => { if (results) track("finder_results", { animal: a.animal, count: results.length }); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [results?.length]);

  const labelOf = (s: Step) => (s.key === "besoin" && a.besoin === "aucun" ? "Sans besoin particulier" : s.key === "sterilise" ? (a.sterilise === "oui" ? "Stérilisé" : "Non stérilisé") : s.key === "taille" && a.taille === "tous" ? "Toutes tailles" : s.options.find(([v]) => v === a[s.key])?.[1] ?? "");
  const aisle = a.animal ? `/${a.animal}/alimentation/${a.type && a.type !== "tout" ? `${a.type}/` : ""}` : "/";
  const filters = new URLSearchParams();
  if (a.age && a.age !== "adulte") filters.set("life", a.age);
  if (a.taille && a.taille !== "tous") filters.set("size", a.taille);
  if (a.sterilise === "oui") filters.set("flags", "sterilise");
  // Le lien vers le rayon garde les filtres s'il y reste des produits, sinon il mène au rayon entier.
  const inAisle = (cards ?? []).some((c) => `/${c.category}/`.startsWith(aisle) && (!filters.has("life") || c.lifeStage.includes(a.age!)) && (!filters.has("size") || c.dogSize.includes(a.taille!)) && (!filters.has("flags") || c.sterilised));
  const query = inAisle ? filters.toString() : "";

  return (
    <div className="container-page pb-14 pt-8">
      <div className="mx-auto max-w-3xl">
        <h1 className="text-3xl font-extrabold sm:text-4xl">Trouver la bonne alimentation</h1>
        <p className="mt-2 text-lg text-navy-700">Quelques questions sur votre compagnon, et nous vous montrons ce qui lui correspond dans le catalogue.</p>

        {steps.some((s) => a[s.key]) && (
          <ul className="mt-5 flex flex-wrap items-center gap-2" aria-label="Vos réponses">
            {steps.filter((s) => a[s.key]).map((s) => <li key={s.key}><span className="badge badge-soft !px-3 !py-1.5 !text-[0.8125rem]">{labelOf(s)}</span></li>)}
            <li><button type="button" className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-semibold text-navy-700 hover:bg-navy-50" onClick={() => go({})}><RotateCcw size={15} aria-hidden /> Recommencer</button></li>
          </ul>
        )}
      </div>

      {current ? (
        <section className="mx-auto mt-6 max-w-3xl rounded-[var(--radius-tile)] bg-white p-6 shadow-[var(--shadow-card)] sm:p-8" aria-labelledby="t-question">
          <p className="text-sm font-semibold text-navy-500">Question {steps.indexOf(current) + 1} sur {a.animal ? steps.length : 5}</p>
          <h2 id="t-question" ref={title} tabIndex={-1} className="mt-1 text-2xl font-extrabold">{current.question}</h2>
          {current.help && <p className="mt-1.5 text-navy-600">{current.help}</p>}
          <div className="mt-5 grid gap-3 sm:grid-cols-2">
            {current.options.map(([value, label]) => (
              <button key={value} type="button" onClick={() => answer(current.key, value)} className="flex min-h-16 items-center gap-3 rounded-2xl bg-sand px-5 py-4 text-left font-display text-lg font-bold text-navy-900 shadow-[inset_0_0_0_1.5px_var(--color-line)] transition hover:bg-peach hover:shadow-[inset_0_0_0_2px_var(--color-coral-500)]">
                {current.key === "animal" && (value === "chat" ? <Cat size={26} aria-hidden className="shrink-0 text-coral-700" /> : <Dog size={26} aria-hidden className="shrink-0 text-coral-700" />)}
                {label}
              </button>
            ))}
          </div>
          {current.key === "animal" && pets.length > 0 && (
            <div className="mt-6 border-t border-line pt-5">
              <p className="text-sm font-semibold text-navy-700">Ou partez du profil enregistré dans votre compte :</p>
              <div className="mt-3 flex flex-wrap gap-2">{pets.map((pet) => <button key={pet.id} type="button" className="chip" onClick={() => fromPet(pet)}>{pet.name}</button>)}</div>
            </div>
          )}
          {steps.indexOf(current) > 0 && <button type="button" className="mt-6 inline-flex items-center gap-1.5 text-sm font-semibold text-navy-700 underline underline-offset-2" onClick={() => window.history.back()}><ArrowLeft size={15} aria-hidden /> Question précédente</button>}
        </section>
      ) : results == null ? (
        <div className="mx-auto mt-6 h-64 max-w-3xl animate-pulse rounded-[var(--radius-tile)] bg-white" aria-busy="true" />
      ) : (
        <section className="mt-8" aria-labelledby="t-resultats">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <h2 id="t-resultats" ref={title} tabIndex={-1} className="text-2xl font-extrabold" aria-live="polite">{results.length === 0 ? "Aucun aliment ne correspond exactement" : `${results.length} aliment${results.length > 1 ? "s" : ""} pour votre ${a.animal}`}</h2>
            <Link href={query ? `${aisle}?${query}` : aisle} className="inline-flex min-h-11 items-center text-sm font-bold text-coral-700 underline underline-offset-2">{query ? "Voir tout le rayon avec ces filtres" : "Voir tout le rayon"}</Link>
          </div>
          {results.length === 0 ? (
            <p className="mt-4 max-w-2xl rounded-[var(--radius-card)] bg-white p-5 text-navy-700 shadow-[var(--shadow-card)]">Le catalogue ne contient pas encore d'aliment prévu précisément pour ce profil. Parcourez le rayon complet, ou écrivez-nous : nous vous aidons à choisir.</p>
          ) : (
            <>
              {results.length < 4 && <p className="mt-2 text-sm text-navy-600">Peu d'aliments sont prévus précisément pour ce profil. Le rayon complet en propose d'autres, à choisir avec l'aide de votre vétérinaire.</p>}
              <ul className="mt-5 grid grid-cols-2 gap-3 sm:gap-5 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">{results.map((c, i) => <li key={c.id}><ProductCard p={c} priority={i < 4} /></li>)}</ul>
            </>
          )}
          {breeds.length > 0 && (
            <div className="mt-8 rounded-[var(--radius-card)] bg-white p-5 shadow-[var(--shadow-card)] sm:p-6">
              <p className="font-display text-lg font-bold">Votre {a.animal} est de race{giant && ", ou géant"} ?</p>
              <p className="mt-1 text-sm text-navy-600">Certains aliments sont conçus pour une race précise{giant && ", ou pour les chiens de plus de 45 kg"}. Ils ne figurent pas dans la liste ci-dessus.</p>
              <ul className="mt-3 flex flex-wrap gap-2">{breeds.map((b) => <li key={b}><Link href={`/recherche/?q=${encodeURIComponent(b)}`} className="chip">{b}</Link></li>)}</ul>
            </div>
          )}
          <div className="mt-8 flex items-start gap-4 rounded-[var(--radius-card)] bg-navy-900 p-5 text-white sm:p-6">
            <Stethoscope size={26} aria-hidden className="mt-0.5 shrink-0 text-coral-400" />
            <div>
              <p className="font-display text-lg font-bold">Un problème de santé ou un régime particulier ?</p>
              <p className="mt-1 text-sm text-navy-100">Ces suggestions ne remplacent pas un avis vétérinaire. {site.vetMention}</p>
              <VetAdvice className="mt-2 text-sm text-navy-100" linkClassName="font-semibold text-white underline underline-offset-2" />
              <Link href="/nutrition-veterinaire/" className="mt-3 inline-block font-semibold text-coral-300 underline underline-offset-2">Voir la gamme vétérinaire</Link>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
