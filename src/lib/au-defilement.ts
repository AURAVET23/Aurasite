import { relief, type Relief } from "./relief";

/** Le chat et le chien réagissent au défilement.
 *  Accueil : quand on descend, ils reculent dans leur porte, qui se ferme ; ils regardent par le hublot. Quand on remonte, la
 *  porte s'ouvre et ils ressortent. Le mouvement se joue en entier à chaque changement de sens : la page, elle, ne s'arrête jamais.
 *  Partout : seule la tête tourne, le corps reste immobile. Rien en « animations réduites », rien hors de l'écran. */
const calm = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const between = (v: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));
const smooth = (t: number) => t * t * (3 - 2 * t);

/** Ressort amorti : `to` avance d'une image et dit s'il bouge encore. Une image longue (téléphone lent) est découpée : le ressort reste juste. */
function spring(stiff: number, damp: number) {
  const s = { x: 0, v: 0, to(target: number, dt: number) { for (let left = dt; left > 0; left -= 0.03) { const t = Math.min(left, 0.03); s.v += ((target - s.x) * stiff - s.v * damp) * t; s.x += s.v * t; } if (Math.abs(target - s.x) < 0.02 && Math.abs(s.v) < 0.1) { s.x = target; s.v = 0; return false; } return true; } };
  return s;
}
/** La tête : trois angles, en degrés, chacun sur son ressort. */
const headSprings = () => ({ yaw: spring(70, 12), pitch: spring(70, 12), roll: spring(50, 9) });
type Head = ReturnType<typeof headSprings>;
const turnTo = (h: Head, yaw: number, pitch: number, roll: number, dt: number) => [h.yaw.to(yaw, dt), h.pitch.to(pitch, dt), h.roll.to(roll, dt)].some(Boolean);
const still = (h: Head) => Math.abs(h.yaw.x) < 0.15 && Math.abs(h.pitch.x) < 0.15 && Math.abs(h.roll.x) < 0.15;

/** Boucle d'animation : elle ne tourne que si `step` a quelque chose à faire, et si `box` est à l'écran. `dy` : px défilés depuis l'image d'avant. */
function scene(box: Element, prepare: () => void, step: (dt: number, dy: number, now: number) => boolean) {
  let asked = 0, last = 0, y = window.scrollY, seen = false;
  const frame = (now: number) => {
    const dt = between((now - last) / 1000, 0.004, 0.25), dy = window.scrollY - y; last = now; y = window.scrollY;
    asked = step(dt, dy, now / 1000) && seen ? requestAnimationFrame(frame) : 0;
  };
  const wake = () => { if (!asked && seen) { last = performance.now() - 16; asked = requestAnimationFrame(frame); } };
  const near = new IntersectionObserver(([e]) => { if (e.isIntersecting) { near.disconnect(); prepare(); } }, { rootMargin: "60% 0px" });
  const eye = new IntersectionObserver(([e]) => { seen = e.isIntersecting; if (seen) wake(); });
  near.observe(box); eye.observe(box);
  window.addEventListener("scroll", wake, { passive: true });
  return { wake, stop() { cancelAnimationFrame(asked); near.disconnect(); eye.disconnect(); window.removeEventListener("scroll", wake); } };
}
/** Quand le navigateur a fini d'afficher la page : le relief ne retarde rien. */
const later = (f: () => void) => { if ("requestIdleCallback" in window) window.requestIdleCallback(f, { timeout: 1500 }); else setTimeout(f, 500); };

/** Un aller (ou un retour) dure une seconde, même sur un téléphone lent : l'animal recule pendant les deux premiers tiers, la porte se ferme ensuite. */
const TRIP = 1;
/** Taille de l'animal au fond de sa porte ; ouverture de la porte, en degrés (de profil, on ne la voit plus). */
const DEEP = 0.58, AJAR = 97;

