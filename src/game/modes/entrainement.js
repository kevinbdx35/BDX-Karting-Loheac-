// Mode ENTRAÎNEMENT LIBRE : un kart seul en piste, chronométré.
// Ce module ne connaît ni le rendu ni l'interface : il fait avancer la
// simulation et signale les événements. Un futur mode course suivra le même
// contrat (avancer, recommencer, etat, chrono) avec plusieurs karts.

import { creerEtat, placer, avancer } from "../physics/kart.js";
import { creerChrono, majChrono, invaliderTour } from "../timing/chrono.js";
import { positionGrille } from "../track/grille.js";

export const PAS_PHYSIQUE = 1 / 240;
const HORS_LIMITES = 55; // au-delà de cet écart à l'axe, remise en piste d'office

export function creerEntrainement(piste, cfg, { surEvenement = () => {} } = {}) {
  const etat = creerEtat();
  let chrono = creerChrono(piste);
  let reliquat = 0;
  let contresens = 0;

  function auDepart() {
    const p = positionGrille(piste, 0);
    const loc = piste.localiser(p.x, p.z, -1);
    placer(etat, piste, loc.s, loc.d);
  }

  const session = {
    etat,
    get chrono() {
      return chrono;
    },
    duree: 0,
    aContresens: false,

    recommencer() {
      chrono = creerChrono(piste);
      reliquat = 0;
      contresens = 0;
      session.duree = 0;
      session.aContresens = false;
      auDepart();
    },

    // Repose le kart à l'arrêt au milieu de la piste, là où il se trouve.
    remettreEnPiste() {
      placer(etat, piste, etat.s, 0);
      invaliderTour(chrono);
      surEvenement({ type: "remise" });
    },

    // Avance la simulation du temps écoulé, par pas fixes.
    avancer(dt, commandes) {
      reliquat += Math.min(dt, 0.1);
      while (reliquat >= PAS_PHYSIQUE) {
        reliquat -= PAS_PHYSIQUE;
        avancer(etat, commandes, cfg, piste, PAS_PHYSIQUE);
        const evenement = majChrono(chrono, etat.s, PAS_PHYSIQUE);
        if (evenement) surEvenement(evenement);
        session.duree += PAS_PHYSIQUE;

        const i = etat.indice;
        const aligne = Math.cos(etat.cap) * piste.tx[i] + Math.sin(etat.cap) * piste.tz[i];
        contresens = aligne < -0.4 && etat.vx > 2 ? contresens + PAS_PHYSIQUE : 0;
        session.aContresens = contresens > 1.2;
        if (Math.abs(etat.d) > HORS_LIMITES) session.remettreEnPiste();
      }
    },
  };
  session.recommencer();
  return session;
}
