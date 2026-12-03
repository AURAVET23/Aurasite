/* eslint-disable @next/next/no-img-element */
// Les pièces d'un guide. Tout ce qui est montré existe : photos prises à la clinique, photos des fiches produit,
// schémas tracés à partir des données du catalogue. Composants serveur : aucun script côté navigateur.
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { asset } from "@/lib/config";
import { getProductById } from "@/lib/catalog";
import { hasImage, imageUrl } from "@/lib/media";
import type { GuideHero, GuidePhoto, GuidePlanche, GuideSection } from "@/lib/guides";
import type { Product } from "@/lib/types";

/** Espaces insécables devant la ponctuation double et dans les guillemets : jamais de « ? » seul en début de ligne. */
export const fr = (t: string) => t.replace(/ ([?!:;»])/g, "\u00a0$1").replace(/« /g, "«\u00a0");

/** « FELICAT Super White – Litière agglomérante pour chat » → « FELICAT Super White ».
 *  Si ce début ne dit que la marque, la suite est gardée : « FELICAT, litière absorbante pour chat ». */
function shortName(p: Product, long = false) {
  const [head, next] = p.name.split(" – ");
  if (next && (long || head.toLowerCase() === (p.brand ?? "").toLowerCase())) return `${head}, ${next[0].toLowerCase()}${next.slice(1)}`;
  return head;
}

function resolve(planche: GuidePlanche) {
  const items = planche.picks.flatMap((k) => {
    const p = getProductById(k.id);
    return p && hasImage(p.image) ? [{ note: k.note, p }] : [];
  });
  // Deux produits de même nom court sur une planche (collier et harnais d'une même gamme) : on garde la suite du nom.
  const short = items.map((x) => shortName(x.p));
  return items.map((x, i) => ({ ...x, name: short.indexOf(short[i]) !== short.lastIndexOf(short[i]) ? shortName(x.p, true) : short[i] }));
}

/** Planche de produits du catalogue : chaque photo mène à sa fiche. */
export function Planche({ planche }: { planche: GuidePlanche }) {
  const items = resolve(planche);
  if (!items.length) return null;
  return (
    <figure className="mt-6">
      <ul className={`grid grid-cols-2 gap-3 ${items.length >= 4 ? "sm:grid-cols-4" : "sm:grid-cols-3"}`}>
        {items.map(({ note, p, name }) => (
          <li key={p.id} className="min-w-0">
            <Link href={`/p/${p.slug}/`} className="group flex h-full flex-col rounded-[var(--radius-card)] bg-white p-2.5 shadow-[var(--shadow-card)] transition hover:shadow-[var(--shadow-pop)]">
              <span className="block overflow-hidden rounded-2xl bg-[var(--color-frame)] p-3">
                <img src={imageUrl(p.image, "s")} alt="" width={420} height={420} loading="lazy" className="aspect-square w-full object-contain mix-blend-multiply transition-transform duration-500 group-hover:scale-105" />
              </span>
              <span className="mt-3 block px-1.5 font-display text-[0.9375rem] font-bold leading-snug text-navy-900 group-hover:text-coral-700">{name}</span>
              <span className="mt-1 block px-1.5 pb-1.5 text-sm leading-snug text-navy-600">{note}</span>
            </Link>
          </li>
        ))}
      </ul>
      <figcaption className="mt-3 text-sm text-navy-500">{fr(planche.caption)} Photos des fiches produit.</figcaption>
    </figure>
  );
}

/** Photo prise à la clinique, avec sa légende. */
export function ClinicFigure({ photo, className = "" }: { photo: GuidePhoto; className?: string }) {
  return (
    <figure className={className}>
      <img
        src={asset(`/media/clinique/${photo.name}.webp`)}
        srcSet={`${asset(`/media/clinique/${photo.name}-s.webp`)} 480w, ${asset(`/media/clinique/${photo.name}.webp`)} 900w`}
        sizes="(min-width: 1024px) 16rem, 60vw" width={900} height={1200} alt="" loading="lazy" decoding="async"
        className="aspect-[3/4] w-full rounded-[var(--radius-tile)] object-cover shadow-[var(--shadow-card)]"
      />
      <figcaption className="mt-2.5 text-sm leading-snug text-navy-500">{fr(photo.caption)}</figcaption>
    </figure>
  );
}

/* ───────────────────────── En-tête illustré ───────────────────────── */

