// Freinage : distances, limite des pneus, transfert de charge, blocage de
// l'essieu arrière, virage, surfaces et dosage de la pédale.
//
// Les bornes ne sont pas choisies à la main : elles viennent de la statique d'un
// kart qui ne freine que par l'arrière (freinageLimite), de la conservation du
// poids et de l'ellipse de friction. Aucune mesure d'un kart de location réel
// n'a été trouvée pour caler les distances.

import { LOHEAC } from "../src/game/track/data/loheac.js";
import { construirePiste } from "../src/game/track/track.js";
import { DECOUVERTE as cfg } from "../src/game/config/karts/decouverte.js";
import { creerEtat, placer, avancer, effortFrein, freinageLimite, ressenti } from "../src/game/physics/kart.js";
import { doserFrein, lireBarre, lirePedale } from "../src/game/input/commandes.js";
import { verifier, bilan } from "./helpers/verif.mjs";

console.log("Freinage, kart Découverte");
const G = 9.81;
const DT = 1 / 240;
const deg = (r) => (r * 180) / Math.PI;
const derive = (e) => Math.abs(Math.atan2(e.vy, e.vx));
const { masse, empattement, avantCG, hauteurCG } = cfg.chassis;
const { appuiFerme, appuiVirage } = cfg.freins;
const piste = construirePiste(LOHEAC);

function simuler(e, commandes, duree, { sol = null, dt = DT, chaque = null } = {}) {
  const pas = Math.round(duree / dt);
  for (let k = 0; k < pas; k++) {
    const t = k * dt;
    avancer(e, typeof commandes === "function" ? commandes(e, t) : commandes, cfg, sol, dt);
    if (chaque?.(e, t) === false) break;
  }
  return e;
}
// Arrêt complet en ligne : distance, durée, pic de décélération, glissement.
function arret(kmh, pedale, { depart = null, sol = null, dt = DT } = {}) {
  const e = depart ?? creerEtat();
  e.vx = kmh / 3.6;
  const [x, z] = [e.x, e.z];
  const r = { pic: 0, glissement: 0, arMin: Infinity, avMax: 0, effort: 0, ecartPoids: 0, t: 0 };
  simuler(e, { direction: 0, gaz: 0, frein: pedale }, 30, { sol, dt, chaque(q, t) {
    r.t = t;
    r.pic = Math.max(r.pic, -q.ax);
    r.glissement = Math.max(r.glissement, -q.glissementAr);
    r.arMin = Math.min(r.arMin, q.chargeRoues[2] + q.chargeRoues[3]);
    r.avMax = Math.max(r.avMax, q.chargeRoues[0] + q.chargeRoues[1]);
    r.effort = Math.max(r.effort, q.effortAr);
    if (!sol) r.ecartPoids = Math.max(r.ecartPoids, Math.abs(q.chargeRoues.reduce((a, b) => a + b) - masse * G));
    return q.vx > 0.05;
  } });
  r.d = Math.hypot(e.x - x, e.z - z);
  r.e = e;
  return r;
}

