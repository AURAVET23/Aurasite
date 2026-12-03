"use client";
import { useEffect, useState } from "react";

// Premier affichage : la page est déjà là, rien à animer (et rien qui retarde son apparition).
// Ensuite, chaque changement de page arrive en fondu.
let firstPaint = true;

export default function Template({ children }: { children: React.ReactNode }) {
  const [enter] = useState(() => !firstPaint);
  useEffect(() => { firstPaint = false; }, []);
  return <div className={enter ? "page-enter" : undefined}>{children}</div>;
}