function HeroPhoto({ photo, marks }: { photo: GuidePhoto; marks?: "collier" }) {
  return (
    <figure className="mx-auto w-full max-w-md lg:max-w-[30rem] lg:justify-self-end">
      <div className="relative overflow-hidden rounded-[var(--radius-tile)] shadow-[var(--shadow-pop)]">
        <img
          src={asset(`/media/clinique/${photo.name}.webp`)}
          srcSet={`${asset(`/media/clinique/${photo.name}-s.webp`)} 480w, ${asset(`/media/clinique/${photo.name}.webp`)} 900w`}
          sizes="(min-width: 1024px) 32rem, 92vw" width={900} height={1200} alt="" fetchPriority="high" decoding="async"
          className="block aspect-[3/4] w-full object-cover"
        />
        {marks === "collier" && (
          <>
            {/* Repère tracé sur la photo : l'endroit où repose le collier, donc où l'on mesure le tour de cou. */}
            <svg viewBox="0 0 900 1200" className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden>
              <ellipse cx="588" cy="782" rx="168" ry="78" fill="none" stroke="#fff" strokeWidth="7" strokeDasharray="20 16" strokeLinecap="round" transform="rotate(4 588 782)" />
              <path d="M262 664 C 300 742, 352 772, 408 780" fill="none" stroke="#fff" strokeWidth="7" strokeLinecap="round" />
              <path d="M408 780 l-34 -24 M408 780 l-36 18" fill="none" stroke="#fff" strokeWidth="7" strokeLinecap="round" />
            </svg>
            <p aria-hidden className="hand absolute left-[5%] top-[44%] -rotate-3 rounded-2xl bg-white px-4 py-2.5 text-[1.375rem] text-navy-900 shadow-[var(--shadow-card)] sm:text-[1.625rem]">Tour de cou : ici</p>
          </>
        )}
      </div>
      <figcaption className="mt-3 text-sm leading-snug text-navy-500">{fr(photo.caption)}</figcaption>
    </figure>
  );
}

function HeroPlanche({ planche }: { planche: GuidePlanche }) {
  const items = resolve(planche);
  return (
    <figure>
      <ul className="grid grid-cols-3 items-start gap-1.5 rounded-[var(--radius-tile)] bg-sand px-2 pb-5 pt-5 min-[360px]:gap-2.5 min-[360px]:px-3 sm:gap-5 sm:px-7 sm:pb-7 sm:pt-7">
        {items.map(({ note, p, name }, i) => (
          <li key={p.id} className={`min-w-0 ${i === 1 ? "" : "mt-7 sm:mt-12"}`}>
            <Link href={`/p/${p.slug}/`} className="group block text-center">
              {/* Les photos produit ont de larges marges blanches : agrandies dans l'arche, elles montrent le sac de près. */}
              <span className="arch block aspect-[3/4] bg-white shadow-[var(--shadow-card)]">
                <img src={imageUrl(p.image, "l")} alt="" width={600} height={600} fetchPriority={i === 1 ? "high" : undefined} className="h-full w-full scale-[1.28] object-contain transition-transform duration-500 group-hover:scale-[1.36]" />
              </span>
              <span className="mt-3 block hyphens-auto font-display text-[0.8125rem] font-extrabold leading-tight text-navy-900 group-hover:text-coral-700 min-[400px]:text-[0.9375rem] sm:mt-4 sm:text-xl">{note}</span>
              <span className="mt-1 block text-xs leading-snug text-navy-600 sm:text-sm">{name}</span>
            </Link>
          </li>
        ))}
      </ul>
      <figcaption className="mt-3 text-sm leading-snug text-navy-500">{fr(planche.caption)} Photos des fiches produit.</figcaption>
    </figure>
  );
}

/** Part du nouvel aliment, jour par jour : 25 %, 50 %, 75 %, puis tout. */
const WEEK = [25, 25, 50, 50, 75, 75, 100];

