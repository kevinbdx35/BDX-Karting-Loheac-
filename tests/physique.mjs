// Vérifie le comportement du kart Découverte : performances, direction,
// adhérence, surfaces et barrières.

import { LOHEAC } from "../src/game/track/data/loheac.js";
import { construirePiste } from "../src/game/track/track.js";
import { DIMENSIONS } from "../src/game/track/dimensions.js";
import { DECOUVERTE as cfg } from "../src/game/config/karts/decouverte.js";
import { creerEtat, placer, avancer, braquageMaxA } from "../src/game/physics/kart.js";
import { verifier, bilan } from "./helpers/verif.mjs";

console.log("Physique, kart Découverte");
const DT = 1 / 240;
const G = 9.81;
const kmh = (v) => v * 3.6;
const simuler = (e, commandes, duree, piste = null, chaque = null) => {
  for (let t = 0; t < duree; t += DT) {
    avancer(e, typeof commandes === "function" ? commandes(e, t) : commandes, cfg, piste, DT);
    if (chaque) chaque(e, t);
  }
  return e;
};
const sain = (e) => [e.x, e.z, e.cap, e.vx, e.vy, e.lacet].every(Number.isFinite);

// Accélération et vitesse de pointe, sur asphalte infini.
let e = creerEtat();
let t50 = null;
simuler(e, { direction: 0, gaz: 1, frein: 0 }, 40, null, (k, t) => {
  if (t50 === null && kmh(k.vx) >= 50) t50 = t;
});
const pointe = kmh(e.vx);
console.log(`  0 à 50 km/h en ${t50.toFixed(1)} s, pointe ${pointe.toFixed(1)} km/h`);
verifier(pointe > 61 && pointe < 69, "vitesse de pointe proche de 65 km/h");
verifier(t50 > 4 && t50 < 9, "accélération progressive : 0 à 50 km/h en 4 à 9 s");
verifier(Math.abs(e.vy) < 1e-6 && Math.abs(e.cap) < 1e-6, "roule droit sans commande de direction");

// Freinage.
const vDebut = e.vx;
const xDebut = e.x;
let tArret = null;
simuler(e, { direction: 0, gaz: 0, frein: 1 }, 8, null, (k, t) => {
  if (tArret === null && k.vx <= 0.01) tArret = t;
});
// Le frein est relâché une fois à l'arrêt.
const dec = vDebut / tArret;
console.log(`  arrêt depuis ${kmh(vDebut).toFixed(0)} km/h en ${tArret.toFixed(1)} s (${dec.toFixed(1)} m/s²)`);
verifier(dec > 3.5 && dec < 7, "décélération de freinage entre 3,5 et 7 m/s²");
e = creerEtat();
simuler(e, { direction: 0.4, gaz: 0, frein: 0 }, 2);
verifier(e.vx === 0 && e.x === 0 && e.cap === 0, "reste immobile à l'arrêt, même volant braqué");

// Marche arrière : frein maintenu à l'arrêt.
simuler(e, { direction: 0, gaz: 0, frein: 1 }, 4);
verifier(e.vx < -1 && e.vx >= -4, `marche arrière limitée (${kmh(e.vx).toFixed(0)} km/h)`);

// Barre d'espace : elle freine, y compris en reculant, mais ne fait jamais reculer.
simuler(e, { direction: 0, gaz: 0, frein: 0.72, maintien: true }, 3);
verifier(Math.abs(e.vx) < 0.05, "Espace arrête le kart qui recule");
const tenu = creerEtat();
tenu.vx = 12;
let arriere = 0;
simuler(tenu, { direction: 0, gaz: 0, frein: 0.72, maintien: true }, 8, null, (k) => (arriere = Math.min(arriere, k.vx)));
verifier(Math.abs(tenu.vx) < 0.05 && arriere > -0.05, "Espace tenu à l'arrêt : le kart ne recule pas");

// La direction n'est pas instantanée.
e = creerEtat();
e.vx = 10;
simuler(e, { direction: 1, gaz: 0.5, frein: 0 }, 0.03);
verifier(e.braquage > 0 && e.braquage < 0.7 * braquageMaxA(cfg, 10), "le braquage monte progressivement");

