export interface Guide {
  slug: string;
  title: string;
  excerpt: string;
  image: string; // fichier dans /media/guides
  file: string; // nom du visuel associé dans la base produits
  category: string; // rayon lié
  categoryLabel: string;
  /** Sujets nutrition/santé : à relire par la clinique avant publication (cahier des charges §24). */
  needsVetReview: boolean;
  sections: { heading: string; paragraphs?: string[]; bullets?: string[] }[];
}

export const guides: Guide[] = [
  {
    slug: "choisir-la-litiere-de-son-chat",
    title: "Choisir la litière de son chat",
    excerpt: "Agglomérante, absorbante ou végétale : les différences qui comptent pour un bac propre et sans odeur.",
    image: "guide-choisir-litiere", file: "guide-choisir-litiere.png",
    category: "chat/litieres-et-accessoires", categoryLabel: "Voir les litières",
    needsVetReview: false,
    sections: [
      { heading: "Trois familles de litière", bullets: [
        "Agglomérante : elle forme des blocs au contact de l'urine. On retire uniquement les blocs, le reste du bac reste propre plus longtemps.",
        "Absorbante : les granulés retiennent l'humidité et gardent les pattes au sec. Elle se remplace entièrement, à intervalle régulier.",
        "Végétale : légère à porter et issue de matières végétales. Un bon choix si le poids du sac compte pour vous.",
      ] },
      { heading: "Comment choisir", paragraphs: [
        "Partez des habitudes de votre chat : beaucoup de chats préfèrent un grain fin, proche du sable. Si vous changez de litière, mélangez l'ancienne et la nouvelle pendant quelques jours.",
        "Pensez aussi à votre quotidien : une litière agglomérante demande un petit geste chaque jour, une litière absorbante un changement complet plus espacé.",
      ] },
      { heading: "Entretenir le bac", bullets: [
        "Retirez les déjections tous les jours.",
        "Videz et lavez le bac à l'eau chaude et au savon doux lors de chaque changement complet.",
        "Prévoyez un bac par chat, plus un, quand vous avez plusieurs chats.",
      ] },
    ],
  },
  {
    slug: "trouver-la-bonne-taille-de-collier-et-de-harnais",
    title: "Trouver la bonne taille de collier et de harnais",
    excerpt: "Deux mesures suffisent : le tour de cou et le tour de poitrail. La méthode pas à pas.",
    image: "guide-tailles-collier-harnais", file: "guide-tailles-collier-harnais.png",
    category: "chien/colliers-harnais-et-laisses", categoryLabel: "Voir colliers, harnais et laisses",
    needsVetReview: false,
    sections: [
      { heading: "Prendre les mesures", bullets: [
        "Tour de cou : mesurez à la base du cou, là où le collier repose naturellement.",
        "Tour de poitrail : mesurez juste derrière les pattes avant, à l'endroit le plus large de la cage thoracique.",
        "Ajoutez deux doigts d'aisance : vous devez pouvoir glisser deux doigts entre la sangle et le corps de votre chien.",
      ] },
      { heading: "Lire les tailles d'une fiche produit", paragraphs: [
        "Chaque variante indique une plage en centimètres, par exemple 49–67 cm. Votre mesure doit tomber dans la plage, idéalement vers le milieu pour garder du réglage.",
        "La largeur de la sangle n'est pas le tour de poitrail : une sangle plus large répartit mieux la traction et convient aux chiens plus puissants.",
      ] },
      { heading: "Entre deux tailles", paragraphs: ["Pour un chiot en croissance, prenez la taille au-dessus et réglez-la. Pour un adulte, préférez la taille dont la plage encadre le mieux votre mesure."] },
    ],
  },
  {
    slug: "changer-d-aliment-en-7-jours",
    title: "Changer d'aliment en 7 jours",
    excerpt: "Une transition progressive évite les troubles digestifs. Le calendrier jour par jour.",
    image: "guide-transition-alimentaire", file: "guide-transition-alimentaire.png",
    category: "chien/alimentation/croquettes", categoryLabel: "Voir les croquettes",
    needsVetReview: true,
    sections: [
      { heading: "Le calendrier", bullets: [
        "Jours 1 et 2 : 25 % du nouvel aliment, 75 % de l'ancien.",
        "Jours 3 et 4 : moitié nouvel aliment, moitié ancien.",
        "Jours 5 et 6 : 75 % du nouvel aliment.",
        "Jour 7 : 100 % du nouvel aliment.",
      ] },
      { heading: "Les bons réflexes", paragraphs: [
        "Mélangez les deux aliments dans la même gamelle et gardez les mêmes horaires de repas. Laissez toujours de l'eau fraîche à disposition.",
        "Si les selles deviennent molles, restez un ou deux jours de plus sur l'étape en cours avant de continuer.",
      ] },
      { heading: "Quand demander conseil", paragraphs: ["Pour un aliment de la gamme vétérinaire ou un animal qui a un problème de santé, suivez les indications de votre vétérinaire : le rythme de transition peut être différent."] },
    ],
  },
  {
    slug: "hygiene-dentaire-du-chien",
    title: "L'hygiène dentaire du chien",
    excerpt: "Brosser, faire mâcher, faire contrôler : trois habitudes simples contre le tartre et la mauvaise haleine.",
    image: "guide-hygiene-dentaire", file: "guide-hygiene-dentaire.png",
    category: "hygiene-et-soins/hygiene-dentaire", categoryLabel: "Voir l'hygiène dentaire",
    needsVetReview: true,
    sections: [
      { heading: "Trois habitudes", bullets: [
        "Brosser : deux à trois fois par semaine, avec une brosse et un dentifrice prévus pour le chien.",
        "Faire mâcher : les friandises et bâtonnets dentaires complètent le brossage par frottement.",
        "Faire contrôler : un examen de la bouche une fois par an chez le vétérinaire.",
      ] },
      { heading: "Habituer son chien", paragraphs: ["Commencez par de courtes séances, récompensez, et augmentez la durée petit à petit. N'utilisez jamais de dentifrice pour humains."] },
    ],
  },
  {
    slug: "comprendre-la-nutrition-veterinaire",
    title: "Comprendre la nutrition vétérinaire",
    excerpt: "Des aliments formulés pour un besoin précis, choisis avec un vétérinaire et suivis dans le temps.",
    image: "guide-gamme-veterinaire-aura", file: "guide-gamme-veterinaire-aura.png",
    category: "nutrition-veterinaire", categoryLabel: "Voir la nutrition vétérinaire",
    needsVetReview: true,
    sections: [
      { heading: "En trois étapes", bullets: [
        "Bilan : un vétérinaire examine votre animal et identifie son besoin.",
        "Choix : il recommande l'aliment adapté et la durée d'utilisation.",
        "Suivi : la ration et l'aliment sont réévalués au fil des commandes.",
      ] },
      { heading: "Chez AURA PET SHOP", paragraphs: ["Nutrition vétérinaire – sous l’accompagnement d’AURA Clinique Vétérinaire Hammamet. Ces aliments s'utilisent sur recommandation d'un vétérinaire : si vous n'en avez pas encore parlé au vôtre, commencez par là."] },
    ],
  },
];

export const getGuide = (slug: string) => guides.find((g) => g.slug === slug);
export const guideForFile = (file: string) => guides.find((g) => g.file === file);
