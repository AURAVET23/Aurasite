"use client";
/* eslint-disable @next/next/no-img-element */
import { useEffect, useRef, useState } from "react";
import Link from "@/components/ui/Link";
import { asset } from "@/lib/config";
import { scrollToY } from "@/lib/smooth-scroll";

const MOMENTS: { hour: string; title: string; text: string; photo: [string, number]; alt: string; focus: string; links: [string, string][] }[] = [
  { hour: "7 h 30", title: "Le repas", text: "Croquettes, pâtées et gamelles : le premier rendez-vous de la journée.", photo: ["guides/transition", 1200], alt: "Chien devant ses deux gamelles", focus: "object-[50%_70%]",
    links: [["Croquettes chat", "/chat/alimentation/croquettes/"], ["Croquettes chien", "/chien/alimentation/croquettes/"], ["Gamelles", "/chien/gamelles-et-distributeurs/"]] },
  { hour: "11 h", title: "La litière", text: "Un bac à sa taille et une litière adaptée, pendant que la maison est calme.", photo: ["guides/litiere", 1200], alt: "Chat à côté de son bac à litière", focus: "object-[60%_60%]",
    links: [["Litières", "/chat/litieres-et-accessoires/"], ["Bacs et toilettes", "/chat/toilettes-et-bacs-a-litiere/"]] },
  { hour: "18 h", title: "La sortie", text: "Un harnais bien ajusté, une laisse solide, et une friandise au retour.", photo: ["site/chien-promenade", 1280], alt: "Chien en promenade dans une ruelle blanche", focus: "object-[70%_45%]",
    links: [["Harnais et laisses", "/chien/colliers-harnais-et-laisses/"], ["Friandises", "/chien/friandises-et-os-a-macher/"], ["Jouets", "/chien/jouets/"]] },
  { hour: "21 h", title: "Le repos", text: "Un coussin au calme, ou une place en hauteur pour surveiller la maison.", photo: ["site/chat-maison", 1280], alt: "Chat roux et blanc allongé sur un tapis", focus: "object-[80%_50%]",
    links: [["Couchages chien", "/chien/couchage/"], ["Arbres à chat", "/chat/arbres-a-chat-et-griffoirs/"], ["Couchages chat", "/chat/couchage/"]] },
];
const LAST = MOMENTS.length - 1;
/** Ordinateur : la scène reste à l'écran pendant que la page défile. Même condition que dans globals.css. */
const PINNED = "(min-width: 64rem) and (min-height: 40rem) and (prefers-reduced-motion: no-preference)";
const unit = (v: number) => Math.min(1, Math.max(0, v));
/** Course de la scène (px de page) entre le premier et le dernier moment. */
const span = (scene: HTMLElement, box: HTMLElement) => scene.offsetHeight - box.offsetHeight || 1;
/** Repos, passage en douceur, repos : le passage tient en un cran de molette, on ne s'arrête presque jamais entre deux moments. */
const settle = (at: number) => { const i = Math.min(LAST - 1, Math.floor(at)), f = unit((at - i - 0.34) / 0.32); return i + f * f * (3 - 2 * f); };

/** Une journée avec son animal : la lumière passe du matin à la nuit, et chaque moment mène aux bons rayons.
 *  Sur ordinateur, c'est le défilement de la page qui fait avancer l'heure ; au doigt, on fait glisser les moments.
 *  Sans script, les quatre moments restent là, dans une rangée qui défile. */
