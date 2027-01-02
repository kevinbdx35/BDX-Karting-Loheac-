// Kart DÉCOUVERTE : kart de location 4 temps, stable et tolérant.
//
// Toute l'identité de conduite du kart est ici. Le moteur physique
// (src/game/physics/kart.js) ne contient aucune valeur propre à une catégorie.
// Les valeurs sont des ordres de grandeur réalistes, pas des données
// constructeur. Unités SI (m, kg, s, N, W, rad).

export const DECOUVERTE = {
  id: "decouverte",
  nom: "Découverte",
  accroche: "Kart de location 4 temps. Stable, progressif, idéal pour apprendre le tracé.",
  fiche: { puissance: "9 ch", masse: "230 kg avec pilote", pointe: "65 km/h" },

  chassis: {
    masse: 230, // kart + pilote
    empattement: 1.05,
    avantCG: 0.6, // distance du centre de gravité à l'essieu avant
    hauteurCG: 0.26,
    voie: 1.15,
    inertie: 42, // moment d'inertie en lacet (kg.m²)
    // Part du transfert de charge latéral reprise par le train avant.
    roulisAvant: 0.45,
    longueur: 1.95,
    largeur: 1.4, // pare-chocs compris, sert aux contacts avec les barrières
  },

  moteur: {
    puissance: 6600, // 9 ch
    forceMax: 620, // poussée maximale à bas régime (embrayage centrifuge)
    vitesseRegimeMax: 19, // vitesse au régime maximal, fixée par la démultiplication
    freinMoteur: 170,
    regimeRalenti: 1600,
    regimeEmbrayage: 2500,
    regimeMax: 5600,
  },

  // Un seul disque, sur l'essieu arrière. Aucune valeur constructeur : les
  // réglages placent la limite des pneus vers les trois quarts de la course.
  freins: {
    // Effort au sol, pédale à fond (N) : environ 1,3 fois ce que les pneus
    // tiennent en ligne. Le frein peut donc bloquer l'essieu, comme en vrai.
    forceMax: 1450,
    repartitionAvant: 0, // frein sur l'essieu arrière uniquement
    courseMorte: 0.05, // jeu en début de course
    progressivite: 1.5, // 1 : effort proportionnel à la course ; plus : début plus doux
    reponse: 0.05, // retard du circuit et des plaquettes (s)
    // Ce que le pied obtient au clavier ou au doigt : un appui tenu s'arrête
    // juste avant le blocage en ligne droite sèche. Ce n'est pas un antiblocage :
    // en virage ou dans l'herbe, le même appui dépasse la limite.
    appuiFerme: 0.72,
    // Le pied allège en virage, selon l'appui latéral que ressent le pilote ou
    // le volant qu'il tourne. Au plus : 79 % de l'effort ferme, ce que l'ellipse
    // de friction laisse à un pneu qui tient déjà 62 % de sa limite de côté,
    // soit 6,8 m/s² ; on y arrive un peu avant, à 6.
    appuiVirage: 0.62,
    appuiLateral: 6,
    // Aide à la conduite, au clavier et au tactile seulement : le joueur ne sent
    // pas l'arrière partir, alors le pied simulé allège pour lui quand le kart
    // pivote plus que le volant et la trajectoire ne l'expliquent (deux roues
    // dans l'herbe). Bloquer les roues reste possible : flèche bas et Espace.
    // Réglages de jeu, pas des mesures. La physique des pneus n'en sait rien.
    appuiPivot: 0.2, // pied presque levé
    // L'aide agit peu à peu entre ces deux vitesses (rad/s) : en tout ou rien,
    // elle faisait pulser le frein dans un virage sain.
    pivotDebut: 0.12,
    pivotFin: 0.4,
  },

  pneus: {
    adherence: 1.12, // coefficient d'adhérence sur asphalte sec
    // Adhérence de l'avant par rapport à l'arrière. Sous 1 : le kart élargit
    // sa trajectoire (sous-vire) avant de décrocher de l'arrière.
    equilibreAvant: 0.94,
    raideur: 9, // pente de la courbe de dérive
    forme: 1.35, // > 1 : l'adhérence retombe après le pic (glisse)
    // Baisse d'adhérence d'un pneu quand sa charge double (0 : aucune).
    sensibiliteCharge: 0.08,
    // Distance de roulage pour que le pneu réponde (m).
    relaxation: 0.3,
    // Glissement en long. Le pic d'adhérence tombe vers 13 % de glissement
    // (mesures publiées : 5 à 20 %) ; roues bloquées, il en reste 78 % sur sol
    // sec (hypothèse : la valeur dépend du pneu et du revêtement).
    raideurLong: 13,
    formeLong: 1.5,
    // Glissement (sans unité, glissement x raideur) où la gomme commence à
    // glisser franchement : le pic d'adhérence, tan(pi / 2 / formeLong).
    decollement: 1.73,
  },

  // Essieu arrière rigide, sans différentiel : il s'oppose à la rotation tant
  // que la roue arrière intérieure porte. Elle se déleste au braquage et avec
  // l'appui latéral.
  essieu: {
    rayon: 0.14, // m, roues arrière
    inertie: 0.13, // kg.m², roues, arbre, disque et couronne (estimation, sans le moteur)
    couple: 0.4, // part du frottement des roues arrière qui s'oppose à la rotation
    glissement: 0.05, // écart de vitesse relatif entre les roues à partir duquel elles frottent à plein
    levee: 0.8, // part de la charge de la roue arrière intérieure soulevée volant en butée
    pousseeExterieure: 0.5, // part de la poussée qui suit la roue la plus chargée
  },

  direction: {
    braquageMax: 0.44, // aux roues, à l'arrêt
    vitesse: 2.0, // rad/s en braquant
    retour: 3.0, // rad/s en relâchant
    // À haute vitesse le braquage utile est limité à ce multiple de
    // l'adhérence disponible. Proche de 1 : direction tolérante.
    margeAdherence: 1.12,
    // Rappel de direction : quand l'arrière glisse, la chasse ramène les
    // roues avant dans le sens de la glissade (0 : aucun, 1 : complet). Plus
    // la plage est haute, plus le kart pivote avant de se reprendre ; au-delà
    // de 0,12 à 0,30 il part en tête-à-queue au freinage appuyé.
    stabilite: 1,
    stabiliteDebut: 0.1, // glissade de l'arrière (rad) où le rappel commence
    stabiliteFin: 0.25, // et où il est complet
  },

  // Son du moteur : deux enregistrements fondus l'un dans l'autre selon le
  // régime. Chacun est joué plus ou moins vite autour du régime auquel il a
  // été enregistré. Bas régime : un vrai kart 4 temps au ralenti. Haut
  // régime : un monocylindre 4 temps en charge (faute de kart enregistré
  // à haut régime sous licence libre).
  son: {
    couches: [
      { fichier: "kart-ralenti", regime: 1430 },
      { fichier: "moteur-4t", regime: 3120 },
    ],
    fondu: [2000, 3300],
    volume: 0.5,
  },

  aero: { scx: 0.62 },
  roulement: 0.028,

  // Vue cockpit : position de l'œil du pilote dans le repère du kart
  // (x vers l'avant depuis le centre de gravité, y hauteur, z vers la droite).
  camera: { oeil: [-0.42, 0.8, 0], champ: 72 },
};
