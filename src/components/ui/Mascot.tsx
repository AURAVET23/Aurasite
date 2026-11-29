/* eslint-disable @next/next/no-img-element */
const files = { duo: ["/brand/mascottes.png", 1080, 644], chien: ["/brand/mascotte-chien.png", 524, 644], chat: ["/brand/mascotte-chat.png", 500, 644] } as const;

/** Mascottes de la marque (reprises des visuels AURA existants). Décoratives : alt vide. */
export function Mascot({ kind, className = "" }: { kind: keyof typeof files; className?: string }) {
  const [src, w, h] = files[kind];
  return <img src={src} width={w} height={h} alt="" aria-hidden className={className} loading="lazy" decoding="async" />;
}

export function Logo({ className = "h-11 w-auto" }: { className?: string }) {
  return <img src="/brand/logo.png" width={748} height={332} alt="AURA PET SHOP" className={className} />;
}
