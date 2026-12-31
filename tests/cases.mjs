/** Textes qui sortent de leur case (coins arrondis avec un fond, un bord ou une ombre) : un nom de rubrique ou un prix coupé.
 *  Fonction autonome, exécutée dans la page : `await page.evaluate(textsOut)`. Rend une phrase par texte trouvé.
 *  Ignoré : ce qui défile, ce qui se coupe exprès (…), ce qui flotte au-dessus (pastilles), les volets repliés et les textes des lecteurs d'écran. */
export const textsOut = () => {
  const out = new Set(), painted = (c) => c && c !== "transparent" && c !== "rgba(0, 0, 0, 0)";
  for (const box of document.querySelectorAll("a, button, li, article, div, section, span, p, label")) {
    const s = getComputedStyle(box);
    if (parseFloat(s.borderTopLeftRadius) < 6 || !(painted(s.backgroundColor) || parseFloat(s.borderTopWidth) || s.boxShadow !== "none")) continue;
    if (s.visibility === "hidden" || /auto|scroll/.test(s.overflowX) || box.closest(".sr-only, .marquee")) continue;
    const b = box.getBoundingClientRect(); if (b.width < 24 || b.height < 12) continue;
    const texts = document.createTreeWalker(box, NodeFilter.SHOW_TEXT); let text;
    while ((text = texts.nextNode())) {
      if (!text.data.trim() || (text.parentElement.closest("details:not([open])") && !text.parentElement.closest("summary"))) continue;
      let apart = false;
      for (let q = text.parentElement; q && q !== box; q = q.parentElement) {
        const z = getComputedStyle(q);
        if (z.overflowX !== "visible" || /absolute|fixed/.test(z.position) || z.visibility === "hidden" || q.matches(".sr-only, .marquee")) { apart = true; break; }
      }
      if (apart) continue;
      const range = document.createRange(); range.selectNodeContents(text);
      for (const r of range.getClientRects()) {
        if (r.width < 2) continue;
        const side = Math.round(Math.max(r.right - b.right, b.left - r.left)), height = Math.round(Math.max(r.bottom - b.bottom, b.top - r.top));
        if (side > 0 || height > 4) { out.add(`« ${text.data.trim().slice(0, 40)} » dépasse de sa case de ${side > 0 ? `${side} px sur le côté` : `${height} px en hauteur`}`); break; }
      }
    }
  }
  return [...out];
};

/** Cartes qu'on ne distingue plus : deux produits différents dont le nom, une fois coupé, affiche le même texte. Même usage que `textsOut`. */
export const sameNames = () => {
  const shown = new Map(), range = document.createRange();
  for (const h of document.querySelectorAll("article h3")) {
    const bottom = h.getBoundingClientRect().bottom + 2, walker = document.createTreeWalker(h, NodeFilter.SHOW_TEXT);
    let text = h.previousElementSibling?.textContent ?? "";   // la marque, écrite au-dessus du nom
    while (walker.nextNode()) {
      const node = walker.currentNode; if (node.parentElement.closest(".sr-only")) continue;
      for (let i = 0; i < node.length; i++) {
        range.setStart(node, i); range.setEnd(node, i + 1);
        if (range.getBoundingClientRect().bottom > bottom) break;
        text += node.data[i];
      }
    }
    shown.set(text, (shown.get(text) ?? new Set()).add(h.textContent.trim()));
  }
  return [...shown].filter(([, names]) => names.size > 1).map(([text, names]) => `${names.size} produits affichent « ${text} »`);
};
