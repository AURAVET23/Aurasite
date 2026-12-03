"use client";
import { useEffect, useRef } from "react";

/** Le film de la clinique : muet, en boucle, il démarre quand il entre à l'écran et s'arrête quand il en sort.
 *  Il ne démarre pas seul si l'utilisateur a demandé moins d'animations ; les commandes restent toujours visibles. */
export function ClinicFilm({ src, poster, label }: { src: string; poster?: string; label: string }) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const v = ref.current;
    if (!v || typeof IntersectionObserver === "undefined") return;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const io = new IntersectionObserver(([e]) => {
      if (e.isIntersecting) v.play().catch(() => {});
      else v.pause();
    }, { threshold: 0.5 });
    io.observe(v);
    return () => io.disconnect();
  }, []);
  return (
    <video ref={ref} className="arch mx-auto aspect-[3/4] w-full max-w-[22rem] bg-navy-800 object-cover shadow-2xl" muted loop playsInline controls preload="none" poster={poster} aria-label={label}>
      <source src={src} type="video/mp4" />
    </video>
  );
}