// A, B, C : 60, 50 et 40 km/h. La meilleure pédale doit approcher la distance
// que permettent les pneus, sans jamais faire mieux.
const limite = freinageLimite(cfg);
// L'air et le roulement aident ; un pneu délesté adhère un peu mieux.
// La traînée baisse avec la vitesse : distance = intégrale de v.dv / (A + B.v²),
// plus le chemin parcouru pendant le retard du circuit.
const A = limite * (1 + cfg.pneus.sensibiliteCharge / 2) + cfg.roulement * G;
const B = (0.6 * cfg.aero.scx) / masse;
const distanceIdeale = (v) => Math.log(1 + (B * v * v) / A) / (2 * B) + v * cfg.freins.reponse;
console.log(`  limite des pneus arrière : ${limite.toFixed(2)} m/s²`);
for (const kmh of [60, 50, 40]) {
  const v = kmh / 3.6;
  const essais = [];
  for (let p = 0.5; p <= 1.001; p += 0.02) essais.push([p, arret(kmh, p).d]);
  const [pedale, mieux] = essais.reduce((a, b) => (b[1] < a[1] ? b : a));
  const ferme = arret(kmh, appuiFerme);
  const fond = arret(kmh, 1);
  const ideal = distanceIdeale(v);
  console.log(`  ${kmh} à 0 km/h : appui ferme ${ferme.d.toFixed(1)} m en ${ferme.t.toFixed(1)} s, pic ${ferme.pic.toFixed(1)} m/s² ; au mieux ${mieux.toFixed(1)} m (pédale ${(pedale * 100).toFixed(0)} %) ; roues bloquées ${fond.d.toFixed(1)} m ; idéal calculé ${ideal.toFixed(1)} m`);
  verifier(mieux > ideal && mieux < 1.15 * ideal, `${kmh} km/h : la meilleure distance approche la limite physique sans la dépasser`);
  verifier(ferme.d < 1.1 * mieux && ferme.glissement < 0.2, `${kmh} km/h : l'appui ferme freine fort sans bloquer les roues`);
  verifier(fond.glissement > 0.95 && fond.d > 1.02 * mieux, `${kmh} km/h : pédale à fond, l'essieu se bloque et la distance s'allonge`);
}

// D, E : dosage en ligne droite.
const doses = [0.2, 0.3, 0.4, 0.5, 0.6, 0.7].map((p) => arret(50, p));
console.log(`  50 km/h, pédale de 20 à 70 % : ${doses.map((r) => r.d.toFixed(0)).join(", ")} m`);
verifier(doses.every((r, i) => !i || r.d < doses[i - 1].d), "plus on appuie, plus on s'arrête court, jusqu'à la limite");
verifier(effortFrein(cfg, 0.04) === 0 && effortFrein(cfg, 0.3) < 0.2 * cfg.freins.forceMax, "jeu en début de course, puis freinage léger");
const fort = arret(60, 1);
verifier(Math.abs(fort.e.cap) < 1e-9 && Math.abs(fort.e.z) < 1e-9, "freinage maximal en ligne sans déviation");
let premier = 0;
const montee = creerEtat();
montee.vx = 15;
simuler(montee, { direction: 0, gaz: 0, frein: appuiFerme }, 0.02);
premier = montee.pression / appuiFerme;
verifier(premier > 0.1 && premier < 0.6, "l'effort monte progressivement, sans ralentissement instantané");

// Transfert de charge : m.d.h / L passe de l'arrière vers l'avant.
{
  const e = creerEtat();
  e.vx = 16;
  simuler(e, { direction: 0, gaz: 0, frein: 0.6 }, 1);
  const [avant, arriere] = [e.chargeRoues[0] + e.chargeRoues[1], e.chargeRoues[2] + e.chargeRoues[3]];
  const reposAv = (masse * G * (empattement - avantCG)) / empattement;
  const attendu = (masse * -e.ax * hauteurCG) / empattement;
  console.log(`  à ${(-e.ax).toFixed(1)} m/s², charge par roue : avant ${(avant / 2).toFixed(0)} N (repos ${(reposAv / 2).toFixed(0)}), arrière ${(arriere / 2).toFixed(0)} N (repos ${((masse * G - reposAv) / 2).toFixed(0)})`);
  verifier(Math.abs(avant - reposAv - attendu) < 0.02 * attendu, "la charge passée sur l'avant suit la hauteur du centre de gravité et l'empattement");
  verifier(fort.ecartPoids < 1, "le poids total reste constant pendant tout le freinage");
  verifier(fort.arMin > 0, "les roues arrière ne décollent pas");
}

