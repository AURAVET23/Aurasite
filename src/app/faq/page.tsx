import type { Metadata } from "next";
import { Breadcrumb } from "@/components/ui/Breadcrumb";

export const metadata: Metadata = { title: "Questions fréquentes", description: "Commande, paiement à la livraison, frais de livraison, retrait à la clinique vétérinaire AURA, disponibilité des produits : les réponses à vos questions.", alternates: { canonical: "/faq/" } };

const faq: [string, string][] = [
  ["Faut-il créer un compte pour commander ?", "Non. Vous pouvez commander avec votre nom, votre téléphone et votre adresse. Le compte sert à retrouver vos commandes, vos adresses et le profil de votre animal."],
  ["Comment se passe le paiement ?", "Vous payez en espèces à la réception du colis, ou sur place si vous retirez votre commande à la clinique vétérinaire AURA. Aucun paiement en ligne n'est demandé."],
  ["Combien coûte la livraison ?", "9 DT jusqu'à 5 kg, 10,700 DT de 5 à 20 kg et 16,050 DT de 20 à 50 kg. Pour un article volumineux (arbre à chat, cage, couchage, litière), nous vous confirmons les frais par téléphone avant l'envoi. Le retrait à la clinique vétérinaire AURA est gratuit."],
  ["Livrez-vous dans toute la Tunisie ?", "Oui, dans les 24 gouvernorats. Vous pouvez aussi retirer gratuitement votre commande à la clinique vétérinaire AURA, à Hammamet."],
  ["Que veut dire « disponible sur commande » ?", "L'article n'est pas dans notre stock à Hammamet : nous le commandons pour vous auprès de notre fournisseur. Nous confirmons sa disponibilité et le délai par téléphone avant que la commande ne soit définitive."],
  ["Pourquoi m'appelez-vous après ma commande ?", "Pour confirmer avec vous les articles, l'adresse, le délai et, pour les colis lourds, les frais de livraison. Une commande n'est préparée qu'après cette confirmation."],
  ["Puis-je commander un aliment de la gamme vétérinaire ?", "Oui. Ces aliments s'utilisent sur recommandation d'un vétérinaire : demandez d'abord son avis au vôtre. Nous vous appelons pour confirmer la commande avant de la préparer."],
  ["Comment suivre ma commande ?", "Avec le numéro reçu à la confirmation et votre téléphone, sur la page « Suivre ma commande ». Si vous avez un compte, le suivi est aussi dans vos notifications."],
  ["Puis-je modifier ou annuler ma commande ?", "Oui, tant qu'elle n'a pas été expédiée : dites-le-nous lors de l'appel de confirmation ou contactez-nous avec votre numéro de commande."],
  ["Les prix affichés sont-ils définitifs ?", "Les prix sont en dinars tunisiens, toutes taxes comprises. Le prix facturé est celui confirmé avec vous au téléphone ; il correspond au prix affiché, sauf erreur manifeste que nous vous signalons."],
];

export default function Page() {
  const jsonLd = { "@context": "https://schema.org", "@type": "FAQPage", mainEntity: faq.map(([q, a]) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a } })) };
  return (
    <div className="container-page max-w-3xl pb-10">
      <Breadcrumb items={[{ name: "Questions fréquentes" }]} />
      <h1 className="text-3xl font-extrabold sm:text-4xl">Questions fréquentes</h1>
      <div className="stagger mt-6 space-y-3">
        {faq.map(([q, a]) => (
          <details key={q} className="group rounded-[var(--radius-card)] bg-white px-5 shadow-[var(--shadow-card)]">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-4 py-4 font-display text-[1.0625rem] font-bold [&::-webkit-details-marker]:hidden">
              {q}
              <span aria-hidden className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-navy-50 text-lg leading-none transition-transform group-open:rotate-45">+</span>
            </summary>
            <p className="pb-5 leading-relaxed text-navy-700">{a}</p>
          </details>
        ))}
      </div>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
    </div>
  );
}
