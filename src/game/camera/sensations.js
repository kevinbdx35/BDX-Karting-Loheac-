// Ce que le sol transmet au kart, roue par roue.
//
// Un kart n'a pas de suspension : chaque irrégularité passe dans le châssis,
// le volant et le pilote. Ici le relief sous chaque roue dépend de la
// DISTANCE parcourue, pas du temps : les secousses s'accélèrent donc avec la
// vitesse, s'arrêtent à l'arrêt, et les dents d'un vibreur gardent leur pas.
// Le module ne touche pas à la physique : il nourrit le modèle 3D, la caméra
// et le son.

import { VIBREUR } from "../physics/surfaces.js";

const TAU = Math.PI * 2;

// Relief par type de sol : [hauteur (m), longueur d'onde (m)].
// Le vibreur est traité à part (dents régulières).
const RELIEF = {
  0: [0.0022, 0.55], // asphalte : grain et raccords
  2: [0.02, 0.8], // herbe : bosses molles
  3: [0.013, 0.32], // gravier : serré et sec
};
const PAS_VIBREUR = VIBREUR.pas;
const HAUTEUR_VIBREUR = VIBREUR.hauteur;

// Bruit lisse à une dimension, reproductible.
function hasard(n) {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}
function bruit(x) {
  const i = Math.floor(x);
  const f = x - i;
  const u = f * f * (3 - 2 * f);
  return (hasard(i) * (1 - u) + hasard(i + 1) * u) * 2 - 1;
}

export function creerSensations(cfg) {
  const empattement = cfg.chassis.empattement;
  const voie = cfg.chassis.voie;
  let distance = 0;
  const h = [0, 0, 0, 0]; // hauteur filtrée sous chaque roue
  const sortie = {
    pilonnement: 0, // m, vers le haut
    tangage: 0, // rad, positif = nez qui monte
    roulis: 0, // rad, positif = côté droit qui monte
    volant: 0, // rad, réaction dans le volant
    rudesse: 0, // 0 à 1 : intensité des secousses, pour le son et la caméra
    distance: 0,
  };

  return {
    mettreAJour(etat, dt) {
      const v = Math.abs(etat.vx);
      // Même distance que la physique : les dents vues, entendues et subies
      // par les pneus sont les mêmes.
      distance = etat.distance;
      sortie.distance = distance;
      // Les pneus filtrent les chocs les plus secs.
      const k = 1 - Math.exp(-dt * 70);
      // À l'arrêt, plus rien ne bouge ; tout monte progressivement.
      const allure = Math.min(1, v / 3);
      for (let r = 0; r < 4; r++) {
        const sol = etat.solRoues[r];
        // Les roues avant passent sur l'obstacle avant les roues arrière.
        const x = distance + (r < 2 ? empattement : 0);
        let cible;
        if (sol === 1) {
          cible = HAUTEUR_VIBREUR * (0.5 + 0.5 * Math.sin((x / PAS_VIBREUR) * TAU));
        } else {
          const [hauteur, onde] = RELIEF[sol] ?? RELIEF[0];
          // Chaque côté du kart roule sur son propre relief.
          cible = hauteur * bruit(x / onde + (r % 2) * 53.3);
        }
        h[r] += (cible * allure - h[r]) * k;
      }
      const avant = (h[0] + h[1]) / 2;
      const arriere = (h[2] + h[3]) / 2;
      const gauche = (h[0] + h[2]) / 2;
      const droite = (h[1] + h[3]) / 2;
      sortie.pilonnement = (avant + arriere) / 2;
      sortie.tangage = (avant - arriere) / empattement;
      sortie.roulis = (droite - gauche) / voie;
      // Le volant réagit à ce que vivent les roues avant.
      sortie.volant = ((h[1] - h[0]) / voie) * 1.6;
      const rude = Math.min(1, (Math.abs(h[0]) + Math.abs(h[1]) + Math.abs(h[2]) + Math.abs(h[3])) / 0.03);
      sortie.rudesse += (rude - sortie.rudesse) * (1 - Math.exp(-dt * 12));
      return sortie;
    },
    remettre() {
      h.fill(0);
      sortie.pilonnement = sortie.tangage = sortie.roulis = sortie.volant = sortie.rudesse = 0;
    },
    sortie,
  };
}