/** Les deux portes de l'accueil. */
export function petDoors(portes: HTMLElement): () => void {
  if (calm() || typeof IntersectionObserver === "undefined") return () => {};
  const pets = [...portes.querySelectorAll<HTMLElement>(".porte")].map((el, i) => ({ el, img: el.querySelector<HTMLImageElement>(".porte-vue > img")!, side: i ? -1 : 1, relief: null as Relief | null, head: headSprings(), q: 0, under: false, shut: 0 }));
  const look = { x: 0, y: 0 }, mouse = { x: 0, y: 0, run: 0 };
  let home = window.scrollY > 240, run = 0, hello = 0, over = false;
  if (home) pets.forEach((pet) => { pet.q = 1; });

  const stage = scene(portes, () => pets.forEach((pet) => later(async () => { const r = await relief(pet.img); if (over) r?.stop(); else { pet.relief = r; if (!r) pet.el.setAttribute("data-plat", ""); stage.wake(); } })), (dt, dy, now) => {
    // Le sens du défilement décide : vers le bas ils rentrent, vers le haut (ou tout en haut) ils sortent.
    if (dy) { run = dy > 0 === run > 0 ? run + dy : dy; mouse.run = 0; }
    if (window.scrollY < 12 || run < -16) home = false; else if (run > 20) home = true;
    // À l'arrivée, un petit salut : le chat regarde le chien, le chien penche la tête.
    if (!hello && pets.every((pet) => pet.relief)) hello = now + 0.9;
    const since = hello && !home ? now - hello : -1, greeting = since > -1 && since < 2.6;
    const moving = pets.map((pet, i) => {
      const goal = home && !(pet.under && mouse.run > 12) ? 1 : 0, before = pet.q; pet.q += between(goal - pet.q, -dt / TRIP, dt / TRIP);
      if (pet.q === 1 && before < 1) pet.shut = now;
      const { q, side } = pet, walk = between(q / 0.64), leaf = between((q - 0.34) / 0.66), scale = 1 - (1 - DEEP) * smooth(walk) + 0.05 * Math.sin(Math.PI * between(walk / 0.34));
      pet.el.toggleAttribute("data-bouge", q > 0);
      pet.el.style.setProperty("--taille", scale.toFixed(4)); pet.el.style.setProperty("--battant", `${(-side * AJAR * (1 - smooth(leaf))).toFixed(2)}deg`); pet.el.style.setProperty("--dedans", smooth(between(q * 1.7)).toFixed(3));
      // La tête : elle se tourne vers l'autre en passant la porte ; derrière le hublot, elle regarde à gauche et à droite un moment.
      const peek = q === 1 && now - pet.shut < 7 ? Math.sin((now - pet.shut) * 1.9) * 15 : 0;
      const yaw = side * 26 * Math.sin(Math.PI * q) + peek + look.x * 20 * (1 - q) + (greeting && i === 0 && since > 0.1 && since < 1.1 ? 24 : 0), roll = greeting && i === 1 && since > 0.8 && since < 1.9 ? -11 : 0;
      const turning = turnTo(pet.head, yaw, between(dy * 0.6, -14, 14) + look.y * 12 * (1 - q), roll, dt);
      if (q === 0 && !turning && still(pet.head)) pet.relief?.rest();
      else pet.relief?.draw({ yaw: pet.head.yaw.x, pitch: pet.head.pitch.x, roll: pet.head.roll.x, scale, day: 1 - 0.22 * smooth(walk) });
      return turning || q !== goal || (q === 1 && now - pet.shut < 7.5);
    }).some(Boolean);
    return moving || greeting || dy !== 0;
  });

  // Ordinateur : les têtes suivent la souris dans le haut de la page, et la porte qu'on désigne s'ouvre. Désigner, c'est bouger la
  // souris dessus : une page qui glisse sous une souris immobile ne désigne rien, le défilement passe d'abord.
  const hero = portes.closest("section") ?? portes, fine = window.matchMedia("(hover: hover) and (pointer: fine)").matches, off: (() => void)[] = [];
  const on = <E extends Event>(el: HTMLElement, type: string, f: (e: E) => void) => { el.addEventListener(type, f as EventListener); off.push(() => el.removeEventListener(type, f as EventListener)); };
  if (fine) {
    on<PointerEvent>(hero, "pointermove", (e) => { const r = portes.getBoundingClientRect(); look.x = between((e.clientX - r.left - r.width / 2) / r.width, -1, 1); look.y = between((e.clientY - r.top - r.height / 3) / r.height, -1, 1); stage.wake(); });
    on(hero, "pointerleave", () => { look.x = look.y = 0; stage.wake(); });
    on<PointerEvent>(document.documentElement, "pointermove", (e) => { mouse.run += Math.hypot(e.clientX - mouse.x, e.clientY - mouse.y); mouse.x = e.clientX; mouse.y = e.clientY; });
    pets.forEach((pet) => { on(pet.el, "pointermove", () => { pet.under = true; stage.wake(); }); on(pet.el, "pointerleave", () => { pet.under = false; stage.wake(); }); });
  }
  return () => { over = true; stage.stop(); off.forEach((f) => f()); pets.forEach((pet) => { pet.relief?.stop(); pet.el.removeAttribute("data-bouge"); }); };
}

/** Un animal dans un bandeau : de face à l'ouverture (ou au milieu de l'écran), puis il tourne la tête vers la suite de la page. */
export function petHead(img: HTMLImageElement): () => void {
  if (calm() || typeof IntersectionObserver === "undefined") return () => {};
  const head = headSprings(); let r: Relief | null = null, over = false;
  const stage = scene(img.parentElement!, () => later(async () => { const made = await relief(img); if (over) made?.stop(); else { r = made; stage.wake(); } }), (dt, dy) => {
    // En haut d'une page, il tourne dès les premiers pixels : le menu le cache vite.
    const box = img.parentElement!.getBoundingClientRect(), middle = box.top + box.height / 2, half = window.innerHeight / 2, atTop = middle + window.scrollY < half;
    const t = between(atTop ? -window.scrollY / ((middle + window.scrollY) * 0.45) : (middle - half) / half, -1, 1);
    const turning = turnTo(head, t * 28, between(-t * 9 + dy * 0.6, -14, 14), 0, dt);
    if (!turning && still(head)) r?.rest(); else r?.draw({ yaw: head.yaw.x, pitch: head.pitch.x, roll: head.roll.x });
    return turning || dy !== 0;
  });
  return () => { over = true; stage.stop(); r?.stop(); };
}