function HeroTransition({ from, to, caption }: { from: string; to: string; caption: string }) {
  const a = getProductById(from), b = getProductById(to);
  return (
    <figure>
      <div className="rounded-[var(--radius-tile)] bg-white p-5 shadow-[var(--shadow-pop)] sm:p-7">
        <ol className="grid grid-cols-7 gap-1.5 sm:gap-3" aria-label="Calendrier de transition sur sept jours">
          {WEEK.map((part, i) => (
            <li key={i} className="flex min-w-0 flex-col items-center">
              <span className="whitespace-nowrap font-display text-[0.6875rem] font-extrabold tabular-nums text-coral-700 min-[400px]:text-sm sm:text-base" aria-hidden>{part}&nbsp;%</span>
              <span className="mt-2 flex h-44 w-full max-w-11 flex-col overflow-hidden rounded-full bg-navy-800 sm:h-56" aria-hidden>
                <span className="mt-auto block w-full rounded-full bg-coral-500" style={{ height: `${part}%` }} />
              </span>
              <span className="mt-2 text-xs font-semibold text-navy-600 sm:text-sm" aria-hidden>J{i + 1}</span>
              <span className="sr-only">Jour {i + 1} : {part === 100 ? "uniquement le nouvel aliment" : `${part} % de nouvel aliment, ${100 - part} % de l'ancien`}.</span>
            </li>
          ))}
        </ol>
        <dl className="mt-6 grid gap-3 border-t border-line pt-5 sm:grid-cols-2">
          {([["Ancien aliment", "bg-navy-800", a], ["Nouvel aliment", "bg-coral-500", b]] as const).map(([label, dot, p]) => (
            <div key={label} className="flex min-w-0 items-center gap-3">
              {p && hasImage(p.image) && (
                <Link href={`/p/${p.slug}/`} className="shrink-0 rounded-xl bg-[var(--color-frame)] p-1.5" aria-label={shortName(p)}>
                  <img src={imageUrl(p.image, "s")} alt="" width={64} height={64} className="h-14 w-14 object-contain mix-blend-multiply" />
                </Link>
              )}
              <div className="min-w-0">
                <dt className="flex items-center gap-2 text-sm font-bold text-navy-900"><span className={`h-3 w-3 shrink-0 rounded-full ${dot}`} aria-hidden />{label}</dt>
                {p && <dd className="mt-0.5 text-sm leading-snug text-navy-600">{shortName(p)}</dd>}
              </div>
            </div>
          ))}
        </dl>
      </div>
      <figcaption className="mt-3 text-sm leading-snug text-navy-500">{fr(caption)}</figcaption>
    </figure>
  );
}

export function GuideHeroFigure({ hero }: { hero: GuideHero }) {
  if (hero.kind === "photo") return <HeroPhoto photo={hero.photo} marks={hero.marks} />;
  if (hero.kind === "planche") return <HeroPlanche planche={hero.planche} />;
  return <HeroTransition from={hero.from} to={hero.to} caption={hero.caption} />;
}

/* ───────────────────────── Échelle des tailles ───────────────────────── */

interface Size { name: string; min: number; max: number; kg: string | null }

/** Tailles du harnais Julius-K9 IDC, lues dans les variantes du catalogue (« Mini noir 49-67cm, 7-15 kg »). */
function harnessSizes(): Size[] {
  const p = getProductById("AURA-0250");
  const byName = new Map<string, Size>();
  for (const v of p?.variants ?? []) {
    const cm = v.label.match(/(\d{2,3})-(\d{2,3})\s*cm/i);
    const tag = v.label.match(/Minimini|Mini|(?:Size|T)\s*(\d)/i);
    if (!cm || !tag) continue;
    const [min, max] = [Number(cm[1]), Number(cm[2])];
    if (max <= min || max > 200) continue; // une plage mal saisie n'est pas affichée
    const name = tag[1] != null ? `Taille ${tag[1]}` : tag[0][0].toUpperCase() + tag[0].slice(1).toLowerCase();
    const kg = v.label.match(/(\d+)-(\d+)\s*kg/i);
    const prev = byName.get(name);
    byName.set(name, { name, min, max, kg: prev?.kg ?? (kg ? `${kg[1]} à ${kg[2]} kg` : null) });
  }
  return [...byName.values()].sort((x, y) => x.min - y.min);
}

const EXAMPLE_CM = 60;
const label = (s: Size) => s.name.replace(/^Taille /, "");

