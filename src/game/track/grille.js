// Grille de départ. Sans dépendance au rendu.

import { DIMENSIONS as D } from "./dimensions.js";

// Emplacement de la place `place` (0 = pole) sur la grille : position du
// centre du kart et cap. Sert à l'entraînement aujourd'hui, aux courses demain.
export function positionGrille(piste, place) {
  const s = piste.longueur - 6 - place * (D.grilleEspacement / 2);
  const d = place % 2 === 0 ? 1.7 : -1.7;
  return piste.point(s, d);
}
