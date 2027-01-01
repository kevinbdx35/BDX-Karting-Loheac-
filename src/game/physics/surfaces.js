// Effet de chaque nature de sol, indexé par SURFACE (voir track.js).
// adherence : multiplicateur du coefficient du pneu.
// roulement : résistance au roulement ajoutée à celle du kart.

export const SOLS = [
  { nom: "asphalte", adherence: 1, roulement: 0 },
  { nom: "vibreur", adherence: 0.88, roulement: 0.012 },
  { nom: "herbe", adherence: 0.45, roulement: 0.11 },
  { nom: "gravier", adherence: 0.38, roulement: 0.42 },
];
