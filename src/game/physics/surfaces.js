// Effet de chaque nature de sol, indexé par SURFACE (voir track.js).
// adherence : multiplicateur du coefficient du pneu.
// roulement : résistance au roulement ajoutée à celle du kart.

// Vibreurs : dents régulières. pas et hauteur sont des estimations (aucun
// relevé du circuit) ; delestage règle la part de charge que les dents font
// osciller sous la roue, par m/s de vitesse, plafonnée à delestageMax.
export const VIBREUR = { pas: 0.42, hauteur: 0.011, delestage: 0.05, delestageMax: 0.7 };

export const SOLS = [
  { nom: "asphalte", adherence: 1, roulement: 0 },
  { nom: "vibreur", adherence: 0.88, roulement: 0.012 },
  { nom: "herbe", adherence: 0.45, roulement: 0.11 },
  { nom: "gravier", adherence: 0.38, roulement: 0.42 },
];
