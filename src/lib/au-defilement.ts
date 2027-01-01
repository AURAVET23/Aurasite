import { relief, type Relief } from "./relief";

/** Le chat et le chien suivent le défilement, en trois dimensions.
 *  Accueil : comme dans un livre animé, les deux portes basculent quand on descend, les animaux en sortent et se tournent l'un
 *  vers l'autre ; quand on remonte, ils rentrent. Ailleurs (bandeau d'un rayon) : l'animal tourne la tête et suit la page.
 *  Un ressort donne l'élan et l'amorti. Rien en « animations réduites », rien hors de l'écran ; au repos, la page est la même. */
const calm = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const between = (v: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));

/** Ressort amorti : `to` avance d'une image et dit s'il bouge encore. */
function spring(stiff: number, damp: number) {
  const s = { x: 0, v: 0, to(target: number, dt: number) { s.v += ((target - s.x) * stiff - s.v * damp) * dt; s.x += s.v * dt; if (Math.abs(target - s.x) < 0.0008 && Math.abs(s.v) < 0.004) { s.x = target; s.v = 0; return false; } return true; } };
  return s;
}

/** Boucle d'animation partagée par les deux scènes : elle ne tourne que si `step` a quelque chose à faire, et si `box` est à l'écran. */
function scene(box: Element, prepare: () => void, step: (dt: number, speed: number) => boolean) {
  let asked = 0, last = 0, y = window.scrollY, seen = false;
  const frame = (now: number) => {
    const dt = between((now - last) / 1000, 0.004, 0.034), speed = (window.scrollY - y) / dt; last = now; y = window.scrollY;
    asked = step(dt, speed) && seen ? requestAnimationFrame(frame) : 0;
  };
  const wake = () => { if (!asked && seen) { last = performance.now() - 16; asked = requestAnimationFrame(frame); } };
  const near = new IntersectionObserver(([e]) => { if (e.isIntersecting) { near.disconnect(); prepare(); } }, { rootMargin: "60% 0px" });
  const eye = new IntersectionObserver(([e]) => { seen = e.isIntersecting; if (seen) { y = window.scrollY; wake(); } });
  near.observe(box); eye.observe(box);
  window.addEventListener("scroll", wake, { passive: true });
  return { wake, stop() { cancelAnimationFrame(asked); near.disconnect(); eye.disconnect(); window.removeEventListener("scroll", wake); } };
}
/** Quand le navigateur a fini d'afficher la page : le relief ne retarde rien. */
const later = (f: () => void) => { if ("requestIdleCallback" in window) window.requestIdleCallback(f, { timeout: 1500 }); else setTimeout(f, 500); };

/** Les deux portes de l'accueil. */
export function doorsInRelief(portes: HTMLElement): () => void {
  if (calm() || typeof IntersectionObserver === "undefined") return () => {};
  const pets = [...portes.querySelectorAll<HTMLImageElement>(".porte-vue > img")].map((img, i) => ({ img, side: i ? -1 : 1, relief: null as Relief | null }));
  const open = spring(95, 12), nod = spring(70, 10), lookX = spring(60, 13), lookY = spring(60, 13), mouse = { x: 0, y: 0 };
  let over = false;
  const stage = scene(portes, () => later(() => pets.forEach(async (pet) => { const r = await relief(pet.img); if (over) r?.stop(); else { pet.relief = r; stage.wake(); } })), (dt, speed) => {
    // Ordinateur : le temps que la scène reste à l'écran. Téléphone : le temps que les portes montent du bas vers le haut de l'écran.
    const held = portes.closest(".scene")?.querySelector<HTMLElement>(".scene-course")?.offsetHeight, course = held ? held * 0.92 : (portes.getBoundingClientRect().bottom + window.scrollY) * 0.5, moving = [
      open.to(between(window.scrollY / course), dt), nod.to(between(speed / 2600, -1, 1), dt), lookX.to(mouse.x, dt), lookY.to(mouse.y, dt),
    ].some(Boolean);
    const p = open.x, out = between(p * 3), flat = p < 0.003 && Math.abs(nod.x) < 0.004;
    portes.toggleAttribute("data-relief", !flat);
    portes.style.setProperty("--p", flat ? "0" : p.toFixed(4)); portes.style.setProperty("--sort", out.toFixed(4));
    for (const { relief: r, side } of pets) {
      if (!r) continue;
      if (flat && Math.abs(lookX.x) < 0.004 && Math.abs(lookY.x) < 0.004) { r.rest(); continue; }
      r.draw({ yaw: side * p * 22 + lookX.x * 9, pitch: p * 4 + nod.x * 12 + lookY.x * 7, near: between(p) * 0.7, light: [side * p * 2.4 + lookX.x, -p * 1.2], out });
    }
    return moving;
  });
  // Ordinateur : les deux têtes suivent aussi la souris, dans le haut de la page.
  const hero = portes.closest("section") ?? portes, fine = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
  const follow = (e: PointerEvent) => { const r = portes.getBoundingClientRect(); mouse.x = between((e.clientX - r.left - r.width / 2) / r.width, -1, 1); mouse.y = between((e.clientY - r.top - r.height / 3) / r.height, -1, 1); stage.wake(); };
  const leave = () => { mouse.x = mouse.y = 0; stage.wake(); };
  if (fine) { hero.addEventListener("pointermove", follow as EventListener); hero.addEventListener("pointerleave", leave); }
  return () => { over = true; stage.stop(); hero.removeEventListener("pointermove", follow as EventListener); hero.removeEventListener("pointerleave", leave); pets.forEach((pet) => pet.relief?.stop()); portes.removeAttribute("data-relief"); };
}

/** Un animal seul, dans un bandeau : de face à l'ouverture (ou au milieu de l'écran), puis il tourne et baisse la tête vers la suite de la page. */
export function petInRelief(img: HTMLImageElement): () => void {
  if (calm() || typeof IntersectionObserver === "undefined") return () => {};
  const turn = spring(80, 13), nod = spring(70, 10);
  let r: Relief | null = null, over = false;
  const stage = scene(img.parentElement!, () => later(async () => { const made = await relief(img); if (over) made?.stop(); else { r = made; stage.wake(); } }), (dt, speed) => {
    // De face au milieu de l'écran ; en haut d'une page, de face à l'ouverture, et il tourne dès les premiers pixels : le menu le cache vite.
    const box = img.parentElement!.getBoundingClientRect(), middle = box.top + box.height / 2, half = window.innerHeight / 2, atTop = middle + window.scrollY < half;
    const moving = [turn.to(between(atTop ? -window.scrollY / ((middle + window.scrollY) * 0.45) : (middle - half) / half, -1, 1), dt), nod.to(between(speed / 2600, -1, 1), dt)].some(Boolean), t = turn.x;
    if (Math.abs(t) < 0.004 && Math.abs(nod.x) < 0.004) r?.rest();
    else r?.draw({ yaw: t * 20, pitch: -t * 8 + nod.x * 9, near: Math.abs(t) * 0.8, light: [t * 2, -Math.abs(t)] });
    return moving;
  });
  return () => { over = true; stage.stop(); r?.stop(); };
}
