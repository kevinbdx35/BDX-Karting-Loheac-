// Banc de mesure du comportement du kart : `npm run mesures`.
// Ce ne sont pas des tests (rien n'échoue) : le banc imprime des chiffres à
// comparer d'une version à l'autre quand on retouche la physique.

import { LOHEAC } from "../src/game/track/data/loheac.js";
import { construirePiste } from "../src/game/track/track.js";
import { KARTS } from "../src/game/config/karts/index.js";
import { creerEtat, placer, avancer } from "../src/game/physics/kart.js";
import { creerChrono, majChrono, formaterTemps } from "../src/game/timing/chrono.js";
import { creerPilote } from "../tests/helpers/pilote.mjs";

const cfg = KARTS[0];
const DT = 1 / 240;
const G = 9.81;
const kmh = (v) => v * 3.6;
const deg = (r) => (r * 180) / Math.PI;
const f = (v, n = 1) => v.toFixed(n);
const simuler = (e, commandes, duree, piste = null, chaque = null) => {
  for (let t = 0; t < duree; t += DT) {
    avancer(e, typeof commandes === "function" ? commandes(e, t) : commandes, cfg, piste, DT);
    if (chaque) chaque(e, t);
  }
  return e;
};
const derive = (e) => Math.atan2(e.vy, Math.max(e.vx, 0.5));
const ligne = (nom, texte) => console.log(`  ${nom.padEnd(34)} ${texte}`);

console.log(`Mesures, kart ${cfg.nom}`);

// Accélération, pointe, freinage en ligne.
let e = creerEtat();
let t50 = null;
simuler(e, { direction: 0, gaz: 1, frein: 0 }, 40, null, (k, t) => {
  if (t50 === null && kmh(k.vx) >= 50) t50 = t;
});
ligne("0 à 50 km/h, pointe", `${f(t50)} s, ${f(kmh(e.vx))} km/h`);
const v0 = e.vx;
const x0 = e.x;
let tArret = null;
simuler(e, { direction: 0, gaz: 0, frein: 1 }, 8, null, (k, t) => {
  if (tArret === null && k.vx <= 0.01) tArret = t;
});
ligne("freinage en ligne depuis la pointe", `${f(e.x - x0)} m, ${f(tArret)} s, ${f(v0 / tArret)} m/s², écart de cap ${f(deg(e.cap), 2)} degrés`);

// Virage établi : appui latéral selon la vitesse et le volant.
const virage = (vitesse, volant, duree = 6) => {
  const k = creerEtat();
  k.vx = vitesse;
  simuler(k, (q) => ({ direction: volant, gaz: q.vx < vitesse ? 1 : 0.2, frein: 0 }), duree);
  return k;
};
for (const v of [8, 12.5, 17]) {
  const parts = [0.25, 0.5, 0.75, 1].map((volant) => {
    const k = virage(v, volant);
    return `${f((k.vx * k.lacet) / G, 2)} g`;
  });
  const k = virage(v, 1);
  ligne(`virage à ${f(kmh(v), 0)} km/h, volant 25/50/75/100 %`, `${parts.join(", ")} ; dérive en butée ${f(deg(derive(k)))} degrés, vitesse tenue ${f(kmh(k.vx), 0)} km/h`);
}

// Transitoires en appui, depuis un virage établi à 45 km/h volant à 70 %.
const transitoire = (nom, commandes, duree = 2.5) => {
  const k = virage(12.5, 0.7);
  const cap0 = k.cap;
  let max = 0;
  let tMax = 0;
  let dec = 0;
  const v = k.vx;
  simuler(k, commandes, duree, null, (q, t) => {
    if (q.vx > 3 && Math.abs(derive(q)) > max) {
      max = Math.abs(derive(q));
      tMax = t;
    }
    if (Math.abs(t - 1) < DT / 2) dec = (v - q.vx) / 1;
  });
  ligne(nom, `dérive maximale ${f(deg(max))} degrés à ${f(tMax, 2)} s, ${f(dec)} m/s² sur la 1re seconde, cap tourné de ${f(deg(k.cap - cap0), 0)} degrés`);
};
transitoire("lever de pied en appui", { direction: 0.7, gaz: 0, frein: 0 });
transitoire("freinage à 50 % en appui", { direction: 0.7, gaz: 0, frein: 0.5 });
transitoire("freinage à fond en appui", { direction: 0.7, gaz: 0, frein: 1 });
transitoire("freinage à fond, volant relâché", { direction: 0, gaz: 0, frein: 1 });
transitoire("pleins gaz en appui, volant en butée", { direction: 1, gaz: 1, frein: 0 });