// Virage établi à 45 km/h, volant en butée.
const virage = (sens) => {
  const k = creerEtat();
  k.vx = 12.5;
  simuler(k, (q) => ({ direction: sens, gaz: q.vx < 12.5 ? 1 : 0.2, frein: 0 }), 6);
  return k;
};
const droite = virage(1);
const gauche = virage(-1);
const aLat = (droite.vx * droite.lacet) / G;
console.log(`  virage à ${kmh(droite.vx).toFixed(0)} km/h, volant en butée : ${aLat.toFixed(2)} g, dérive ${((Math.atan2(droite.vy, droite.vx) * 180) / Math.PI).toFixed(1)} degrés`);
verifier(droite.lacet > 0 && gauche.lacet < 0, "tourne du côté demandé");
verifier(aLat > 0.75 * cfg.pneus.adherence && aLat < 1.05 * cfg.pneus.adherence, "adhérence latérale proche de la limite des pneus, sans la dépasser");
verifier(Math.abs(droite.lacet + gauche.lacet) < 1e-6 && Math.abs(droite.vy + gauche.vy) < 1e-6, "comportement symétrique gauche et droite");
verifier(Math.abs(Math.atan2(droite.vy, droite.vx)) < 0.2, "pas de tête-à-queue volant en butée");

// Freinage en virage : le détail est dans tests/freinage.mjs. Ici, le freinage
// ferme que donnent le clavier et le tactile volant en butée reste sain.
const appui = virage(1);
let deriveMax = 0;
simuler(appui, { direction: 1, gaz: 0, frein: cfg.freins.appuiVirage }, 2, null, (k) => {
  if (k.vx > 3) deriveMax = Math.max(deriveMax, Math.abs(Math.atan2(k.vy, k.vx)));
});
console.log(`  freinage ferme en appui : dérive maximale ${((deriveMax * 180) / Math.PI).toFixed(1)} degrés`);
verifier(deriveMax < 0.35, "freinage ferme en appui sans tête-à-queue");

// Freiner en appui fait pivoter le kart davantage qu'en ligne, de façon
// progressive, sans tête-à-queue à mi-frein : 18 situations (3 vitesses, 3 angles de
// volant, demi-frein et frein à fond), volant tenu pendant tout le freinage.
// Pédale à fond, l'essieu se bloque et l'arrière part (tests/freinage.mjs).
const derivesFrein = { demi: [], fond: [] };
for (const v of [8, 12.5, 17]) {
  for (const volant of [0.4, 0.7, 1]) {
    for (const [nom, frein] of [["demi", 0.5], ["fond", 1]]) {
      const k = creerEtat();
      k.vx = v;
      simuler(k, (q) => ({ direction: volant, gaz: q.vx < v ? 1 : 0.2, frein: 0 }), 5);
      let max = 0;
      simuler(k, { direction: volant, gaz: 0, frein }, 3, null, (q) => {
        if (q.vx > 3) max = Math.max(max, Math.abs(Math.atan2(q.vy, q.vx)));
      });
      derivesFrein[nom].push(max);
    }
  }
}
const pire = Math.max(...derivesFrein.demi);
const moyenne = (t) => t.reduce((x, y) => x + y, 0) / t.length;
console.log(`  freinage en virage, 18 situations : dérive moyenne ${((moyenne(derivesFrein.demi) * 180) / Math.PI).toFixed(1)} degrés à mi-frein, ${((moyenne(derivesFrein.fond) * 180) / Math.PI).toFixed(1)} à fond, pire cas à mi-frein ${((pire * 180) / Math.PI).toFixed(1)}`);
verifier(pire < 0.4, "aucun tête-à-queue à mi-frein en virage, quels que soient la vitesse et le volant");
verifier(moyenne(derivesFrein.fond) > 1.15 * moyenne(derivesFrein.demi), "freiner à fond en appui fait pivoter le kart plus qu'à mi-frein");

