// Mini-carte : le tracé dessiné est celui de la piste, et le marqueur se pose
// exactement où se trouve le kart, orienté comme lui.

import { LOHEAC } from "../src/game/track/data/loheac.js";
import { construirePiste } from "../src/game/track/track.js";
import { creerEtat, placer } from "../src/game/physics/kart.js";
import { dessinerCircuit, transformerMarqueur } from "../src/game/ui/mini-carte.js";
import { verifier, bilan } from "./helpers/verif.mjs";

console.log("Mini-carte");
const piste = construirePiste(LOHEAC);
const { cadre, chemin, ligne, fleches } = dessinerCircuit(piste);
const points = [...chemin.matchAll(/[ML](-?[\d.]+) (-?[\d.]+)/g)].map((m) => [Number(m[1]), Number(m[2])]);

// Distance d'un point au tracé dessiné, segment par segment.
function distanceAuTrace(x, z) {
  let min = Infinity;
  for (let i = 0; i < points.length; i++) {
    const [ax, az] = points[i];
    const [bx, bz] = points[(i + 1) % points.length];
    const [dx, dz] = [bx - ax, bz - az];
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
    min = Math.min(min, Math.hypot(ax + dx * t - x, az + dz * t - z));
  }
  return min;
}

// Relit la transformation comme le ferait le navigateur : position en mètres, cap.
function relire(etat) {
  const [, px, pz, cap] = transformerMarqueur(cadre, etat).match(/translate\((.+)%, (.+)%\) rotate\((.+)rad\)/).map(Number);
  return { x: cadre[0] + (px / 100) * cadre[2], z: cadre[1] + (pz / 100) * cadre[3], cap };
}
const ecartAngle = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));

let trace = 0;
for (let i = 0; i < piste.n; i++) trace = Math.max(trace, distanceAuTrace(piste.x[i], piste.z[i]));
verifier(trace < 0.15, `le tracé dessiné suit l'axe de la piste (écart maximal ${(trace * 100).toFixed(0)} cm)`);
verifier(points.every(([x, z]) => x > cadre[0] && x < cadre[0] + cadre[2] && z > cadre[1] && z < cadre[1] + cadre[3]), "tout le circuit tient dans le cadre");

const etat = creerEtat();
function controler(s, d = 0) {
  placer(etat, piste, s, d);
  const m = relire(etat);
  const p = piste.point(s);
  return { place: Math.hypot(m.x - etat.x, m.z - etat.z), axe: Math.abs(distanceAuTrace(m.x, m.z) - Math.abs(d)), cap: ecartAngle(m.cap, Math.atan2(p.tz, p.tx)) };
}
const bon = (c) => c.place < 0.02 && c.axe < 0.2 && c.cap < 0.01;

const depart = relire(placer(etat, piste, 0));
verifier(Math.hypot(depart.x - (ligne.x1 + ligne.x2) / 2, depart.z - (ligne.y1 + ligne.y2) / 2) < 0.02, "sur la ligne de départ, le marqueur est sur le trait");

// Virages et lignes droites, reconnus à la courbure de la piste.
const virages = [];
const droites = [];
for (let i = 0, debut = 0; i <= piste.n; i++) {
  const courbe = (k) => Math.abs(piste.courbure[k % piste.n]) > 1 / 40;
  if (i === piste.n || courbe(i) !== courbe(debut)) {
    if (i - debut >= 6) (courbe(debut) ? virages : droites).push(((debut + i) / 2) * piste.pas);
    debut = i;
  }
}
verifier(virages.length >= 8 && virages.every((s) => bon(controler(s))), `position et orientation exactes dans les ${virages.length} virages`);
verifier(droites.length >= 5 && droites.every((s) => bon(controler(s))), `position et orientation exactes dans les ${droites.length} portions droites`);

let pire = 0;
for (let s = 0; s < piste.longueur; s += 1) pire = Math.max(pire, controler(s).place, controler(s, 3).place);
verifier(pire < 0.02, `aucun décalage sur un tour complet (${(pire * 1000).toFixed(0)} mm au plus)`);

const sens = fleches.every((f) => ecartAngle((f.angle * Math.PI) / 180, piste.point(f.s).cap) < 0.05);
verifier(fleches.length === 4 && sens, "quatre flèches indiquent le sens de circulation");
verifier(fleches.every((f) => distanceAuTrace(f.x, f.z) > piste.demiLargeur[0] + 3), "les flèches ne touchent pas la piste");

bilan("Mini-carte");
