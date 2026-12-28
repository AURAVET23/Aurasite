"use client";
import { basePath } from "@/lib/config";

/** Dernier recours, quand l'habillage du site lui-même ne s'affiche pas : page autonome, sans dépendance. */
export default function GlobalError({ reset }: { error: Error; reset: () => void }) {
  return (
    <html lang="fr">
      <body style={{ margin: 0, fontFamily: "system-ui, sans-serif", background: "#FFF9F3", color: "#0F2A4D" }}>
        <main style={{ maxWidth: "32rem", margin: "0 auto", padding: "4rem 1.25rem", textAlign: "center" }}>
          <h1 style={{ fontSize: "1.75rem", margin: 0 }}>Le site n'a pas pu s'afficher</h1>
          <p style={{ marginTop: "0.75rem", lineHeight: 1.6 }}>Un problème est survenu de notre côté. Votre panier est conservé. Rechargez la page ; si le problème continue, revenez dans quelques minutes.</p>
          <p style={{ marginTop: "1.5rem", display: "flex", gap: "0.75rem", justifyContent: "center", flexWrap: "wrap" }}>
            <button type="button" onClick={() => reset()} style={{ padding: "0.75rem 1.25rem", borderRadius: "999px", border: 0, background: "#0F2A4D", color: "#fff", fontWeight: 700, fontSize: "1rem", cursor: "pointer" }}>Recharger la page</button>
            <a href={basePath + "/"} style={{ padding: "0.75rem 1.25rem", borderRadius: "999px", border: "2px solid #0F2A4D", color: "#0F2A4D", fontWeight: 700, textDecoration: "none" }}>Retour à l'accueil</a>
          </p>
        </main>
      </body>
    </html>
  );
}
