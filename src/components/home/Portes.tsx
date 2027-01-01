"use client";
import { useEffect, useRef, type ReactNode } from "react";
import { doorsInRelief } from "@/lib/au-defilement";

/** Les deux portes côte à côte ; elles basculent et les animaux en sortent quand on défile (lib/au-defilement). */
export function Portes({ className = "", children }: { className?: string; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => doorsInRelief(box.current!), []);
  return <div ref={box} className={`portes ${className}`}>{children}</div>;
}
