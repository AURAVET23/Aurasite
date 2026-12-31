"use client";
import { useLayoutEffect } from "react";

type Field = HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement;
const isBox = (el: Field): el is HTMLInputElement => el.type === "checkbox" || el.type === "radio";

/** Transmet au site ce qui a été saisi avant qu'il soit prêt : texte tapé pendant un chargement lent, identifiants remplis
 *  par le navigateur, champs remis par Firefox après un rechargement ou par tous après « Précédent ». Sans cela, React
 *  l'ignore : le texte reste affiché mais n'est pas envoyé, ou disparaît au premier rafraîchissement du formulaire. */
export function EarlyInput() {
  useLayoutEffect(() => {
    // Relevé avant tout nouvel affichage, qui viderait les champs ; transmis juste après, champ par champ.
    const early = [...document.querySelectorAll<Field>("input, textarea, select")].filter(touched).map((el) => [el, isBox(el) ? el.checked : el.value] as const);
    if (early.length) queueMicrotask(() => early.forEach(([el, value]) => replay(el, value)));
  }, []);
  return null;
}

function touched(el: Field) {
  // Tri et filtres d'un rayon : s'ils sont dans l'adresse, c'est elle qui les applique.
  if (!el.form && window.location.search) return false;
  if (el instanceof HTMLSelectElement) return el.selectedIndex !== Math.max(0, [...el.options].findIndex((o) => o.defaultSelected));
  return isBox(el) ? el.checked !== el.defaultChecked : el.value !== el.defaultValue;
}

function replay(el: Field, value: string | boolean) {
  if (el instanceof HTMLSelectElement) {
    el.value = String(value);
    el.dispatchEvent(new Event("change", { bubbles: true }));
    return;
  }
  // React n'écoute que ce qui diffère de la dernière valeur qu'il a notée : on lui rend celle d'origine, puis on remet la
  // saisie sans passer par lui (seulement si elle a disparu : le curseur de qui est en train de taper ne bouge pas).
  (el as { _valueTracker?: { setValue(value: string): void } })._valueTracker?.setValue(String(isBox(el) ? el.defaultChecked : el.defaultValue));
  const key = isBox(el) ? "checked" : "value";
  if ((el as HTMLInputElement)[key] !== value) Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), key)!.set!.call(el, value);
  el.dispatchEvent(new Event(isBox(el) ? "click" : "input", { bubbles: true }));
}
