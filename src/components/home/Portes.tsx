"use client";
import { useEffect, useRef, type ReactNode } from "react";
import { petDoors } from "@/lib/au-defilement";

/** Les deux portes côte à côte : les animaux y rentrent quand on descend, en sortent quand on remonte (lib/au-defilement). */
export function Portes({ className = "", children }: { className?: string; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => petDoors(box.current!), []);
  return <div ref={box} className={`portes ${className}`}>{children}</div>;
}