// Ellipse de friction, en virage et au freinage, et indépendance au pas.
const virage = (v, volant) => {
  const k = creerEtat();
  k.vx = v;
  return simuler(k, (q) => ({ direction: volant, gaz: q.vx < v ? 1 : 0.2, frein: 0 }), 5);
};
let usage = 0;
for (const pedale of [0.3, 0.6, 1]) simuler(virage(14, 0.8), { direction: 0.8, gaz: 0, frein: pedale }, 2, { chaque: (q) => { usage = Math.max(usage, q.effortAr); } });
verifier(usage <= 1.0001, `freiner et tourner ne dépassent jamais l'adhérence (${(usage * 100).toFixed(0)} % au plus)`);
const pas = [120, 240, 480].map((n) => arret(60, 0.72, { dt: 1 / n }).d);
verifier(Math.max(...pas) - Math.min(...pas) < 0.02 * pas[1], "même distance à 120, 240 et 480 pas par seconde");

// F : freinage en entrée de virage, relâché peu à peu. Le kart s'inscrit.
{
  const e = creerEtat();
  e.vx = 16;
  let max = 0;
  simuler(e, (q, t) => ({ direction: Math.min(1, Math.max(0, (t - 0.8) / 0.6)), gaz: 0, frein: t < 0.8 ? 0.7 : Math.max(0, 0.7 * (1 - (t - 0.8) / 0.9)) }), 2.5, { chaque: (q) => { if (q.vx > 3) max = Math.max(max, derive(q)); } });
  console.log(`  frein relâché en entrée de virage : dérive maximale ${deg(max).toFixed(1)} degrés, cap tourné de ${deg(e.cap).toFixed(0)} degrés`);
  verifier(max < 0.25 && e.cap > 0.6, "frein relâché progressivement : le kart s'inscrit sans décrocher");
}

// G : freinage en plein virage. Jusqu'à la limite le kart tient ; au-delà, il
// élargit ou part, et relâcher à temps le rattrape.
let pireFerme = 0;
let pireFond = Infinity;
let pireReprise = 0;
let elargit = true;
for (const v of [8, 12.5, 17]) {
  for (const volant of [0.4, 0.7, 1]) {
    const tenir = (pedale, duree = 4, coupe = Infinity) => {
      const k = virage(v, volant);
      const r = { max: 0, fin: 0 };
      const lat0 = k.lacet * k.vx;
      let latMin = Infinity;
      simuler(k, (q, t) => ({ direction: volant, gaz: 0, frein: t < coupe ? pedale : 0 }), duree, { chaque(q, t) {
        if (q.vx > 3) r.max = Math.max(r.max, derive(q));
        r.fin = q.vx > 1 ? derive(q) : r.fin;
        if (t > 0.1 && t < 0.5) latMin = Math.min(latMin, Math.abs(q.latAr));
        return Math.hypot(q.vx, q.vy) > 0.3;
      } });
      r.lat0 = lat0;
      r.latMin = latMin;
      return r;
    };
    const dose = appuiFerme + (appuiVirage - appuiFerme) * volant;
    pireFerme = Math.max(pireFerme, tenir(dose).max);
    const fond = tenir(1);
    pireFond = Math.min(pireFond, fond.max);
    if (fond.latMin > 0.6 * tenir(0).latMin) elargit = false;
    pireReprise = Math.max(pireReprise, tenir(1, 2.4, 0.4).fin);
  }
}
console.log(`  freinage en virage, 9 situations : dérive ${deg(pireFerme).toFixed(0)} degrés au pire en appui ferme, au moins ${deg(pireFond).toFixed(0)} pédale à fond ; relâché après 0,4 s, ${deg(pireReprise).toFixed(0)} au pire deux secondes plus tard`);
verifier(pireFerme < 0.4, "appui ferme tenu en virage : pas de tête-à-queue");
verifier(pireFond > pireFerme, "pédale écrasée en virage : l'arrière décroche");
verifier(elargit, "roues bloquées, l'arrière perd plus de 40 % de sa tenue en virage");
verifier(pireReprise < 0.25, "relâcher le frein après 0,4 s rattrape le kart partout");

