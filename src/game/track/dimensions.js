// Dimensions de la piste. Tout ce qui n'est pas une donnée géographique
// (OpenStreetMap) est une ESTIMATION, signalée comme telle : aucune de ces
// valeurs n'est une cote officielle du circuit.

export const DIMENSIONS = {
  // Pas d'échantillonnage de l'axe, en mètres.
  pas: 1,
  // Lissage de l'axe OSM (passes d'un noyau 1-2-1 sur des points espacés de 1 m).
  passesLissage: 12,

  // Largeur de l'asphalte, mesurée sur l'orthophoto IGN (20 cm par pixel).
  largeur: 8,
  // La ligne droite de départ est plus large (grille peinte sur deux files).
  largeurDepart: 10,
  // Étendue de la partie large, en mètres par rapport à la ligne de départ.
  departDe: -100,
  departA: 32,
  transitionLargeur: 15,

  // Vibreurs : posés à la corde des virages et en sortie, côté extérieur.
  vibreurLargeur: 0.9,
  vibreurHauteur: 0.025,
  // Un virage commence sous ce rayon (m).
  vibreurRayon: 42,
  vibreurAvant: 4,
  vibreurSortie: 14,

  // Dégagement en herbe entre l'asphalte et la barrière extérieure.
  degagement: 6,
  // Une barrière n'est posée que sur le pourtour : là où aucune autre portion
  // de piste ne se trouve à moins de cette distance.
  barrierePortee: 45,
  barriereHauteur: 0.75,

  // Grille de départ.
  grillePlaces: 12,
  grilleEspacement: 5,

  // Hauteur des bâtiments : inconnue, fixée pour le décor.
  hauteurBatiment: 4.2,
};

// Tableau affiché dans la vue de contrôle.
export const ORIGINE_DES_COTES = [
  { nom: "Tracé de l'axe", valeur: "110 points", origine: "OpenStreetMap" },
  { nom: "Sens de circulation", valeur: "horaire", origine: "OpenStreetMap (sens unique)" },
  { nom: "Largeur de piste", valeur: `${DIMENSIONS.largeur} m`, origine: "estimation sur orthophoto IGN, à 0,5 m près" },
  { nom: "Largeur de la ligne droite de départ", valeur: `${DIMENSIONS.largeurDepart} m`, origine: "estimation sur orthophoto IGN, à 0,5 m près" },
  { nom: "Position de la ligne de départ", valeur: "avant de la grille peinte", origine: "relevé sur orthophoto IGN, à 1 m près" },
  { nom: "Vibreurs", valeur: `${DIMENSIONS.vibreurLargeur} m de large`, origine: "estimation, placement par règle (corde et sortie)" },
  { nom: "Dégagements", valeur: `${DIMENSIONS.degagement} m`, origine: "estimation" },
  { nom: "Barrières", valeur: "pourtour uniquement", origine: "estimation, placement par règle" },
  { nom: "Bâtiments", valeur: `emprises réelles, hauteur ${DIMENSIONS.hauteurBatiment} m`, origine: "OpenStreetMap, hauteur estimée" },
  { nom: "Relief", valeur: "piste plane", origine: "non modélisé" },
];
