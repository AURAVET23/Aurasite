import { Breadcrumb } from "./Breadcrumb";

/** Gabarit des pages d'information (livraison, retours, pages légales…). */
export function InfoPage({ title, intro, draft = false, children }: { title: string; intro?: string; draft?: boolean; children: React.ReactNode }) {
  return (
    <div className="container-page max-w-3xl pb-10">
      <Breadcrumb items={[{ name: title }]} />
      <h1 className="text-3xl font-extrabold sm:text-4xl">{title}</h1>
      {intro && <p className="mt-3 text-lg leading-relaxed text-navy-700">{intro}</p>}
      {draft && process.env.NEXT_PUBLIC_LEGAL_DRAFT !== "false" && (
        <p className="mt-5 rounded-2xl bg-amber-50 p-4 text-sm font-medium text-amber-600">
          Projet de texte : à relire et à compléter (raison sociale, identifiants légaux, coordonnées) avant la mise en ligne.
        </p>
      )}
      <div className="prose-aura mt-6">{children}</div>
    </div>
  );
}
