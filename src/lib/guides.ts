// Guides pratiques. Deux sortes d'images, et rien d'autre :
//   - une photo d'illustration par guide (design/photos/guides → public/media/guides, tools/guides/couvertures.py),
//     qui sert de couverture et d'en-tête ; elle est annoncée comme telle dans sa légende ;
//   - les photos des produits du catalogue (identifiant AURA-xxxx, résolu à la construction) et les schémas tracés
//     en HTML à partir de données réelles (tailles lues sur les variantes du catalogue).
// La boutique et la clinique sont deux maisons distinctes : aucune photo ni mention de la clinique ici.

/** Un produit du catalogue cité dans un guide : son identifiant et ce qu'il illustre. */
export interface GuidePick { id: string; note: string }
export interface GuidePlanche { caption: string; picks: GuidePick[] }

export interface GuideSection {
  id: string;
  heading: string;
  paragraphs?: string[];
  /** Repères sans ordre : un titre court et son explication. */
  points?: { title: string; text: string }[];
  /** Étapes qui se suivent réellement : seules celles-ci sont numérotées. */
  steps?: { title: string; text: string }[];
  bullets?: string[];
  planche?: GuidePlanche;
  /** Schéma tracé en HTML : l'échelle des tailles du harnais Julius-K9 IDC (lue dans le catalogue),
   *  ou le calendrier de transition sur sept jours. */
  figure?: "tailles" | "calendrier";
  /** Remarque courte, mise en marge. */
  note?: string;
}

/** En-tête : la photo d'illustration du guide (sa couverture), décrite pour les lecteurs d'écran et légendée. */
export interface GuideHero { alt: string; caption: string }

export interface Guide {
  slug: string;
  title: string;
  excerpt: string;
  /** Chapeau : les deux ou trois phrases qui posent le sujet. */
  standfirst: string;
  image: string; // couverture dans /media/guides : <image>.webp (1200×900), -s (600×450), -c (carré 400)
  file: string; // nom du visuel associé dans la base produits (lien fiche produit → guide)
  category: string; // rayon lié
  categoryLabel: string;
  /** Sujets nutrition/santé : le guide se termine par un rappel « parlez-en à votre vétérinaire ». */
  needsVetReview: boolean;
  hero: GuideHero;
  essentials: string[];
  sections: GuideSection[];
}

/** Les deux sacs du calendrier de transition : un chiot de petite race qui passe à l'aliment adulte. */
export const TRANSITION = { from: "AURA-0318", to: "AURA-0317" };