// Roue bloquée : un frottement s'oppose à la vitesse de glissement.
{
  let pire = 0;
  for (const angle of [5, 10, 20, 30]) {
    const e = creerEtat();
    const a = (angle * Math.PI) / 180;
    Object.assign(e, { vx: 14 * Math.cos(a), vy: 14 * Math.sin(a), rotationAr: 0, pression: 1 });
    // Le pneu répond en 0,3 m : on relève l'effort une fois établi.
    for (let k = 0; k < 24; k++) {
      const garde = { vx: e.vx, vy: e.vy };
      avancer(e, { direction: 0, gaz: 0, frein: 1 }, cfg, null, DT);
      Object.assign(e, garde, { lacet: 0, rotationAr: 0 });
    }
    pire = Math.max(pire, Math.abs(angle - deg(Math.atan2(-e.latAr, -e.longAr))));
  }
  console.log(`  roues bloquées en travers : effort à ${pire.toFixed(1)} degrés au plus de la direction du glissement`);
  verifier(pire < 2, "roues bloquées, le frottement s'oppose au glissement");
}

// Clavier, en roulant : frein tenu et coups de volant brefs. C'est le pied
// simulé du jeu qui dose, comme pour un joueur.
const auClavier = (e, volant, duree, sol = null) => {
  let pedale = 0;
  let max = 0;
  simuler(e, (q, t) => {
    const direction = volant(t);
    if (Math.round(t / DT) % 4 === 0) pedale = doserFrein(pedale, { frein: true, fond: false, direction, ...ressenti(q, cfg) }, cfg.freins, 4 * DT);
    return { direction, gaz: 0, frein: pedale };
  }, duree, { sol, chaque(q) {
    if (Math.hypot(q.vx, q.vy) > 3) max = Math.max(max, Math.abs(Math.atan2(q.vy, q.vx)));
    return Math.hypot(q.vx, q.vy) > 0.3;
  } });
  return max;
};
{
  let pire = 0;
  let cas = "";
  for (const kmh of [40, 45, 50, 55, 60, 65]) {
    for (const tenu of [0.1, 0.15, 0.2, 0.3, 0.4, 0.5, 0.8]) {
      for (const debut of [0.2, 0.5, 0.9]) {
        const e = creerEtat();
        e.vx = kmh / 3.6;
        const d = auClavier(e, (t) => (t >= debut && t < debut + tenu ? 1 : 0), 5);
        if (d > pire) [pire, cas] = [d, `${kmh} km/h, volant ${tenu} s`];
      }
    }
  }
  for (const v of [12.5, 15, 17]) {
    const d = auClavier(virage(v, 1), (t) => (t < 0.3 ? 1 : 0), 5);
    if (d > pire) [pire, cas] = [d, `volant lâché en virage à ${(v * 3.6).toFixed(0)} km/h`];
  }
  console.log(`  frein tenu au clavier et coups de volant, 129 situations : dérive ${deg(pire).toFixed(0)} degrés au pire (${cas})`);
  verifier(pire < 0.4, "frein tenu au clavier, un coup de volant ne met jamais en tête-à-queue");
}

// En virage sain sur sol sec, l'aide du clavier ne doit pas faire pulser le frein.
{
  let creux = 1;
  for (const volant of [0.4, 1]) {
    const e = creerEtat();
    e.vx = 17;
    let pedale = 0;
    simuler(e, (q, t) => {
      if (Math.round(t / DT) % 4 === 0) pedale = doserFrein(pedale, { frein: true, fond: false, direction: volant, ...ressenti(q, cfg) }, cfg.freins, 4 * DT);
      return { direction: volant, gaz: 0, frein: pedale };
    }, 5, { chaque(q, t) {
      if (t > 0.6 && q.vx > 4) creux = Math.min(creux, q.pression);
      return q.vx > 1;
    } });
  }
  console.log(`  frein tenu en virage sec : pression de ${(creux * 100).toFixed(0)} % au plus bas`);
  verifier(creux > 0.4, "en virage sec, l'aide ne relâche presque pas le frein");
}

