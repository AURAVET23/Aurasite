"use client";
/* eslint-disable @next/next/no-img-element */
import { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, Pause, Play } from "lucide-react";

/** Diaporama des photos de la clinique, dans une arche. Défile seul toutes les 4,5 s, s'arrête au survol, au focus
 *  ou à la demande ; ne défile pas si l'utilisateur a demandé moins d'animations. */
export function ClinicGallery({ photos }: { photos: { src: string; alt: string }[] }) {
  const [i, setI] = useState(0);
  const [paused, setPaused] = useState(false);
  const [hover, setHover] = useState(false);
  const [said, setSaid] = useState("");
  useEffect(() => {
    if (paused || hover || photos.length < 2) return;
    if (typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const t = setInterval(() => setI((n) => (n + 1) % photos.length), 4500);
    return () => clearInterval(t);
  }, [paused, hover, photos.length]);
  if (!photos.length) return null;
  // Seul un changement demandé est annoncé : le défilement automatique interrompait la lecture d'écran toutes les 4,5 s.
  const go = (d: number) => { const n = (i + d + photos.length) % photos.length; setI(n); setSaid(`Photo ${n + 1} sur ${photos.length} : ${photos[n].alt}`); };
  return (
    <div className="relative mx-auto w-full max-w-sm" role="group" aria-roledescription="diaporama" aria-label="La clinique en photos" onMouseEnter={() => setHover(true)} onMouseLeave={() => setHover(false)} onFocus={() => setHover(true)} onBlur={() => setHover(false)}>
      <div className="arch relative aspect-[3/4] bg-lagoon-100">
        {photos.map((ph, n) => (
          <img key={ph.src} src={ph.src} alt={ph.alt} aria-hidden={n !== i} loading={n === 0 ? "eager" : "lazy"} className={`absolute inset-0 transition-[opacity,transform] duration-[1200ms] ease-out ${n === i ? "scale-100 opacity-100" : "scale-105 opacity-0"}`} />
        ))}
      </div>
      {photos.length > 1 && (
        <div className="mt-4 flex items-center justify-center gap-2">
          <button type="button" onClick={() => go(-1)} aria-label="Photo précédente" className="grid h-11 w-11 place-items-center rounded-full bg-white text-navy-900 shadow-[var(--shadow-card)] transition hover:bg-navy-900 hover:text-white"><ChevronLeft size={20} aria-hidden /></button>
          <p className="min-w-14 text-center text-sm font-semibold tabular-nums text-navy-700">{i + 1} / {photos.length}</p>
          <p className="sr-only" aria-live="polite">{said}</p>
          <button type="button" onClick={() => go(1)} aria-label="Photo suivante" className="grid h-11 w-11 place-items-center rounded-full bg-white text-navy-900 shadow-[var(--shadow-card)] transition hover:bg-navy-900 hover:text-white"><ChevronRight size={20} aria-hidden /></button>
          <button type="button" onClick={() => setPaused((p) => !p)} aria-pressed={paused} aria-label={paused ? "Reprendre le défilement" : "Arrêter le défilement"} className="grid h-11 w-11 place-items-center rounded-full text-navy-700 transition hover:bg-white">{paused ? <Play size={18} aria-hidden /> : <Pause size={18} aria-hidden />}</button>
        </div>
      )}
    </div>
  );
}