export const guides: Guide[] = [
  {
    slug: "choisir-la-litiere-de-son-chat",
    title: "Choisir la litière de son chat",
    excerpt: "Agglomérante, absorbante ou en papier recyclé : trois familles, trois façons d'entretenir le bac. Voici comment trouver la vôtre.",
    standfirst: "Il n'existe pas de meilleure litière. Il y a celle que votre chat accepte, et celle que vous entretiendrez sans y penser. Trois questions suffisent pour la trouver.",
    image: "litiere", file: "guide-choisir-litiere.png",
    category: "chat/litieres-et-accessoires", categoryLabel: "Voir les litières",
    needsVetReview: false,
    hero: { alt: "Un chat gris et blanc assis à côté d'un bac à litière propre, une pelle posée contre le bac", caption: "Un bac propre, quelques centimètres de litière, une pelle à portée de main. Photo d'illustration." },
    essentials: [
      "Agglomérante : vous retirez les blocs chaque jour, le reste du bac reste propre.",
      "Absorbante : pas de tri quotidien, mais un changement complet à intervalle régulier.",
      "Papier recyclé : très légère et sans poussière, souvent choisie pour un chaton.",
    ],
    sections: [
      { id: "agglomerante", heading: "L'agglomérante : un petit geste chaque jour",
        paragraphs: [
          "Au contact de l'urine, les grains se soudent en blocs compacts. Vous retirez les blocs à la pelle, vous complétez le niveau, et le reste de la litière reste propre plus longtemps.",
          "C'est la famille la plus répandue du rayon. Elle convient si une minute de pelle par jour ne vous dérange pas.",
        ],
        planche: { caption: "Litières agglomérantes du rayon.", picks: [
          { id: "AURA-0321", note: "En 5 ou 10 kg, nature ou parfumée" },
          { id: "AURA-0218", note: "Bentonite blanche, en 5, 10 ou 20 L" },
          { id: "AURA-0305", note: "Bentonite, sans parfum ajouté" },
        ] } },
      { id: "absorbante", heading: "L'absorbante : on change tout, moins souvent",
        paragraphs: [
          "Ici, pas de blocs : les granulés boivent l'humidité et retiennent les odeurs. Vous retirez les selles chaque jour, puis vous remplacez tout le contenu du bac à intervalle régulier.",
          "C'est aussi l'option la plus douce pour le budget.",
        ],
        planche: { caption: "Litières absorbantes du rayon.", picks: [
          { id: "AURA-0215", note: "En 5, 10 ou 20 L" },
          { id: "AURA-0289", note: "Sépiolite, sans parfum ni additifs" },
        ] } },
      { id: "papier", heading: "Le papier recyclé : la plus légère",
        paragraphs: [
          "Des granulés de papier recyclé, très légers à porter et sans poussière. On la choisit souvent pour un chaton, ou pour un chat qui sort d'une opération. Elle se remplace entièrement, comme une absorbante.",
        ],
        planche: { caption: "La litière en papier recyclé du rayon.", picks: [
          { id: "AURA-0302", note: "Papier recyclé, sac de 12 L" },
        ] } },
      { id: "trancher", heading: "Trois questions pour trancher",
        points: [
          { title: "Que préfère votre chat ?", text: "Beaucoup de chats aiment un grain fin, proche du sable. S'il boude le bac après un changement, c'est lui qui a raison : revenez à l'ancienne litière et recommencez plus doucement." },
          { title: "Quel temps avez-vous chaque jour ?", text: "Une minute de pelle quotidienne : agglomérante. Plutôt un grand ménage de temps en temps : absorbante ou papier." },
          { title: "Qui porte le sac ?", text: "Un grand format dure longtemps, mais il faut le monter jusqu'à chez vous. Le papier recyclé et les sacs de 5 kg ou 5 L ménagent le dos." },
        ] },
      { id: "changer", heading: "Changer de litière sans le brusquer",
        steps: [
          { title: "Mélangez", text: "Versez un quart de nouvelle litière dans l'ancienne." },
          { title: "Augmentez", text: "Tous les deux ou trois jours, augmentez la part de la nouvelle." },
          { title: "Observez", text: "S'il gratte à côté ou évite le bac, revenez une étape en arrière." },
        ] },
      { id: "entretien", heading: "Un bac qui reste propre",
        bullets: [
          "Retirez les déjections tous les jours, quelle que soit la litière.",
          "Gardez quelques centimètres d'épaisseur : assez pour gratter et recouvrir.",
          "À chaque changement complet, lavez le bac à l'eau chaude et au savon doux, sans produit à l'odeur forte.",
          "Avec plusieurs chats, prévoyez un bac par chat, plus un.",
        ],
        planche: { caption: "Deux accessoires du rayon.", picks: [
          { id: "AURA-0195", note: "Pour retirer blocs et selles" },
          { id: "AURA-0061", note: "À saupoudrer sur la litière" },
        ] },
        note: "Un chat qui urine soudain hors du bac, ou bien plus souvent que d'habitude, n'a pas forcément un problème de litière. Parlez-en à votre vétérinaire." },
    ],
  },
  {
    slug: "trouver-la-bonne-taille-de-collier-et-de-harnais",
    title: "Trouver la bonne taille de collier et de harnais",
    excerpt: "Un mètre ruban, deux mesures, deux doigts d'aisance : la méthode pour commander la bonne taille du premier coup.",
    standfirst: "Une taille se lit en centimètres, pas en S, M ou L : d'une marque à l'autre, les lettres ne disent pas la même chose. Mesurez votre chien, puis comparez à la plage indiquée sur la fiche.",
    image: "collier-harnais", file: "guide-tailles-collier-harnais.png",
    category: "chien/colliers-harnais-et-laisses", categoryLabel: "Voir colliers, harnais et laisses",
    needsVetReview: false,
    hero: { alt: "Deux mains règlent la sangle d'un harnais gris sur un chien au pelage doré, dans une ruelle blanche", caption: "Une sangle bien réglée laisse passer deux doigts à plat entre elle et le corps du chien. Photo d'illustration." },
    essentials: [
      "Tour de cou : à la base du cou, là où le collier repose.",
      "Tour de poitrail : juste derrière les pattes avant, au plus large.",
      "Votre mesure doit tomber dans la plage en centimètres de la taille choisie, plutôt vers le milieu.",
    ],
    sections: [
      { id: "mesurer", heading: "Prendre les deux mesures",
        steps: [
          { title: "Préparez un mètre ruban souple", text: "À défaut, une ficelle que vous reportez ensuite sur une règle. Mesurez votre chien debout, au calme." },
          { title: "Le tour de cou", text: "Passez le ruban à la base du cou, là où un collier repose naturellement, sans serrer." },
          { title: "Le tour de poitrail", text: "Passez le ruban juste derrière les pattes avant, à l'endroit le plus large de la cage thoracique. C'est la mesure qui compte pour un harnais." },
          { title: "Les deux doigts", text: "Une fois la sangle réglée, vous devez pouvoir glisser deux doigts à plat entre elle et le corps de votre chien." },
        ] },
      { id: "lire", heading: "Lire la taille sur une fiche produit",
        paragraphs: [
          "Chaque taille annonce une plage en centimètres. Voici celles du harnais Julius-K9 IDC, telles qu'elles figurent sur sa fiche. Les plages se chevauchent : c'est voulu, pour qu'aucun chien ne tombe entre deux tailles.",
        ],
        figure: "tailles",
        planche: { caption: "Colliers et harnais du rayon.", picks: [
          { id: "AURA-0250", note: "Tailles en centimètres et en kilos" },
          { id: "AURA-0203", note: "Sangle de 1 à 3,8 cm de large" },
          { id: "AURA-0202", note: "Sangle de 1 à 3,8 cm de large" },
          { id: "AURA-0252", note: "Réglable" },
        ] },
        note: "1 cm, 1,5 cm, 2 cm : sur un collier, ce chiffre est la largeur de la sangle, pas le tour de cou. Plus elle est large, mieux elle répartit la traction." },
      { id: "entre-deux", heading: "Entre deux tailles",
        points: [
          { title: "Un chiot en croissance", text: "Prenez la taille du dessus et resserrez-la : il la remplira vite. Remesurez-le tous les mois." },
          { title: "Un chien adulte", text: "Choisissez la taille dont la plage encadre le mieux votre mesure, sans être en bout de réglage." },
          { title: "Un poil épais", text: "Mesurez sous le poil, le ruban au contact du corps, puis vérifiez les deux doigts une fois le harnais en place." },
        ] },
      { id: "collier-ou-harnais", heading: "Collier ou harnais ?",
        paragraphs: [
          "Le collier porte la médaille et suffit à un chien qui marche sans tirer. Le harnais reporte la traction sur le poitrail plutôt que sur le cou : il convient mieux à un chien qui tire, à un chiot qui découvre la laisse et aux petits gabarits.",
          "Beaucoup de maîtres gardent les deux : le collier toute la journée, le harnais pour la promenade.",
        ],
        note: "Vérifiez le réglage de temps en temps. Un chien grossit, maigrit, change de poil." },
    ],
  },
  {
    slug: "changer-d-aliment-en-7-jours",
    title: "Changer d'aliment en 7 jours",
    excerpt: "Un quart, la moitié, trois quarts, tout : le calendrier pour changer de croquettes sans bousculer la digestion.",
    standfirst: "La digestion d'un chien ou d'un chat s'habitue à ce qu'il reçoit chaque jour. Changer d'un coup, c'est risquer des selles molles ou une gamelle boudée. Sept jours suffisent pour passer de l'un à l'autre en douceur.",
    image: "transition", file: "guide-transition-alimentaire.png",
    category: "chien/alimentation/croquettes", categoryLabel: "Voir les croquettes",
    needsVetReview: true,
    hero: { alt: "Un chien assis regarde deux gamelles de croquettes posées côte à côte, l'une claire, l'autre foncée", caption: "L'ancien aliment et le nouveau. Pendant la semaine de transition, ils se mélangent dans une seule gamelle. Photo d'illustration." },
    essentials: [
      "On mélange l'ancien et le nouvel aliment dans la même gamelle, en augmentant la part du nouveau tous les deux jours.",
      "On garde les mêmes horaires de repas et de l'eau fraîche à volonté.",
      "Si les selles ramollissent, on reste un ou deux jours de plus sur l'étape en cours.",
    ],
    sections: [
      { id: "calendrier", heading: "Le calendrier, jour par jour",
        paragraphs: [
          "Deux jours par étape : un quart de nouvel aliment, puis la moitié, puis les trois quarts. Le septième jour, la gamelle ne contient plus que le nouveau.",
        ],
        figure: "calendrier" },
      { id: "quand", heading: "Quand change-t-on d'aliment ?",
        points: [
          { title: "Il grandit", text: "Un chiot de petite race passe à l'aliment adulte vers 10 mois ; un chiot de grande race, plus tard. La fiche de chaque aliment indique l'âge visé." },
          { title: "Il a été stérilisé", text: "Ses besoins en énergie baissent. Plusieurs gammes proposent une version « Sterilised »." },
          { title: "Il vieillit", text: "Les aliments pour seniors, souvent marqués 7+ ou 8+, accompagnent un rythme plus calme." },
          { title: "Votre vétérinaire le recommande", text: "Pour un aliment de la gamme vétérinaire, c'est lui qui fixe le rythme : il peut être différent de celui-ci." },
        ] },
      { id: "gestes", heading: "Les bons gestes pendant la semaine",
        bullets: [
          "Mélangez les deux aliments dans la même gamelle : séparés, il triera.",
          "Pesez la ration. La quantité conseillée change d'un aliment à l'autre : suivez le tableau du nouveau sac.",
          "Gardez les mêmes horaires de repas.",
          "Laissez toujours de l'eau fraîche.",
          "Pas de nouvelle friandise cette semaine-là : si quelque chose ne passe pas, vous saurez d'où cela vient.",
        ] },
      { id: "imprevu", heading: "Si cela ne se passe pas comme prévu",
        points: [
          { title: "Des selles molles", text: "Restez un ou deux jours de plus sur l'étape en cours avant d'avancer." },
          { title: "Il trie ou boude sa gamelle", text: "Revenez à l'étape précédente et avancez plus lentement. Un chat, surtout, demande parfois dix jours ou davantage." },
          { title: "Vomissements, diarrhée qui dure, animal abattu", text: "Arrêtez la transition et appelez votre vétérinaire." },
        ] },
    ],
  },
  {
    slug: "hygiene-dentaire-du-chien",
    title: "L'hygiène dentaire du chien",
    excerpt: "Brosser, faire mâcher, faire contrôler : trois habitudes contre le tartre et la mauvaise haleine, et une solution s'il refuse la brosse.",
    standfirst: "La plaque se dépose sur les dents chaque jour. En durcissant, elle devient du tartre, et le tartre ne part plus au brossage : il faut alors un détartrage chez le vétérinaire. Tout l'enjeu est de déloger la plaque avant.",
    image: "dentaire", file: "guide-hygiene-dentaire.png",
    category: "hygiene-et-soins/hygiene-dentaire", categoryLabel: "Voir l'hygiène dentaire",
    needsVetReview: true,
    hero: { alt: "Un chien au pelage doré, couché sur un tapis, mâche un bâtonnet tenu entre ses pattes", caption: "Un bâtonnet à mâcher complète le brossage ; il ne le remplace pas. Photo d'illustration." },
    essentials: [
      "Brosser deux à trois fois par semaine, avec un dentifrice pour animaux.",
      "Compléter avec un bâtonnet à mâcher.",
      "Faire examiner la bouche une fois par an.",
    ],
    sections: [
      { id: "brosser", heading: "Brosser : le geste qui compte le plus",
        paragraphs: [
          "Le brossage est le moyen le plus sûr de retirer la plaque. Deux à trois fois par semaine font déjà une vraie différence ; tous les jours, c'est encore mieux.",
          "N'utilisez jamais de dentifrice pour humains : il n'est pas fait pour être avalé. Un dentifrice pour animaux ne se rince pas.",
        ],
        planche: { caption: "Brosses et dentifrice du rayon.", picks: [
          { id: "AURA-0129", note: "Doigtier souple pour débuter, brosse double tête ensuite" },
          { id: "AURA-0022", note: "Enzymatique, sans fluor, saveur foie" },
        ] } },
      { id: "habituer", heading: "L'habituer en quatre étapes",
        steps: [
          { title: "Faites goûter", text: "Laissez-le lécher un peu de dentifrice sur votre doigt, plusieurs jours de suite." },
          { title: "Touchez les babines", text: "Soulevez-les quelques secondes, félicitez-le, arrêtez." },
          { title: "Passez au doigtier", text: "Frottez les dents de devant, côté extérieur, par petits cercles." },
          { title: "Allez jusqu'au fond", text: "Gagnez les molaires séance après séance. Concentrez-vous sur la face extérieure, là où le tartre se dépose le plus." },
        ],
        note: "Des séances courtes, toujours suivies d'une récompense." },
      { id: "macher", heading: "Faire mâcher : le complément",
        paragraphs: [
          "Un bâtonnet dentaire frotte les dents pendant la mastication. Il complète le brossage, il ne le remplace pas. Comptez-le dans la ration du jour.",
        ],
        planche: { caption: "Bâtonnets à mâcher du rayon.", picks: [
          { id: "AURA-0021", note: "Sachet de 7 bâtonnets" },
          { id: "AURA-0122", note: "Sachet de 10 bâtonnets" },
        ] } },
      { id: "sans-brosse", heading: "S'il refuse la brosse",
        paragraphs: [
          "Certains chiens ne l'acceptent jamais, et ce n'est pas une raison de ne rien faire. Un spray s'applique directement sur les dents, une poudre se saupoudre sur la ration, une solution se verse dans l'eau de boisson.",
        ],
        planche: { caption: "Soins sans brossage du rayon.", picks: [
          { id: "AURA-0023", note: "Spray dentaire, ou kit avec brosse" },
          { id: "AURA-N0114", note: "Dans l'eau de boisson ou sur la ration" },
        ] } },
      { id: "controler", heading: "Faire contrôler une fois par an",
        paragraphs: [
          "Demandez à votre vétérinaire de regarder la bouche à chaque visite annuelle. Entre deux visites, certains signes méritent un rendez-vous sans attendre :",
        ],
        bullets: [
          "une haleine devenue forte ;",
          "des gencives rouges ou qui saignent ;",
          "un dépôt brun sur les dents ;",
          "un chien qui mâche d'un seul côté, bave ou lâche ses croquettes.",
        ] },
    ],
  },
  {
    slug: "comprendre-la-nutrition-veterinaire",
    title: "Comprendre la nutrition vétérinaire",
    excerpt: "Des aliments formulés pour un besoin de santé précis, choisis avec un vétérinaire et réévalués dans le temps.",
    standfirst: "Un aliment vétérinaire ne se choisit pas comme des croquettes du quotidien. Il répond à un besoin de santé précis, pour une durée donnée, et c'est un vétérinaire qui le recommande après avoir examiné votre animal.",
    image: "nutrition-veterinaire", file: "guide-gamme-veterinaire-aura.png",
    category: "nutrition-veterinaire", categoryLabel: "Voir la nutrition vétérinaire",
    needsVetReview: true,
    hero: { alt: "Un chat tigré mange dans un bol blanc, à côté d'une balance de cuisine où une ration de croquettes est pesée", caption: "Un aliment vétérinaire se donne à la ration indiquée : elle se pèse. Photo d'illustration." },
    essentials: [
      "Un aliment vétérinaire répond à un besoin précis : urinaire, digestif, rénal…",
      "Il se donne sur recommandation d'un vétérinaire, pour la durée qu'il indique.",
      "L'aliment et la ration sont revus à chaque contrôle.",
    ],
    sections: [
      { id: "difference", heading: "Ce qui le distingue d'un aliment du quotidien",
        paragraphs: [
          "Sa recette est construite autour d'un objectif : une teneur réduite en phosphore pour soutenir les reins, par exemple, ou une composition très digeste pour un intestin fragile. Ce réglage est utile à l'animal qui en a besoin. Il ne l'est pas forcément pour un autre.",
          "C'est pour cela qu'il ne se choisit pas seul devant un rayon : une même gêne peut avoir plusieurs causes, et seul un examen permet de savoir laquelle.",
        ] },
      { id: "etapes", heading: "En trois étapes",
        steps: [
          { title: "Le bilan", text: "Un vétérinaire examine votre animal. Selon le cas, il complète par une analyse ou une échographie." },
          { title: "Le choix", text: "Il recommande l'aliment adapté, la ration et la durée." },
          { title: "Le suivi", text: "L'aliment et la ration sont réévalués aux contrôles suivants. Certains aliments se donnent quelques semaines, d'autres toute la vie." },
        ] },
      { id: "exemples", heading: "Quelques exemples du rayon",
        paragraphs: [
          "Ces quatre aliments illustrent le principe : un besoin, une recette. Ils ne remplacent pas un avis. Ne changez pas l'aliment d'un animal malade sans en parler à son vétérinaire.",
        ],
        planche: { caption: "Aliments de la gamme vétérinaire.", picks: [
          { id: "AURA-0329", note: "Chat : calculs urinaires de struvite" },
          { id: "AURA-0334", note: "Chien : troubles digestifs" },
          { id: "AURA-0325", note: "Chat : soutien de la fonction rénale" },
          { id: "AURA-0346", note: "Petit chien adulte : poids de forme" },
        ] } },
      { id: "maison", heading: "À la maison",
        bullets: [
          "Faites la transition au rythme indiqué par votre vétérinaire.",
          "Pesez la ration.",
          "Évitez les restes de table et les friandises non prévues : ils peuvent contrarier l'effet recherché.",
          "Laissez de l'eau fraîche à volonté.",
          "Commandez le sac suivant avant la fin du premier, pour ne pas interrompre l'alimentation.",
        ] },
    ],
  },
];

export const getGuide = (slug: string) => guides.find((g) => g.slug === slug);
export const guideForFile = (file: string) => guides.find((g) => g.file === file);

/** Chemin de la couverture : "l" 1200×900, "s" 600×450, "c" carré 400 px (vignettes). */
export const guideCover = (g: Guide, size: "l" | "s" | "c" = "l") => `/media/guides/${g.image}${size === "l" ? "" : `-${size}`}.webp`;

/** Temps de lecture, en minutes, à 200 mots par minute. */
export function readingMinutes(g: Guide): number {
  const text = [g.standfirst, ...g.essentials, ...g.sections.flatMap((s) => [
    s.heading, ...(s.paragraphs ?? []), ...(s.bullets ?? []), s.note ?? "",
    ...(s.points ?? []).flatMap((p) => [p.title, p.text]), ...(s.steps ?? []).flatMap((p) => [p.title, p.text]),
  ])].join(" ");
  return Math.max(1, Math.round(text.split(/\s+/).filter(Boolean).length / 200));
}