export function SizeLadder() {
  const sizes = harnessSizes();
  if (sizes.length < 2) return null;
  const lo = Math.floor(Math.min(...sizes.map((s) => s.min)) / 10) * 10, hi = Math.ceil(Math.max(...sizes.map((s) => s.max)) / 10) * 10;
  const pct = (cm: number) => ((cm - lo) / (hi - lo)) * 100;
  const fits = sizes.filter((s) => s.min <= EXAMPLE_CM && EXAMPLE_CM <= s.max);
  const best = [...fits].sort((x, y) => Math.abs((x.min + x.max) / 2 - EXAMPLE_CM) - Math.abs((y.min + y.max) / 2 - EXAMPLE_CM))[0];
  const roomy = fits.length > 1 ? fits[fits.length - 1] : null;
  const ticks = Array.from({ length: (hi - lo) / 20 + 1 }, (_, i) => lo + i * 20);
  return (
    <figure className="mt-6 rounded-[var(--radius-tile)] bg-white p-5 shadow-[var(--shadow-card)] sm:p-7">
      <div className="relative">
        {fits.length > 0 && (
          <div className="pointer-events-none absolute inset-y-0 left-[5.5rem] right-0 sm:left-32" aria-hidden>
            <span className="absolute inset-y-0 w-0.5 -translate-x-1/2 bg-coral-500" style={{ left: `${pct(EXAMPLE_CM)}%` }} />
          </div>
        )}
        <ul className="relative grid gap-2.5">
          {sizes.map((s) => {
            const on = fits.includes(s);
            return (
              <li key={s.name} className="grid min-h-10 grid-cols-[5.5rem_minmax(0,1fr)] items-center sm:grid-cols-[8rem_minmax(0,1fr)]">
                <span className="pr-2 leading-tight">
                  <span className="block font-display text-sm font-bold text-navy-900 sm:text-base">{s.name}</span>
                  <span className="block text-xs tabular-nums text-navy-600 sm:hidden" aria-hidden>{s.min}–{s.max} cm</span>
                  {s.kg && <span className="hidden text-xs text-navy-500 sm:block">{s.kg}</span>}
                </span>
                <span className="relative block h-9">
                  <span className={`absolute inset-y-0 flex items-center justify-center whitespace-nowrap rounded-full text-xs font-bold tabular-nums sm:text-sm ${on ? "bg-navy-800 text-white" : "bg-mist text-navy-800"}`} style={{ left: `${pct(s.min)}%`, width: `${pct(s.max) - pct(s.min)}%` }} aria-hidden>
                    <span className="hidden sm:inline">{s.min}–{s.max}</span>
                  </span>
                  <span className="sr-only"> Tour de poitrail de {s.min} à {s.max} cm.</span>
                </span>
              </li>
            );
          })}
        </ul>
      </div>
      <div className="relative ml-[5.5rem] mt-3 h-5 border-t border-line sm:ml-32" aria-hidden>
        {ticks.map((t) => (
          <span key={t} className="absolute top-1 -translate-x-1/2 text-xs tabular-nums text-navy-500" style={{ left: `${pct(t)}%` }}>{t}</span>
        ))}
      </div>
      <p className="ml-[5.5rem] mt-1 text-xs text-navy-500 sm:ml-32" aria-hidden>Tour de poitrail, en centimètres</p>
      {best && (
        <figcaption className="mt-5 border-t border-line pt-4 text-[0.9375rem] leading-relaxed text-navy-700">
          <strong className="text-coral-700">Exemple{"\u00a0"}: {EXAMPLE_CM} cm de tour de poitrail.</strong>{" "}
          {roomy && roomy !== best
            ? <>Deux tailles conviennent. La taille {label(best)} encadre le mieux la mesure, pour un chien adulte{"\u00a0"}; la taille {label(roomy)} laisse de la marge à un chiot qui grandit.</>
            : <>La taille {label(best)} convient{"\u00a0"}: la mesure tombe dans sa plage.</>}
        </figcaption>
      )}
    </figure>
  );
}

/* ───────────────────────── Corps du guide ───────────────────────── */

