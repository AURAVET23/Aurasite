import { Breadcrumb } from "./Breadcrumb";

/** Gabarit des pages d'information (livraison, retours, pages légales…). */
export function InfoPage({ title, intro, children }: { title: string; intro?: string; children: React.ReactNode }) {
  return (
    <div className="container-page max-w-3xl pb-10">
      <Breadcrumb items={[{ name: title }]} />
      <h1 className="text-3xl font-extrabold sm:text-4xl">{title}</h1>
      {intro && <p className="mt-3 text-lg leading-relaxed text-navy-700">{intro}</p>}
      <div className="prose-aura mt-6">{children}</div>
    </div>
  );
}