// H, I : herbe et vibreurs.
const i = piste.n - 90;
const surHerbe = () => placer(creerEtat(), piste, i * piste.pas, -(piste.demiLargeur[i] + 3));
const herbe = arret(40, 0.5, { depart: surHerbe(), sol: piste });
const sec = arret(40, 0.5, { depart: placer(creerEtat(), piste, i * piste.pas, 0), sol: piste });
const herbeFond = arret(40, 1, { depart: surHerbe(), sol: piste });
console.log(`  40 km/h, pédale à 50 % : ${sec.d.toFixed(1)} m sur asphalte (glissement ${(sec.glissement * 100).toFixed(0)} %), ${herbe.d.toFixed(1)} m sur herbe (${(herbe.glissement * 100).toFixed(0)} %) ; à fond sur herbe ${herbeFond.d.toFixed(1)} m`);
verifier(herbe.glissement > 0.9 && sec.glissement < 0.1, "la même pédale bloque les roues sur l'herbe, pas sur l'asphalte");
verifier(herbeFond.d > arret(40, 1).d, "on s'arrête plus long sur l'herbe");
{
  const iv = piste.vibreurD.indexOf(1) + 3;
  const essai = (ecart) => {
    const e = placer(creerEtat(), piste, iv * piste.pas, ecart);
    e.vx = 12.5;
    let max = 0;
    simuler(e, { direction: 0, gaz: 0, frein: appuiFerme }, 0.6, { sol: piste, chaque: (q) => { max = Math.max(max, -q.glissementAr); } });
    return { max, v: e.vx, lacet: Math.abs(e.lacet) };
  };
  const vib = essai(piste.demiLargeur[iv] + 0.1);
  const lisse = essai(0);
  console.log(`  freinage ferme sur vibreur : glissement ${(vib.max * 100).toFixed(0)} % au plus (${(lisse.max * 100).toFixed(0)} % sur asphalte), ${((12.5 - vib.v) * 3.6).toFixed(1)} km/h perdus en 0,6 s (${((12.5 - lisse.v) * 3.6).toFixed(1)})`);
  verifier(vib.max > 1.2 * lisse.max, "sur les dents d'un vibreur, les roues glissent davantage");
  verifier(vib.lacet < 1, "freiner sur un vibreur ne fait pas pivoter brutalement le kart");
}

// Deux roues dans l'herbe, frein du clavier : l'essieu rigide tire plus fort
// côté asphalte et fait pivoter le kart. Critères du critique indépendant :
// volant droit et frein gardé, moins de 25 degrés ; un joueur qui relâche 0,35 s
// après avoir vu le kart tourner de 10 degrés le rattrape.
{
  const essai = (kmh, { relache = false, fond = false } = {}) => {
    const e = placer(creerEtat(), piste, i * piste.pas, -(piste.demiLargeur[i] + 0.15));
    e.vx = kmh / 3.6;
    const cap = e.cap;
    let pedale = 0;
    let max = 0;
    let vu = Infinity;
    simuler(e, (q, t) => {
      if (Math.abs(q.cap - cap) > 0.175) vu = Math.min(vu, t);
      if (Math.round(t / DT) % 4 === 0) pedale = doserFrein(pedale, { frein: !relache || t < vu + 0.35, fond, direction: 0, ...ressenti(q, cfg) }, cfg.freins, 4 * DT);
      return { direction: 0, gaz: 0, frein: pedale };
    }, 5, { sol: piste, chaque(q) {
      if (Math.hypot(q.vx, q.vy) > 3) max = Math.max(max, Math.abs(Math.atan2(q.vy, q.vx)));
      return Math.hypot(q.vx, q.vy) > 0.3;
    } });
    return max;
  };
  const vitesses = [30, 40, 54, 61];
  const tenu = Math.max(...vitesses.map((v) => essai(v)));
  const relache = Math.max(...vitesses.map((v) => essai(v, { relache: true })));
  const fond = essai(54, { fond: true });
  console.log(`  deux roues dans l'herbe : dérive ${deg(tenu).toFixed(0)} degrés au pire frein gardé, ${deg(relache).toFixed(0)} en relâchant avec retard, ${deg(fond).toFixed(0)} roues bloquées`);
  verifier(tenu < 0.436 && relache < 0.436, "deux roues dans l'herbe, le kart reste maîtrisable jusqu'à 61 km/h");
  verifier(fond > 1, "deux roues dans l'herbe, roues bloquées, le kart part : l'aide n'est pas un antiblocage");
}

