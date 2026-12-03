/** Petite vignette du produit qui file vers le panier au moment de l'ajout : on voit où l'article est parti.
 *  Elle rejoint sa ligne dans le volet du panier quand il s'ouvre, sinon l'icône du panier visible à l'écran.
 *  Purement décoratif : rien ne dépend de l'animation, et elle n'existe pas en « animations réduites ». */
export function flyToCart(from: Element | null | undefined, sku?: string): void {
  if (!from || typeof window === "undefined" || typeof document === "undefined") return;
  if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
  const img = from instanceof HTMLImageElement ? from : from.querySelector("img");
  const source = img ?? from;
  if (typeof source.animate !== "function") return;
  const a = source.getBoundingClientRect();
  if (!a.width || !a.height) return;
  const size = Math.max(48, Math.min(a.width, a.height, 140));
  const x0 = a.left + a.width / 2 - size / 2, y0 = a.top + a.height / 2 - size / 2;

  const ghost = document.createElement("div");
  ghost.setAttribute("aria-hidden", "true");
  ghost.style.cssText = `position:fixed;left:${x0}px;top:${y0}px;width:${size}px;height:${size}px;z-index:70;pointer-events:none;border-radius:50%;background:#fff center/72% no-repeat;box-shadow:0 10px 30px -8px rgba(15,42,77,.35);will-change:transform,opacity`;
  if (img?.currentSrc || img?.src) ghost.style.backgroundImage = `url("${(img.currentSrc || img.src).replace(/"/g, "%22")}")`;
  document.body.appendChild(ghost);

  // Deux images plus tard, le volet du panier (s'il s'ouvre) est dans la page : on sait où atterrir.
  requestAnimationFrame(() => requestAnimationFrame(() => {
    const aim = landing(sku);
    if (!aim) { ghost.remove(); return; }
    const dx = aim.x - (x0 + size / 2), dy = aim.y - (y0 + size / 2);
    // Trajectoire en cloche : la vignette se soulève, puis plonge vers le panier en rétrécissant.
    const lift = Math.min(90, Math.abs(dy) * 0.25 + 40);
    const flight = ghost.animate([
      { transform: "translate(0,0) scale(1)", opacity: 0.95 },
      { transform: `translate(${dx * 0.45}px, ${dy * 0.45 - lift}px) scale(0.7)`, opacity: 0.95, offset: 0.55 },
      { transform: `translate(${dx}px, ${dy}px) scale(${Math.max(0.14, Math.min(1, aim.size / size))})`, opacity: 0.4 },
    ], { duration: 700, easing: "cubic-bezier(0.45, 0, 0.25, 1)" });
    flight.onfinish = () => {
      ghost.remove();
      aim.el.animate([{ transform: "scale(1)" }, { transform: "scale(1.12)" }, { transform: "scale(1)" }], { duration: 320, easing: "ease-out" });
    };
    flight.oncancel = () => ghost.remove();
  }));
}

function landing(sku?: string): { x: number; y: number; size: number; el: Element } | null {
  const panel = document.querySelector<HTMLElement>("[data-cart-panel]");
  if (panel) {
    // Le volet glisse encore : on vise sa position finale, pas celle de l'instant.
    const slide = new DOMMatrixReadOnly(getComputedStyle(panel).transform).m41 || 0;
    const line = sku ? panel.querySelector<HTMLElement>(`[data-cart-line="${CSS.escape(sku)}"]`) : null;
    const thumb = line?.firstElementChild ?? panel.querySelector("h2");
    if (thumb) {
      const r = thumb.getBoundingClientRect();
      const y = Math.max(60, Math.min(r.top + r.height / 2, window.innerHeight - 220));
      return { x: r.left - slide + Math.min(r.width, 76) / 2, y, size: line ? 56 : 24, el: thumb };
    }
  }
  // Pas de volet (page panier, commande) : l'icône du panier visible, en-tête sur ordinateur, barre du bas sur téléphone.
  const icon = [...document.querySelectorAll<HTMLElement>("[data-cart-target]")].find((t) => {
    const r = t.getBoundingClientRect();
    return r.width > 0 && r.bottom > 0 && r.top < window.innerHeight && r.right > 0 && r.left < window.innerWidth;
  });
  if (!icon) return null;
  const r = icon.getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2, size: 20, el: icon };
}
