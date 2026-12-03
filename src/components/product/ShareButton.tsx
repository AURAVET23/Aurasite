"use client";
import { useEffect, useState } from "react";
import { Check, Share2 } from "lucide-react";
import { track } from "@/lib/analytics";

/** Partage la fiche produit : feuille de partage du téléphone quand elle existe, sinon copie du lien.
 *  Si le navigateur refuse la copie, le lien s'affiche pour être copié à la main. */
export function ShareButton({ title }: { title: string }) {
  const [state, setState] = useState<"idle" | "copied" | "manual">("idle");
  const [url, setUrl] = useState("");
  useEffect(() => { if (state !== "copied") return; const t = setTimeout(() => setState("idle"), 2500); return () => clearTimeout(t); }, [state]);

  async function share() {
    const link = window.location.href.split("#")[0];
    setUrl(link);
    track("share", { item: title });
    if (navigator.share) {
      try { await navigator.share({ title, url: link }); } catch { /* partage refermé par le visiteur */ }
      return;
    }
    try { await navigator.clipboard.writeText(link); setState("copied"); }
    catch { setState("manual"); }
  }

  return (
    <div>
      <button type="button" className="btn btn-ghost btn-sm -ml-3" onClick={share}>
        {state === "copied" ? <Check size={16} className="text-leaf-600" aria-hidden /> : <Share2 size={16} aria-hidden />}
        <span aria-live="polite">{state === "copied" ? "Lien copié" : "Partager ce produit"}</span>
      </button>
      {state === "manual" && (
        <div className="mt-2">
          <label className="field-label" htmlFor="share-link">Copiez ce lien pour le partager</label>
          <input id="share-link" className="field" readOnly value={url} onFocus={(e) => e.currentTarget.select()} />
        </div>
      )}
    </div>
  );
}