// J : relâchement puis reprise des gaz, après blocage.
{
  const e = creerEtat();
  e.vx = 15;
  simuler(e, { direction: 0, gaz: 0, frein: 1 }, 0.8);
  const bloque = e.glissementAr;
  let reprise = null;
  simuler(e, { direction: 0, gaz: 0, frein: 0 }, 0.6, { chaque(q, t) { if (reprise === null && q.glissementAr > -0.1) reprise = t; } });
  const v = e.vx;
  simuler(e, { direction: 0, gaz: 1, frein: 0 }, 1);
  console.log(`  roues bloquées puis frein relâché : l'essieu reprend la vitesse du sol en ${(reprise * 1000).toFixed(0)} ms`);
  verifier(bloque < -0.95 && reprise > 0.02 && reprise < 0.4, "au relâchement, les roues repartent progressivement");
  verifier(e.vx > v + 1, "le kart réaccélère normalement ensuite");
}

// Clavier et tactile : même dosage, de l'appui bref à l'urgence.
{
  const appuyer = (touches, duree) => {
    let p = 0;
    for (let t = 0; t < duree; t += 1 / 60) p = doserFrein(p, { frein: false, fond: false, direction: 0, ...touches }, cfg.freins, 1 / 60);
    return p;
  };
  const [bref, tenu, tourne, urgence] = [appuyer({ frein: true }, 0.1), appuyer({ frein: true }, 1), appuyer({ frein: true, direction: 1 }, 1), appuyer({ fond: true }, 0.3)];
  verifier(bref > 0.15 && bref < 0.45, `un appui bref freine légèrement (pédale à ${(bref * 100).toFixed(0)} %)`);
  verifier(tenu === appuiFerme && tourne === appuiVirage && urgence === 1, "appui tenu ferme, allégé en virage, à fond en urgence");
  verifier(doserFrein(0.7, { frein: false, fond: false, direction: 0 }, cfg.freins, 0.2) === 0, "la pédale revient à zéro au relâchement");
  const rien = { frein: false, espace: false, bas: false };
  const lire = (touches, vx) => { const q = lirePedale({ ...rien, ...touches }, vx); return [q.frein, q.fond, q.maintien].map(Number).join(""); };
  verifier(lire({ espace: true }, 12) === "101" && lire({ espace: true }, 0) === "101", "Espace freine, et tient le kart à l'arrêt");
  verifier(lire({ bas: true }, 12) === "000" && lire({ bas: true }, 0) === "100", "flèche bas : rien en roulant, recule une fois arrêté");
  verifier(lire({ espace: true, bas: true }, 12) === "111" && lire({ frein: true }, 0) === "100", "les deux bloquent les roues ; le bouton tactile freine puis recule");
}

// Barre de direction tactile : neutre au centre, douce autour, pleine au bout.
{
  const v = [0, 0.05, 0.25, 0.5, 0.75, 1, 1.4].map(lireBarre);
  verifier(v[0] === 0 && v[1] === 0 && v[5] === 1 && v[6] === 1, "barre tactile : neutre au centre, braquage plein en bout de course");
  verifier(v.slice(1, 6).every((x, i) => i === 0 || x > v[i]) && v[3] > 0.3 && v[3] < 0.45, `réponse progressive (${(v[3] * 100).toFixed(0)} % à mi-course)`);
  verifier(lireBarre(-0.6) === -lireBarre(0.6), "même réponse à gauche et à droite");
}

bilan("Freinage");
