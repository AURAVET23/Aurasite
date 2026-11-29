import type { Metadata } from "next";
import Link from "next/link";
import { InfoPage } from "@/components/ui/InfoPage";
import { site } from "@/lib/config";
import { brands, products } from "@/lib/catalog";

export const metadata: Metadata = { title: "Qui sommes-nous", description: `AURA PET SHOP, animalerie en ligne tunisienne associée à ${site.clinic}.`, alternates: { canonical: "/a-propos/" } };

export default function Page() {
  return (
    <InfoPage title="Qui sommes-nous" intro={`AURA PET SHOP est une animalerie en ligne tunisienne, associée à ${site.clinic}.`}>
      <h2>Une animalerie, avec une clinique à côté</h2>
      <p>Nous vendons de l'alimentation, des produits d'hygiène et des accessoires pour chats et chiens. La boutique a sa propre équipe et son propre catalogue ; la clinique vétérinaire d'Hammamet nous apporte un point de retrait et un accompagnement pour la nutrition vétérinaire.</p>
      <h2>Ce que vous trouvez ici</h2>
      <ul>
        <li>{products.length} produits de {brands.filter((b) => !b.generic).length} marques, dont Royal Canin, Virbac, Josera, Beaphar et Inaba.</li>
        <li>Des fiches claires : formats, prix au kilo, conseils d'utilisation.</li>
        <li>Une disponibilité annoncée honnêtement : nous distinguons ce qui est en stock de ce qui est commandé pour vous.</li>
      </ul>
      <h2>Comment nous travaillons</h2>
      <p>Nous nous approvisionnons auprès de distributeurs établis en Tunisie. Chaque commande est confirmée par téléphone avant d'être préparée, et vous payez à la réception. Consultez nos pages <Link href="/livraison/">Livraison</Link> et <Link href="/retrait-hammamet/">Retrait à Hammamet</Link>.</p>
    </InfoPage>
  );
}
