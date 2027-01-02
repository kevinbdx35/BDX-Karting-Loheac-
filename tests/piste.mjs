// Vérifie la géométrie de la piste : fidélité au tracé OSM, continuité,
// sens horaire, absence de chevauchement, localisation.

import { LOHEAC } from "../src/game/track/data/loheac.js";
import { construirePiste, longueurFermee, SURFACE } from "../src/game/track/track.js";
import { courbeAllure, vitessesEstimees } from "../src/game/track/allure.js";
import { DECOUVERTE } from "../src/game/config/karts/decouverte.js";
import { verifier, bilan } from "./helpers/verif.mjs";

console.log("Piste");
const piste = construirePiste(LOHEAC);
const { n, pas, longueur, x, z, tx, tz, courbure, demiLargeur } = piste;

const longueurOsm = longueurFermee(LOHEAC.axe);
console.log(`  longueur OSM ${longueurOsm.toFixed(1)} m, longueur du jeu ${longueur.toFixed(1)} m, ${n} échantillons`);
verifier(Math.abs(longueur - longueurOsm) / longueurOsm < 0.015, "longueur à moins de 1,5 % du tracé OSM");

// Écart entre les points OSM d'origine et l'axe lissé du jeu.
let ecartMax = 0;
let ecartSomme = 0;
for (const p of LOHEAC.axe) {
  const e = Math.sqrt(piste.plusProche(p[0], p[1]).d2);
  ecartMax = Math.max(ecartMax, e);
  ecartSomme += e;
}
console.log(`  écart aux points OSM : moyen ${(ecartSomme / LOHEAC.axe.length).toFixed(2)} m, maximal ${ecartMax.toFixed(2)} m`);
verifier(ecartMax < 2.5, "aucun point OSM à plus de 2,5 m de l'axe du jeu");

let pasMin = Infinity;
let pasMax = 0;
for (let i = 0; i < n; i++) {
  const j = (i + 1) % n;
  const l = Math.hypot(x[j] - x[i], z[j] - z[i]);
  pasMin = Math.min(pasMin, l);
  pasMax = Math.max(pasMax, l);
}
verifier(pasMax < pas * 1.05 && pasMin > pas * 0.9, `piste continue et fermée (pas de ${pasMin.toFixed(3)} à ${pasMax.toFixed(3)} m)`);

let rotation = 0;
let rayonMin = Infinity;
for (let i = 0; i < n; i++) {
  rotation += courbure[i] * pas;
  if (Math.abs(courbure[i]) > 1e-6) rayonMin = Math.min(rayonMin, 1 / Math.abs(courbure[i]));
}
verifier(Math.abs(rotation - 2 * Math.PI) < 0.05, `sens horaire : un tour complet à droite (${(rotation / Math.PI).toFixed(2)} pi)`);
console.log(`  rayon minimal de l'axe : ${rayonMin.toFixed(1)} m`);
verifier(rayonMin > 5, "aucun rayon d'axe inférieur à 5 m");

const ecartDepart = Math.hypot(x[0] - LOHEAC.ligneDepart[0], z[0] - LOHEAC.ligneDepart[1]);
verifier(ecartDepart < 1.5, `ligne de départ à ${ecartDepart.toFixed(2)} m du relevé`);
verifier(tz[0] < -0.9, "départ orienté vers le nord");
verifier(Math.abs(demiLargeur[0] * 2 - 10) < 0.01 && Math.abs(demiLargeur[Math.round(n / 2)] * 2 - 8) < 0.01, "largeurs : 10 m au départ, 8 m ailleurs");

// Deux portions distinctes ne doivent pas se chevaucher.
let margeMin = Infinity;
let ouMarge = 0;
for (let i = 0; i < n; i++) {
  for (let j = i + 1; j < n; j++) {
    const ds = Math.min(j - i, n - (j - i)) * pas;
    if (ds < 40) continue;
    const e = Math.hypot(x[j] - x[i], z[j] - z[i]) - demiLargeur[i] - demiLargeur[j];
    if (e < margeMin) {
      margeMin = e;
      ouMarge = i;
    }
  }
}
console.log(`  plus petit intervalle entre deux portions : ${margeMin.toFixed(2)} m (vers s = ${(ouMarge * pas).toFixed(0)} m)`);
verifier(margeMin > 0, "aucun chevauchement entre deux portions de piste");

// Aller-retour (s, d) vers (x, z) puis localisation.
let erreurMax = 0;
for (let k = 0; k < 400; k++) {
  const s = (k * 37.77) % longueur;
  const d = ((k % 7) - 3) * 1.1;
  const p = piste.point(s, d);
  const loc = piste.localiser(p.x, p.z, -1);
  erreurMax = Math.max(erreurMax, Math.abs(piste.ecart(s, loc.s)), Math.abs(loc.d - d));
}
verifier(erreurMax < 0.35, `localisation exacte à ${erreurMax.toFixed(2)} m près`);

// Surfaces.
const milieu = piste.point(300, 0);
const l0 = piste.localiser(milieu.x, milieu.z);
verifier(piste.surface(l0.i, l0.d, milieu.x, milieu.z) === SURFACE.ASPHALTE, "l'axe est en asphalte");
let vib = 0;
let bar = 0;
for (let i = 0; i < n; i++) {
  vib += piste.vibreurD[i] + piste.vibreurG[i];
  bar += (piste.barriere[0][i] < Infinity ? 1 : 0) + (piste.barriere[1][i] < Infinity ? 1 : 0);
}
console.log(`  vibreurs : ${(vib * pas).toFixed(0)} m, barrières : ${(bar * pas).toFixed(0)} m`);
verifier(vib > 100 && bar > 300, "vibreurs et barrières présents");
const iVib = piste.vibreurD.indexOf(1);
const pv = piste.point(iVib * pas, demiLargeur[iVib] + 0.4);
const lv = piste.localiser(pv.x, pv.z);
verifier(piste.surface(lv.i, lv.d, pv.x, pv.z) === SURFACE.VIBREUR, "un vibreur est reconnu comme tel");

// Allure du plan animé de l'accueil.
const allure = vitessesEstimees(piste, DECOUVERTE);
console.log(`  allure estimée : ${(Math.min(...allure) * 3.6).toFixed(0)} à ${(Math.max(...allure) * 3.6).toFixed(0)} km/h`);
verifier(allure.every((v) => v > 3 && v <= DECOUVERTE.moteur.vitesseRegimeMax), "allure estimée plausible en tout point");
const arrets = courbeAllure(piste, DECOUVERTE).slice(7, -1).split(", ").map((a) => a.split(" ").map(parseFloat));
verifier(
  arrets[0].join() === "0,0" && arrets.at(-1).join() === "1,100" && arrets.every((a, i) => !i || (a[0] > arrets[i - 1][0] && a[1] > arrets[i - 1][1])),
  "la courbe d'allure boucle un tour sans jamais reculer",
);

bilan("Piste");