// Sortie de virage lent : pleins gaz volant en butée depuis 25 km/h.
{
  const k = virage(7, 1, 4);
  let max = 0;
  simuler(k, { direction: 1, gaz: 1, frein: 0 }, 3, null, (q) => {
    max = Math.max(max, Math.abs(derive(q)));
  });
  ligne("sortie de virage lent, pleins gaz", `dérive maximale ${f(deg(max))} degrés, vitesse après 3 s ${f(kmh(k.vx), 0)} km/h`);
}

// Stabilité à haute vitesse : coup de volant bref à la pointe.
{
  const k = creerEtat();
  k.vx = 18;
  let lacetMax = 0;
  let calme = 0;
  simuler(k, (q, t) => ({ direction: t < 0.25 ? 1 : 0, gaz: 1, frein: 0 }), 3, null, (q, t) => {
    lacetMax = Math.max(lacetMax, Math.abs(q.lacet));
    if (Math.abs(q.lacet) > 0.02 || Math.abs(q.vy) > 0.05) calme = t;
  });
  ligne("coup de volant à 65 km/h", `lacet maximal ${f(deg(lacetMax), 0)} degrés/s, retour au calme en ${f(calme, 2)} s`);
}

// Surfaces, sur la piste réelle.
const piste = construirePiste(LOHEAC);
{
  // Deux roues droites sur un vibreur, en roue libre.
  const i = piste.vibreurD.indexOf(1) + 3;
  const k = placer(creerEtat(), piste, i * piste.pas, piste.demiLargeur[i] + 0.1);
  k.vx = 12.5;
  const cap0 = k.cap;
  let glisse = 0;
  let roues = 0;
  simuler(k, { direction: 0, gaz: 0, frein: 0 }, 0.5, piste, (q) => {
    glisse = Math.max(glisse, q.glisse);
    roues = Math.max(roues, q.rouesSurVibreur);
  });
  ligne("0,5 s sur un vibreur à 45 km/h", `${roues} roue(s) dessus, vitesse perdue ${f(kmh(12.5 - k.vx))} km/h, cap dévié de ${f(deg(k.cap - cap0), 2)} degrés`);
}
{
  // Deux roues gauches dans l'herbe en ligne droite.
  const i = piste.n - 90;
  const k = placer(creerEtat(), piste, i * piste.pas, -(piste.demiLargeur[i] + 0.15));
  k.vx = 12.5;
  const cap0 = k.cap;
  simuler(k, { direction: 0, gaz: 0.5, frein: 0 }, 1, piste);
  ligne("1 s deux roues dans l'herbe à 45 km/h", `sols ${k.solRoues.join("")}, vitesse perdue ${f(kmh(12.5 - k.vx))} km/h, cap dévié de ${f(deg(k.cap - cap0), 1)} degrés (négatif : vers l'herbe)`);
}
{
  const i = piste.n - 90;
  const herbe = placer(creerEtat(), piste, i * piste.pas, -(piste.demiLargeur[i] + 3));
  herbe.vx = 12.5;
  const x = herbe.x;
  const z = herbe.z;
  simuler(herbe, { direction: 0, gaz: 0, frein: 1 }, 6, piste);
  ligne("freinage à fond dans l'herbe, 45 km/h", `arrêt en ${f(Math.hypot(herbe.x - x, herbe.z - z))} m`);
}

// Tours au pilote automatique.
{
  const k = placer(creerEtat(), piste, piste.longueur - 12, 1.5);
  const chrono = creerChrono(piste);
  const piloter = creerPilote(piste, cfg);
  const temps = [];
  let hors = 0;
  let glisse = 0;
  let pas = 0;
  for (let t = 0; t < 330; t += DT) {
    avancer(k, piloter(k), cfg, piste, DT);
    const ev = majChrono(chrono, k.s, DT);
    if (ev?.type === "tour") temps.push(ev.temps);
    if (k.horsPiste) hors++;
    glisse += k.glisse;
    pas++;
  }
  ligne("pilote automatique", `tours ${temps.map(formaterTemps).join(", ")} ; hors piste ${f(hors * DT)} s ; glisse moyenne ${f((glisse / pas) * 100)} %`);
}
