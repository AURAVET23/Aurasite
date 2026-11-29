import { splitPrice } from "@/lib/format";

/** Prix en dinars : partie entière forte, millimes atténués (lisibilité des prix tunisiens). */
export function Price({ value, className = "", size = "md" }: { value: number; className?: string; size?: "sm" | "md" | "lg" | "xl" }) {
  const { int, dec } = splitPrice(value);
  const sizes = { sm: "text-sm", md: "text-lg", lg: "text-2xl", xl: "text-[2rem]" } as const;
  return (
    <span className={`font-display font-extrabold tabular-nums tracking-tight text-navy-900 ${sizes[size]} ${className}`}>
      {int}
      <span className="text-[0.62em] font-bold">,{dec}</span>
      <span className="ml-1 text-[0.62em] font-bold">DT</span>
    </span>
  );
}

export function PriceRange({ min, max, size = "md" }: { min: number; max: number; size?: "sm" | "md" | "lg" | "xl" }) {
  return (
    <span className="inline-flex flex-wrap items-baseline gap-x-1.5">
      {max > min && <span className="text-xs font-medium text-navy-500">À partir de</span>}
      <Price value={min} size={size} />
    </span>
  );
}
