// Test d'ensemble : un pilote automatique boucle des tours sur la piste
// réelle avec la physique et le chronométrage du jeu.

import { LOHEAC } from "../src/game/track/data/loheac.js";
import { construirePiste } from "../src/game/track/track.js";
import { DECOUVERTE as cfg } from "../src/game/config/karts/decouverte.js";
import { creerEtat, placer, avancer } from "../src/game/physics/kart.js";
import { creerChrono, majChrono, formaterTemps } from "../src/game/timing/chrono.js";
import { creerPilote } from "./helpers/pilote.mjs";
import { verifier, bilan } from "./helpers/verif.mjs";

console.log("Tours complets au pilote automatique");
const DT = 1 / 240;
const piste = construirePiste(LOHEAC);

function session(duree) {
  const e = placer(creerEtat(), piste, piste.longueur - 12, 1.5);
  const chrono = creerChrono(piste);
  const piloter = creerPilote(piste, cfg);
  const bilanSession = { temps: [], horsPiste: 0, pas: 0, chocMax: 0, ecartMax: 0, vMax: 0, invalides: 0 };
  for (let t = 0; t < duree; t += DT) {
    avancer(e, piloter(e), cfg, piste, DT);
    const ev = majChrono(chrono, e.s, DT);
    if (ev?.type === "tour") bilanSession.temps.push(ev.temps);
    if (ev?.type === "tour-invalide") bilanSession.invalides++;
    bilanSession.pas++;
    if (e.horsPiste) bilanSession.horsPiste++;
    bilanSession.chocMax = Math.max(bilanSession.chocMax, e.choc);
    bilanSession.ecartMax = Math.max(bilanSession.ecartMax, Math.abs(e.d) - piste.demiLargeur[e.indice]);
    bilanSession.vMax = Math.max(bilanSession.vMax, e.vx);
  }
  return { bilanSession, chrono, e };
}

const { bilanSession: b, chrono } = session(330);
console.log(`  tours : ${b.temps.map(formaterTemps).join(", ")}`);
console.log(`  vitesse maximale ${(b.vMax * 3.6).toFixed(0)} km/h, moyenne ${((piste.longueur / b.temps.at(-1)) * 3.6).toFixed(0)} km/h`);
verifier(b.temps.length >= 3, `au moins trois tours validés en 330 s (${b.temps.length})`);
verifier(b.invalides === 0, "aucun tour invalidé");
verifier(b.horsPiste === 0, `le kart ne quitte jamais la piste (dépassement maximal du bord : ${b.ecartMax.toFixed(2)} m)`);
verifier(b.chocMax === 0, "aucun contact avec une barrière");
const meilleur = Math.min(...b.temps);
verifier(meilleur > 70 && meilleur < 110, `temps au tour plausible pour un kart de location (${formaterTemps(meilleur)})`);
const lances = b.temps.slice(1);
verifier(Math.max(...lances) - Math.min(...lances) < 0.5, "tours lancés réguliers à moins de 0,5 s");
verifier(chrono.meilleur === meilleur && chrono.tours === b.temps.length, "le chronomètre garde le meilleur temps et le nombre de tours");

// Même simulation, même résultat.
const bis = session(120).bilanSession;
verifier(bis.temps[0] === b.temps[0], "simulation déterministe");

bilan("Tours complets");
