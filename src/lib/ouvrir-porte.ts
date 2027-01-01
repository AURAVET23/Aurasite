/** La porte s'ouvre : sa couleur gagne l'écran pendant que la page du rayon arrive, puis se referme sur le bandeau de ce
 *  rayon, et l'animal y prend sa place. Purement décoratif : le lien fonctionne sans, rien ne bloque le client (les deux
 *  calques laissent passer les clics), et rien de tout cela n'existe en « animations réduites ».
 *  L'en-tête et la barre du bas restent au-dessus. */
const SOFT = "cubic-bezier(0.22, 1, 0.36, 1)";
const FULL = "inset(0px 0px 0px 0px round 0px 0px 0px 0px)";
/** Au-delà, la page est trop longue à venir : la couleur se retire et le filet d'attente prend le relais. */
const PATIENCE = 2500;

export function openDoor(door: HTMLElement): void {
  if (typeof door.animate !== "function" || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const color = door.querySelector<HTMLElement>(".porte-fond"), pet = door.querySelector<HTMLImageElement>(".porte-vue > img");
  if (!color || !pet) return;
  const W = window.innerWidth, H = window.innerHeight, from = color.getBoundingClientRect(), start = pet.getBoundingClientRect();
  const layer = () => {
    const el = document.createElement("div");
    el.setAttribute("aria-hidden", "true");
    el.style.cssText = "position:fixed;inset:0;z-index:29;pointer-events:none;overflow:hidden";
    document.body.appendChild(el);
    return el;
  };
  const veil = layer(), stage = layer(), ghost = document.createElement("img");
  veil.style.background = getComputedStyle(color).backgroundColor;
  ghost.src = pet.currentSrc || pet.src; ghost.alt = "";
  ghost.style.cssText = `position:absolute;left:${start.left}px;top:${start.top}px;width:${start.width}px;height:${start.height}px;max-width:none;transform-origin:0 0`;
  stage.appendChild(ghost);
  const shape = (r: DOMRect, round: string) => `inset(${r.top}px ${W - r.right}px ${H - r.bottom}px ${r.left}px round ${round})`;
  const opened = veil.animate([{ clipPath: shape(from, "999px 999px 0px 0px") }, { clipPath: FULL }], { duration: 360, easing: SOFT, fill: "forwards" });
  const end = (ms: number) => {
    const last = [veil, stage].map((el) => el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: ms, fill: "forwards" }));
    last[1].onfinish = last[1].oncancel = () => { veil.remove(); stage.remove(); };
  };

  const began = performance.now(), home = window.location.pathname;
  const settle = (band: HTMLElement) => {
    const to = band.getBoundingClientRect(), seat = band.querySelector("img")?.getBoundingClientRect();
    const move = { duration: 420, easing: SOFT, fill: "forwards" } as const;
    veil.animate([{ clipPath: FULL }, { clipPath: shape(to, "28px 28px 28px 28px") }], move);
    stage.animate([{ clipPath: "inset(0px 0px 0px 0px)" }, { clipPath: `inset(0px 0px ${Math.max(0, H - to.bottom)}px 0px)` }], move);
    const flight = seat?.height
      ? ghost.animate([{ transform: "none" }, { transform: `translate(${seat.left - start.left}px, ${seat.top - start.top}px) scale(${seat.height / start.height})` }], move)
      : ghost.animate([{ opacity: 1 }, { opacity: 0 }], move);
    flight.onfinish = () => end(120);
    flight.oncancel = () => end(0);
  };
  const wait = () => {
    const band = window.location.pathname !== home ? document.querySelector<HTMLElement>(`[data-bandeau="${door.dataset.porte}"]`) : null;
    // La page est là : on attend que la porte soit grande ouverte, et que la nouvelle page soit remontée en haut.
    if (band && opened.playState === "finished") settle(band);
    else if (performance.now() - began > PATIENCE) end(260);
    else requestAnimationFrame(wait);
  };
  requestAnimationFrame(wait);
}
