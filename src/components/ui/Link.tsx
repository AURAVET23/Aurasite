"use client";
import NextLink, { useLinkStatus } from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, type ComponentProps } from "react";
import { startProgress } from "@/lib/nav-progress";

type Props = Omit<ComponentProps<typeof NextLink>, "href" | "prefetch"> & { href: string };

/** Tant que la page demandée n'est pas là, le filet d'attente avance en haut de l'écran. */
function Pending() {
  const { pending } = useLinkStatus();
  useEffect(() => (pending ? startProgress() : undefined), [pending]);
  return null;
}

/** Lien interne de la boutique. Next prépare d'office toutes les pages dont le lien est visible, à raison de trois fichiers
 *  par lien : une liste de produits en demandait plus de cent, surtout pour des pages jamais ouvertes. Ici, une page n'est
 *  préparée que lorsqu'on s'apprête à l'ouvrir : souris arrêtée sur le lien, doigt posé dessus, ou focus du clavier. */
export default function Link({ href, onPointerEnter, onPointerLeave, onFocus, onBlur, children, ...rest }: Props) {
  const router = useRouter();
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const cancel = () => { if (timer.current) clearTimeout(timer.current); timer.current = null; };
  // Souris et clavier : un court arrêt suffit à distinguer une intention d'un simple passage (liste qui défile sous la souris).
  const soon = (delay: number) => { cancel(); if (delay) timer.current = setTimeout(() => router.prefetch(href), delay); else router.prefetch(href); };
  useEffect(() => cancel, []);
  return (
    <NextLink
      {...rest}
      href={href}
      prefetch={false}
      onPointerEnter={(e) => { onPointerEnter?.(e); soon(e.pointerType === "mouse" ? 60 : 0); }}
      onPointerLeave={(e) => { onPointerLeave?.(e); cancel(); }}
      onFocus={(e) => { onFocus?.(e); soon(120); }}
      onBlur={(e) => { onBlur?.(e); cancel(); }}
    >
      {children}<Pending />
    </NextLink>
  );
}