// Freinage en ligne : le kart reste droit.
const enLigne = creerEtat();
enLigne.vx = 17;
simuler(enLigne, { direction: 0, gaz: 0, frein: 1 }, 5);
verifier(Math.abs(enLigne.cap) < 1e-6 && Math.abs(enLigne.z) < 1e-6, "freinage en ligne droite sans déviation");

// Coup de frein bref en appui puis reprise des gaz : le kart se reprend.
const repris = virage(1);
let deriveReprise = 0;
simuler(repris, (q, t) => ({ direction: 0.8, gaz: t > 0.3 ? 0.6 : 0, frein: t < 0.3 ? 1 : 0 }), 3, null, (q, t) => {
  if (t > 2) deriveReprise = Math.max(deriveReprise, Math.abs(Math.atan2(q.vy, q.vx)));
});
verifier(deriveReprise < 0.12, "après un coup de frein bref en appui, le kart retrouve sa trajectoire");

// Réponse au volant proportionnelle : demi-volant, environ moitié d'appui.
const demiVolant = creerEtat();
demiVolant.vx = 12.5;
simuler(demiVolant, (q) => ({ direction: 0.5, gaz: q.vx < 12.5 ? 1 : 0.2, frein: 0 }), 6);
const rapport = (demiVolant.vx * demiVolant.lacet) / (droite.vx * droite.lacet);
verifier(rapport > 0.5 && rapport < 0.8, `réponse au volant progressive (demi-volant : ${(rapport * 100).toFixed(0)} % de l'appui maximal)`);

// Charges sous les roues en virage à droite : le poids est conservé, les
// roues gauches (extérieures) portent plus, la roue arrière intérieure se
// soulève presque.
const [avG, avD, arG, arD] = droite.chargeRoues;
verifier(Math.abs(avG + avD + arG + arD - cfg.chassis.masse * G) < 1, "la somme des charges des quatre roues égale le poids du kart");
verifier(avG > avD && arG > arD, "en virage, les roues extérieures portent plus que les roues intérieures");
verifier(arD < arG / 3, `roue arrière intérieure délestée en virage (moins du tiers de l'extérieure : ${arD.toFixed(0)} N contre ${arG.toFixed(0)} N)`);

// Stabilité à la vitesse de pointe après un coup de volant.
const coup = creerEtat();
coup.vx = 18;
let calme = 0;
simuler(coup, (q, t) => ({ direction: t < 0.25 ? 1 : 0, gaz: 1, frein: 0 }), 3, null, (q, t) => {
  if (Math.abs(q.lacet) > 0.02) calme = t;
});
verifier(calme < 1.5, `stable à haute vitesse : calme revenu ${calme.toFixed(2)} s après un coup de volant à 65 km/h`);

// À basse vitesse, le rayon de braquage suit la géométrie de la direction.
e = creerEtat();
simuler(e, (k) => ({ direction: 1, gaz: k.vx < 1 ? 0.5 : 0, frein: 0 }), 6);
const rayon = e.vx / e.lacet;
const rayonGeo = cfg.chassis.empattement / Math.tan(cfg.direction.braquageMax);
verifier(Math.abs(rayon - rayonGeo) / rayonGeo < 0.2, `rayon de braquage à basse vitesse : ${rayon.toFixed(1)} m (géométrie ${rayonGeo.toFixed(1)} m)`);

// Sur la piste réelle.
const piste = construirePiste(LOHEAC);

// L'herbe ralentit nettement.
const sLigneDroite = piste.longueur - 90;
const surHerbe = placer(creerEtat(), piste, sLigneDroite, -(piste.demiLargeur[piste.n - 90] + 3));
const surAsphalte = placer(creerEtat(), piste, sLigneDroite, 0);
simuler(surHerbe, { direction: 0, gaz: 1, frein: 0 }, 4, piste);
simuler(surAsphalte, { direction: 0, gaz: 1, frein: 0 }, 4, piste);
console.log(`  après 4 s pleins gaz : ${kmh(surAsphalte.vx).toFixed(0)} km/h sur asphalte, ${kmh(surHerbe.vx).toFixed(0)} km/h sur herbe`);
verifier(surHerbe.horsPiste && surHerbe.vx < 0.75 * surAsphalte.vx, "l'herbe ralentit le kart");

