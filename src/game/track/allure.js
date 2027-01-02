// Allure d'un tour lancé, estimée à partir de la courbure du tracé : sert à
// animer le plan de la page d'accueil. Ce n'est pas le moteur physique, juste
// une vitesse plausible en chaque point (ralentir avant un virage, relancer
// en sortie).

import { freinageLimite } from "../physics/kart.js";

const G = 9.81;

// Vitesse (m/s) à chaque échantillon de la piste, pour un kart `cfg`.
export function vitessesEstimees(piste, cfg) {
  const { n, pas, courbure } = piste;
  const vMax = cfg.moteur.vitesseRegimeMax;
  const lateral = cfg.pneus.adherence * G * 0.8;
  const freinage = freinageLimite(cfg) * 0.75;
  const v = new Float64Array(n);
  // Limite en virage, sur une courbure moyennée : l'axe a de petites ondulations.
  const demi = Math.max(1, Math.round(5 / pas));
  for (let i = 0; i < n; i++) {
    let c = 0;
    for (let k = -demi; k <= demi; k++) c += courbure[(i + k + n) % n];
    v[i] = Math.min(vMax, Math.sqrt(lateral / Math.max(1e-4, Math.abs(c / (2 * demi + 1)))));
  }
  // Deux tours dans chaque sens : le départ et l'arrivée se raccordent.
  for (let i = 1; i <= 2 * n; i++) {
    const a = v[(i - 1) % n];
    const pousse = Math.min(cfg.moteur.forceMax, cfg.moteur.puissance / a) / cfg.chassis.masse;
    v[i % n] = Math.min(v[i % n], Math.sqrt(a * a + 2 * pousse * pas));
  }
  for (let i = 2 * n; i > 0; i--) {
    const b = v[i % n];
    v[(i - 1) % n] = Math.min(v[(i - 1) % n], Math.sqrt(b * b + 2 * freinage * pas));
  }
  return v;
}

// Même allure en images clés : part du tour parcourue
// (`points`) à chaque part du temps écoulé (`temps`), de 0 à 1.
export function clesAllure(piste, cfg, etapes = 64) {
  const v = vitessesEstimees(piste, cfg);
  const { n, pas } = piste;
  const cumul = new Float64Array(n + 1);
  for (let i = 0; i < n; i++) cumul[i + 1] = cumul[i] + (2 * pas) / (v[i] + v[(i + 1) % n]);
  const points = [];
  const temps = [];
  for (let k = 0; k <= etapes; k++) {
    const i = Math.round((k / etapes) * n);
    points.push(+(i / n).toFixed(4));
    temps.push(+(cumul[i] / cumul[n]).toFixed(4));
  }
  return { points, temps };
}