export function GuideSectionBlock({ s }: { s: GuideSection }) {
  const body = (
    <>
      {s.paragraphs?.map((t, i) => <p key={i} className="mt-4 max-w-[68ch] text-[1.0625rem] leading-[1.75] text-navy-700">{fr(t)}</p>)}
      {s.steps && (
        <ol className="mt-6 grid gap-5">
          {s.steps.map((st, i) => (
            <li key={st.title} className="grid grid-cols-[2.75rem_minmax(0,1fr)] gap-4">
              <span className="grid h-11 w-11 place-items-center rounded-full bg-navy-900 font-display text-lg font-extrabold text-white" aria-hidden>{i + 1}</span>
              <div>
                <h3 className="font-display text-lg font-bold leading-snug text-navy-900">{fr(st.title)}</h3>
                <p className="mt-1 max-w-[62ch] leading-relaxed text-navy-700">{fr(st.text)}</p>
              </div>
            </li>
          ))}
        </ol>
      )}
      {s.points && (
        <dl className="mt-6">
          {s.points.map((pt) => (
            <div key={pt.title} className={`border-t border-navy-900/15 py-4 last:pb-0 ${s.photo ? "" : "sm:grid sm:grid-cols-[13.5rem_minmax(0,1fr)] sm:gap-7"}`}>
              <dt className="font-display text-lg font-bold leading-snug text-navy-900">{fr(pt.title)}</dt>
              <dd className={`leading-relaxed text-navy-700 ${s.photo ? "mt-1.5" : "mt-1.5 sm:mt-0"}`}>{fr(pt.text)}</dd>
            </div>
          ))}
        </dl>
      )}
      {s.bullets && (
        <ul className="mt-5 grid max-w-[68ch] gap-3">
          {s.bullets.map((b, i) => (
            <li key={i} className="relative pl-7 text-[1.0625rem] leading-relaxed text-navy-700 before:absolute before:left-1 before:top-[0.65em] before:h-2 before:w-2 before:rounded-full before:bg-coral-500">{fr(b)}</li>
          ))}
        </ul>
      )}
    </>
  );
  return (
    <section id={s.id} aria-labelledby={`h-${s.id}`} className="scroll-mt-28 border-t border-line pt-9 first:border-0 first:pt-0 lg:scroll-mt-48">
      <h2 id={`h-${s.id}`} className="max-w-[34ch] text-balance font-display text-[1.625rem] font-extrabold leading-tight text-navy-900 sm:text-[2rem]">{fr(s.heading)}</h2>
      {s.photo ? (
        <div className="grid gap-7 sm:grid-cols-[minmax(0,1fr)_13rem] sm:gap-8 lg:grid-cols-[minmax(0,1fr)_16rem]">
          <div className="min-w-0">{body}</div>
          <ClinicFigure photo={s.photo} className="mx-auto w-full max-w-[15rem] sm:mt-5 sm:max-w-none" />
        </div>
      ) : body}
      {s.figure === "tailles" && <SizeLadder />}
      {s.planche && <Planche planche={s.planche} />}
      {s.note && (
        <aside className="mt-6 max-w-[62ch] rounded-2xl bg-saffron-100 px-5 py-4">
          <p className="hand text-[1.375rem] text-saffron-700">À savoir</p>
          <p className="mt-1.5 leading-relaxed text-navy-800">{fr(s.note)}</p>
        </aside>
      )}
    </section>
  );
}

/** Rappel de la clinique, sur les guides qui touchent à la santé ou à la nutrition. */
export function ClinicNote({ vet }: { vet: boolean }) {
  return (
    <aside aria-labelledby="g-clinique" className="mt-14 grid items-center gap-6 overflow-hidden rounded-[var(--radius-tile)] bg-lagoon-900 p-6 text-white sm:grid-cols-[9.5rem_minmax(0,1fr)] sm:gap-8 sm:p-8">
      <img src={asset("/media/clinique/10-comptoir-s.webp")} alt="" width={480} height={640} loading="lazy" className="arch mx-auto aspect-[3/4] w-32 object-cover sm:w-full" />
      <div>
        <h2 id="g-clinique" className="font-display text-2xl font-extrabold leading-tight">Un doute ? Parlez-en à votre vétérinaire.</h2>
        <p className="mt-3 max-w-[58ch] leading-relaxed text-lagoon-100">Ce guide donne des repères généraux. Il ne remplace pas l&apos;examen de votre animal par un vétérinaire, qui reste le seul à pouvoir adapter ces conseils à son cas.</p>
        <p className="mt-3 font-display font-semibold leading-snug text-saffron-300">{vet ? "Nutrition vétérinaire – sous l’accompagnement d’AURA Clinique Vétérinaire Hammamet." : "Sous l’accompagnement d’AURA Clinique Vétérinaire Hammamet."}</p>
        <Link href="/clinique/" className="link-arrow mt-4 inline-flex min-h-11 items-center gap-2 font-display font-bold text-white underline decoration-2 underline-offset-4 hover:text-saffron-300">Découvrir la clinique <ArrowRight size={18} aria-hidden /></Link>
      </div>
    </aside>
  );
}