// Vibreur détecté sous les roues.
const iVib = piste.vibreurD.indexOf(1) + 3;
const surVibreur = placer(creerEtat(), piste, iVib * piste.pas, piste.demiLargeur[iVib] + 0.2);
simuler(surVibreur, { direction: 0, gaz: 0, frein: 0 }, 0.05, piste);
verifier(surVibreur.rouesSurVibreur >= 1, `vibreur détecté sous ${surVibreur.rouesSurVibreur} roue(s)`);

// Les dents du vibreur font osciller la charge de la roue qui roule dessus.
const dents = placer(creerEtat(), piste, iVib * piste.pas, piste.demiLargeur[iVib] + 0.2);
dents.vx = 12.5;
let chargeMin = Infinity;
let chargeMax = 0;
simuler(dents, { direction: 0, gaz: 0, frein: 0 }, 0.25, piste, (q) => {
  const k = q.solRoues.indexOf(1);
  if (k < 0) return;
  chargeMin = Math.min(chargeMin, q.chargeRoues[k]);
  chargeMax = Math.max(chargeMax, q.chargeRoues[k]);
});
verifier(chargeMax > 1.5 * chargeMin, `sur un vibreur à 45 km/h, la charge de la roue oscille (${chargeMin.toFixed(0)} à ${chargeMax.toFixed(0)} N)`);

// Deux roues dans l'herbe : le kart est tiré du côté de l'herbe.
const iHerbe = piste.n - 90;
const mordu = placer(creerEtat(), piste, iHerbe * piste.pas, -(piste.demiLargeur[iHerbe] + 0.15));
mordu.vx = 12.5;
const capMordu = mordu.cap;
simuler(mordu, { direction: 0, gaz: 0.5, frein: 0 }, 0.6, piste);
verifier(mordu.cap - capMordu < -0.01, `deux roues gauches dans l'herbe tirent le kart vers la gauche (${(((mordu.cap - capMordu) * 180) / Math.PI).toFixed(1)} degrés en 0,6 s)`);

// Barrière : le kart lancé droit dessus ne la traverse jamais.
let iBar = -1;
for (let i = 0; i < piste.n && iBar < 0; i++) if (piste.barriere[1][i] < Infinity && piste.barriere[1][(i + 20) % piste.n] < Infinity) iBar = i + 10;
const fonce = placer(creerEtat(), piste, iBar * piste.pas, 0);
fonce.cap -= Math.PI / 2; // face à la barrière de gauche
fonce.vx = 15;
let ecartMax = 0;
let chocMax = 0;
simuler(fonce, { direction: 0, gaz: 1, frein: 0 }, 6, piste, (k) => {
  ecartMax = Math.max(ecartMax, Math.abs(k.d));
  chocMax = Math.max(chocMax, k.choc);
});
const limite = piste.barriere[1][iBar];
console.log(`  contre la barrière : écart maximal ${ecartMax.toFixed(2)} m pour une barrière à ${limite.toFixed(2)} m, choc à ${kmh(chocMax).toFixed(0)} km/h`);
verifier(limite - ecartMax > 0.5 && limite - ecartMax < 0.9, "le kart s'arrête contre la barrière (pare-chocs au contact)");
verifier(chocMax > 10, "le choc est signalé");
verifier(sain(fonce), "aucune valeur invalide après le choc");
verifier(limite === piste.demiLargeur[iBar] + DIMENSIONS.degagement, "barrière à la distance de dégagement prévue");

// Robustesse : commandes brutales pendant 60 s sur la piste.
const fou = placer(creerEtat(), piste, 0, 0);
let ok = true;
simuler(fou, (k, t) => ({ direction: Math.sin(t * 3.1) > 0 ? 1 : -1, gaz: Math.sin(t * 0.7) > -0.5 ? 1 : 0, frein: Math.sin(t * 1.3) > 0.8 ? 1 : 0 }), 60, piste, (k) => {
  if (!sain(k)) ok = false;
});
verifier(ok, "60 s de commandes brutales sans valeur invalide");

bilan("Physique");
