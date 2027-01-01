import type Lenis from "lenis";

/** Défilement de la boutique.
 *  À la souris, Lenis adoucit la molette et sert d'horloge aux animations liées au défilement. Au doigt, le défilement
 *  du téléphone est déjà fluide : on n'y touche pas. En « animations réduites », rien n'est chargé.
 *  Tout passe par ce module, pour que la page, les volets (panier, menu, filtres) et les animations restent d'accord. */
let lenis: Lenis | null = null;
let locks = 0;
/** Position de la page (px) et vitesse (px par image) à chaque image du défilement. */
export interface ScrollFrame { y: number; velocity: number }
const followers = new Set<(f: ScrollFrame) => void>();
const REST: ScrollFrame = { y: 0, velocity: 0 };

const wantsCalm = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Branche (ou débranche) le défilement adouci. Un volet déjà ouvert à ce moment-là garde la page immobile. */
export function attachLenis(instance: Lenis | null) {
  lenis = instance;
  if (!lenis) { followers.forEach((f) => f(REST)); return; }
  if (locks) lenis.stop();
  lenis.on("scroll", (l: Lenis) => followers.forEach((f) => f({ y: l.animatedScroll, velocity: l.velocity })));
}

/** Suit le défilement, image par image ; renvoie de quoi se désabonner. Sans défilement adouci, rien n'est envoyé. */
export function followScroll(f: (frame: ScrollFrame) => void): () => void {
  followers.add(f);
  return () => { followers.delete(f); };
}

/** Avant ou après un changement de page : l'élan en cours s'arrête, la hauteur de la nouvelle page est relue. */
export function settleScroll() {
  lenis?.reset();
  lenis?.resize();
}

/** Immobilise la page sous un volet ou une fenêtre. Les verrous se comptent : fermer l'un ne libère pas la page si un
 *  autre est encore ouvert. La place de la barre de défilement est gardée, pour que la page ne saute pas de côté. */
export function lockPage(): () => void {
  if (++locks === 1) {
    const bar = window.innerWidth - document.documentElement.clientWidth;
    document.body.style.overflow = "hidden";
    if (bar > 0) document.body.style.paddingRight = `${bar}px`;
    lenis?.stop();
  }
  let released = false;
  return () => {
    if (released) return;
    released = true;
    if (--locks > 0) return;
    document.body.style.overflow = document.body.style.paddingRight = "";
    lenis?.start();
  };
}

/** Amène un élément à l'écran : en haut (sous l'en-tête, selon son `scroll-margin`) ou au milieu. */
export function scrollToElement(el: Element | null, block: "start" | "center" = "start") {
  if (!el) return;
  if (!lenis || locks) { el.scrollIntoView({ behavior: wantsCalm() ? "instant" : "smooth", block }); return; }
  lenis.reset();   // la page a pu bouger sans lui (focus, clavier) : on part de la position réelle, élan coupé
  if (block === "start") { lenis.scrollTo(el as HTMLElement); return; }
  const r = el.getBoundingClientRect();
  lenis.scrollTo(window.scrollY + r.top - Math.max(0, (window.innerHeight - r.height) / 2));
}

/** Amène la page à une hauteur donnée (px). */
export function scrollToY(y: number) {
  if (lenis && !locks) { lenis.reset(); lenis.scrollTo(y); }
  else window.scrollTo({ top: y, behavior: wantsCalm() ? "instant" : "smooth" });
}

export function scrollToTop() {
  if (lenis && !locks) { lenis.reset(); lenis.scrollTo(0); }
  else window.scrollTo({ top: 0, behavior: wantsCalm() ? "instant" : "smooth" });
}
