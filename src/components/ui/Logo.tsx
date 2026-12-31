/* eslint-disable @next/next/no-img-element */
import { asset } from "@/lib/config";

export function Logo({ className = "h-11 w-auto" }: { className?: string }) {
  return <img src={asset("/brand/logo.png")} width={748} height={332} alt="AURA PET SHOP" className={className} />;
}
