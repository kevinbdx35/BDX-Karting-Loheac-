// Vérifie le chronométrage : tour valide, tour incomplet, contresens, coupe,
// indépendance vis-à-vis du pas de temps.

import { creerChrono, majChrono, invaliderTour, formaterTemps } from "../src/game/timing/chrono.js";
import { verifier, bilan } from "./helpers/verif.mjs";

console.log("Chronométrage");
const piste = { longueur: 1200 };
const boucler = (s) => ((s % 1200) + 1200) % 1200;

// Fait avancer un kart fictif à vitesse constante sur une distance donnée.
function rouler(c, etat, vitesse, distance, dt = 1 / 240) {
  const evenements = [];
  const pas = Math.round(Math.abs(distance / (vitesse * dt)));
  for (let i = 0; i < pas; i++) {
    etat.s = boucler(etat.s + vitesse * dt);
    const ev = majChrono(c, etat.s, dt);
    if (ev) evenements.push(ev);
  }
  return evenements;
}

// Tour de lancement puis deux tours complets.
let c = creerChrono(piste);
let k = { s: 1188 };
let ev = rouler(c, k, 15, 20);
verifier(ev.length === 1 && ev[0].type === "depart" && c.enCours && c.tours === 0, "le premier passage sur la ligne lance le chrono sans compter de tour");
ev = rouler(c, k, 15, 1200);
verifier(ev.length === 1 && ev[0].type === "tour" && ev[0].record, "un tour complet est compté");
verifier(Math.abs(c.dernier - 80) < 0.002, `temps exact à 2 ms près (${formaterTemps(c.dernier)} pour 80 s attendues)`);
// Chaque tour commence par les 8 m déjà parcourus à la vitesse précédente.
const attendu2 = 8 / 15 + 1192 / 20;
ev = rouler(c, k, 20, 1200);
verifier(c.tours === 2 && Math.abs(c.meilleur - attendu2) < 0.002 && ev[0].record, "le meilleur temps est mis à jour");
ev = rouler(c, k, 10, 1200);
verifier(c.tours === 3 && Math.abs(c.dernier - (8 / 20 + 1192 / 10)) < 0.002 && Math.abs(c.meilleur - attendu2) < 0.002 && !ev[0].record, "un tour plus lent ne remplace pas le meilleur temps");

// Indépendance du pas de temps.
const avecPas = (dt) => {
  const q = creerChrono(piste);
  const e = { s: 1188 };
  rouler(q, e, 17.3, 1230, dt);
  return q.dernier;
};
verifier(Math.abs(avecPas(1 / 240) - avecPas(1 / 30)) < 0.003, "même temps au tour à 240 Hz et à 30 Hz");

// Demi-tour : recule au-delà de la ligne puis la repasse.
c = creerChrono(piste);
k = { s: 1188 };
rouler(c, k, 15, 20);
rouler(c, k, 15, 300);
rouler(c, k, -3, 330);
ev = rouler(c, k, 15, 40);
verifier(c.tours === 0 && ev.length === 1 && ev[0].type === "tour-invalide" && ev[0].motif === "contresens", "ligne repassée après un contresens : tour non compté");
ev = rouler(c, k, 15, 1200);
verifier(c.tours === 1 && ev[0].type === "tour", "le tour suivant, complet, est compté");

// Tour entier à contresens.
c = creerChrono(piste);
k = { s: 10 };
rouler(c, k, 15, 5);
ev = rouler(c, k, -15, 2400);
verifier(c.tours === 0 && ev.length === 0, "deux tours à contresens ne comptent pas");

// Coupe : saut de 400 m vers une autre portion.
c = creerChrono(piste);
k = { s: 1188 };
rouler(c, k, 15, 320);
k.s = boucler(k.s + 400);
ev = rouler(c, k, 15, 520);
verifier(c.tours === 0 && ev.length === 1 && ev[0].type === "tour-invalide" && ev[0].motif === "coupe", "une coupe invalide le tour");
ev = rouler(c, k, 15, 1200);
verifier(c.tours === 1, "le tour suivant la coupe est compté");

// Remise en piste.
c = creerChrono(piste);
k = { s: 1188 };
rouler(c, k, 15, 320);
invaliderTour(c);
ev = rouler(c, k, 15, 920);
verifier(c.tours === 0 && ev[0]?.type === "tour-invalide", "une remise en piste invalide le tour");

verifier(formaterTemps(62.3456) === "1:02.346" && formaterTemps(null) === "-:--.---", "format des temps");

bilan("Chronométrage");