export function Journee() {
  const root = useRef<HTMLElement>(null), frame = useRef<HTMLDivElement>(null), track = useRef<HTMLOListElement>(null);
  const [active, setActive] = useState(0);

  const goTo = (i: number) => {
    const scene = root.current!, box = frame.current!, row = track.current!;
    if (window.matchMedia(PINNED).matches) scrollToY(window.scrollY + scene.getBoundingClientRect().top - parseFloat(getComputedStyle(box).top) + (i / LAST) * span(scene, box));
    else row.scrollTo({ left: ((row.scrollWidth - row.clientWidth) * i) / LAST, behavior: "smooth" });
  };

  useEffect(() => {
    const scene = root.current!, box = frame.current!, row = track.current!, pinned = window.matchMedia(PINNED);
    const skies = [...box.querySelectorAll<HTMLElement>("[data-ciel]")], sun = box.querySelector<HTMLElement>("[data-astre]")!, moon = sun.firstElementChild as HTMLElement;
    let asked = 0, last = -1;
    const paint = () => {
      asked = 0;
      const r = scene.getBoundingClientRect();
      if (last >= 0 && (r.bottom < 0 || r.top > window.innerHeight)) return;   // hors de l'écran : rien à redessiner
      const far = row.scrollWidth - row.clientWidth;
      const t = pinned.matches ? settle(unit((parseFloat(getComputedStyle(box).top) - r.top) / span(scene, box)) * LAST) : far > 0 ? unit(row.scrollLeft / far) * LAST : 0;
      if (t === last) return;
      last = t;
      scene.style.setProperty("--moment", String(t));
      skies.forEach((el, k) => { el.style.opacity = String(unit(t - k)); });
      // Ordinateur : l'astre monte, puis redescend. Au doigt : il longe le haut de la photo, sans passer derrière le texte.
      const height = pinned.matches ? 0.3 - Math.sin((Math.PI * t) / LAST) * 0.2 : 0.3 + (t / LAST) * 0.03;
      sun.style.transform = `translate(${(0.5 + (t / LAST) * 0.42) * box.clientWidth}px, ${height * box.clientHeight}px)`;
      moon.style.opacity = String(unit((t - 2.1) / 0.7));
      scene.toggleAttribute("data-nuit", t > 2.5);
      setActive(Math.round(t));
    };
    const ask = () => { asked ||= requestAnimationFrame(paint); };
    paint();
    // Les photos des moments suivants attendent hors du cadre : sans ceci, elles ne se chargeraient qu'en y entrant.
    const near = typeof IntersectionObserver === "undefined" ? null : new IntersectionObserver(([e]) => { if (e.isIntersecting) { near!.disconnect(); row.querySelectorAll("img").forEach((i) => { i.loading = "eager"; }); } }, { rootMargin: "100% 0px" });
    near?.observe(scene);
    window.addEventListener("scroll", ask, { passive: true });
    window.addEventListener("resize", ask);
    row.addEventListener("scroll", ask, { passive: true });
    pinned.addEventListener("change", ask);
    return () => { cancelAnimationFrame(asked); near?.disconnect(); window.removeEventListener("scroll", ask); window.removeEventListener("resize", ask); row.removeEventListener("scroll", ask); pinned.removeEventListener("change", ask); };
  }, []);

  return (
    <section ref={root} className="jour mt-14 lg:mt-20" aria-labelledby="t-jour">
      <div ref={frame} className="jour-cadre">
        <div aria-hidden className="jour-ciel bg-saffron-100" />
        {["bg-mist", "bg-coral-200", "bg-navy-900"].map((c) => <div key={c} aria-hidden data-ciel className={`jour-ciel ${c}`} style={{ opacity: 0 }} />)}
        <div aria-hidden data-astre className="jour-astre"><span /></div>

        <div className="container-page">
          <h2 id="t-jour" className="title-xl">Une journée avec lui</h2>
          <p className="mt-2 max-w-xl text-[0.9375rem] leading-relaxed opacity-85">Du premier repas au dernier câlin : ce qu'il lui faut, au bon moment.</p>
        </div>

        {/* Au doigt, les heures sont au-dessus de la photo : on voit ce qu'on vient de choisir, même sur un petit écran. */}
        <div className="container-page jour-heures" role="group" aria-label="Aller à un moment">
          {MOMENTS.map((m, i) => <button key={m.hour} type="button" aria-current={i === active ? "true" : undefined} aria-label={`${m.hour}, ${m.title.toLowerCase()}`} onClick={() => goTo(i)}>{m.hour}</button>)}
        </div>

        <ol ref={track} className="jour-piste" aria-label="Les moments de la journée">
          {MOMENTS.map((m, i) => (
            <li key={m.hour} className="jour-moment" onFocus={() => { if (i !== active && window.matchMedia(PINNED).matches) goTo(i); }}>
              <div className="jour-photo arch"><img src={asset(`/media/${m.photo[0]}.webp`)} srcSet={`${asset(`/media/${m.photo[0]}-s.webp`)} ${m.photo[1] / 2}w, ${asset(`/media/${m.photo[0]}.webp`)} ${m.photo[1]}w`} sizes="(min-width: 1024px) 560px, 86vw" alt={m.alt} width={1200} height={900} loading="lazy" className={m.focus} /></div>
              <div>
                <p className="jour-heure">{m.hour}</p>
                <h3 className="mt-1 text-2xl font-extrabold sm:text-[2rem]">{m.title}</h3>
                <p className="mt-2 max-w-md leading-relaxed lg:text-lg">{m.text}</p>
                <ul className="mt-4 flex flex-wrap gap-2 lg:mt-6">{m.links.map(([label, href]) => <li key={href}><Link href={href} className="chip">{label}</Link></li>)}</ul>
              </div>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
