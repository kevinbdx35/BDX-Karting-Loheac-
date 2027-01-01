// Pilote automatique rudimentaire, réservé aux tests : il suit l'axe de la
// piste et freine avant les virages. Il conduit par les mêmes commandes que
// le joueur (direction, gaz, frein). Ce n'est pas l'IA du jeu.

import { braquageMaxA } from "../../src/game/physics/kart.js";

const G = 9.81;

// Vitesse cible en chaque échantillon : limite d'adhérence en virage, puis
// propagation vers l'arrière de la distance de freinage.
export function profilDeVitesse(piste, cfg, { marge = 0.72, freinage = 3 } = {}) {
  const { n, pas, courbure } = piste;
  const aLat = cfg.pneus.adherence * G * marge;
  const v = new Float64Array(n);
  for (let i = 0; i < n; i++) v[i] = Math.min(cfg.moteur.vitesseRegimeMax, Math.sqrt(aLat / Math.max(Math.abs(courbure[i]), 1e-4)));
  for (let tour = 0; tour < 2; tour++) {
    for (let i = n - 1; i >= 0; i--) {
      const suivant = v[(i + 1) % n];
      v[i] = Math.min(v[i], Math.sqrt(suivant * suivant + 2 * freinage * pas));
    }
  }
  return v;
}

export function creerPilote(piste, cfg, options) {
  const profil = profilDeVitesse(piste, cfg, options);
  const commandes = { direction: 0, gaz: 0, frein: 0 };
  return function piloter(e) {
    const v = Math.max(e.vx, 0);
    const visee = 3 + 0.3 * v;
    const cible = piste.point(e.s + visee, 0);
    const dx = cible.x - e.x;
    const dz = cible.z - e.z;
    const c = Math.cos(e.cap);
    const s = Math.sin(e.cap);
    const avant = dx * c + dz * s;
    const droite = -dx * s + dz * c;
    const angle = Math.atan2(droite, avant);
    const braquage = Math.atan((2 * cfg.chassis.empattement * Math.sin(angle)) / Math.max(1, Math.hypot(dx, dz)));
    commandes.direction = Math.max(-1, Math.min(1, braquage / braquageMaxA(cfg, v)));
    const consigne = profil[Math.round(piste.boucler(e.s + 2 + 0.25 * v) / piste.pas) % piste.n];
    if (v > consigne + 0.8) {
      commandes.gaz = 0;
      commandes.frein = Math.min(1, (v - consigne) / 3);
    } else {
      commandes.frein = 0;
      commandes.gaz = v < consigne - 0.3 ? 1 : 0.35;
    }
    return commandes;
  };
}
