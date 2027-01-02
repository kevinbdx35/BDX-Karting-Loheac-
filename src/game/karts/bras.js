// Membres du pilote : où se placent le coude et le genou quand la main suit le
// volant et que le pied suit la pédale. Partagé par le jeu et par le modeleur
// (tools/), pour que la pose de modelage soit exactement celle du volant droit.

import * as THREE from "three";

// Longueurs en mètres : épaule-coude et coude-poignet.
export const LONGUEURS = [0.33, 0.275];
// Articulation de l'épaule droite, dans le repère du kart, volant droit.
export const EPAULE = [-0.378, 0.58, 0.178];
// Jambe droite : hanche, genou et cheville (à l'ourlet), pied à plat.
export const HANCHE = [-0.18, 0.18, 0.094];
export const GENOU = [0.2, 0.335, 0.235];

// Ce que fait le haut du corps quand le volant tourne, main par main. `tour` :
// braquage en radians, positif quand cette main descend. Tout part de zéro sans
// à-coup, volant droit, et croît jusqu'à la butée.
// - La main glisse un peu sur la jante et roule autour d'elle.
// - Le buste pivote autour de la colonne vertébrale, du côté de la main qui monte.
// - L'omoplate de ce côté avance ; l'autre épaule s'ouvre.
// - Le coude reste ouvert vers l'extérieur : du cockpit, l'avant-bras vient du
//   côté et sa flexion se lit.
// Amplitudes choisies à l'œil et au calcul des angles : ce ne sont pas des mesures.
const BUTEE = 0.44;
const PRISE = 0.15; // rayon de la jante
const GLISSE = { haut: -0.24, bas: 0.62 };
const ROULIS = { haut: -0.2, bas: 0.12 };
const ECART = { droit: 1.1, haut: 1.1, bas: 1.1 }; // du coude, depuis la verticale
const OMOPLATE = 0.034;
const PIVOT = 0.135; // du buste, en radians
const adouci = (t) => THREE.MathUtils.smoothstep(Math.abs(t), 0, BUTEE);
const selon = (c, tour) => (tour < 0 ? c.haut : c.bas) * adouci(tour);

export function tenirJante(main, cote, tour) {
  const g = selon(GLISSE, tour);
  main.position.set(cote * PRISE * Math.cos(g), PRISE * Math.sin(g), 0);
  main.rotation.set(0, cote * selon(ROULIS, tour), cote * g, "ZYX");
}

// Colonne vertébrale : par la hanche, le long du dos.
const COLONNE = new THREE.Vector3(-0.5505, 0.8348, 0);
const pivot = new THREE.Vector3();
const arbre = new THREE.Vector3();
const UN = new THREE.Vector3(1, 1, 1);
const quart = new THREE.Quaternion();
// Déplacement du buste, dans le repère du châssis. L'épaule qui recule reste
// contre le dossier : c'est l'autre qui s'en détache.
export function tournerBuste(braquage, matrice) {
  const a = -Math.sign(braquage) * PIVOT * adouci(braquage);
  pivot.set(-0.26, 0.3, Math.sign(braquage) * 0.17);
  quart.setFromAxisAngle(COLONNE, a);
  arbre.copy(pivot).sub(d.copy(pivot).applyQuaternion(quart));
  return matrice.compose(arbre, quart, UN);
}

const d = new THREE.Vector3();
// Articulation du milieu d'un membre de longueurs `l1` et `l2`, tendu de `a`
// vers `b`, qui plie du côté de `pli` (rendu perpendiculaire au membre).
function plier(a, b, l1, l2, pli, milieu) {
  d.subVectors(b, a);
  const l = Math.min(d.length(), (l1 + l2) * 0.999);
  d.normalize();
  pli.addScaledVector(d, -pli.dot(d)).normalize();
  const k = (l1 * l1 - l2 * l2 + l * l) / (2 * l);
  milieu.copy(a).addScaledVector(d, k).addScaledVector(pli, Math.sqrt(Math.max(0, l1 * l1 - k * k)));
}

// Place l'épaule et le coude. `cote` : 1 à droite, -1 à gauche ; `buste` : ce que
// rend tournerBuste. `pli` reçoit la direction dans laquelle le coude pointe.
export function placerBras(main, cote, epaule, coude, pli, tour = 0, buste = null) {
  const [l1, l2] = LONGUEURS;
  const monte = tour < 0 ? adouci(tour) : 0;
  const descend = tour > 0 ? adouci(tour) : 0;
  epaule.set(EPAULE[0], EPAULE[1], (EPAULE[2] + 0.012 * descend) * cote);
  if (buste) epaule.applyMatrix4(buste);
  d.subVectors(main, epaule).normalize();
  epaule.addScaledVector(d, OMOPLATE * monte);
  const ecart = ECART.droit + (ECART.haut - ECART.droit) * monte + (ECART.bas - ECART.droit) * descend;
  pli.set(0, -Math.cos(ecart), Math.sin(ecart) * cote);
  plier(epaule, main, l1, l2, pli, coude);
}

// Longueurs de la jambe, d'après sa pose de modelage.
const h0 = new THREE.Vector3(...HANCHE);
const g0 = new THREE.Vector3(...GENOU);
const CUISSE = h0.distanceTo(g0);
// Place le genou. `tibia` : longueur du genou à la cheville.
export function placerJambe(cheville, cote, tibia, hanche, genou, pli) {
  hanche.set(HANCHE[0], HANCHE[1], HANCHE[2] * cote);
  // Le genou reste dans le plan de la pose de modelage.
  pli.set(g0.x - h0.x, g0.y - h0.y, (g0.z - h0.z) * cote);
  plier(hanche, cheville, CUISSE, tibia, pli, genou);
}
// Longueur du tibia telle que le genou passe par GENOU, pied à plat.
export const longueurTibia = (cheville) => Math.hypot(cheville.x - GENOU[0], cheville.y - GENOU[1], Math.abs(cheville.z) - GENOU[2]);

const x = new THREE.Vector3();
const y = new THREE.Vector3();
const z = new THREE.Vector3();
const base = new THREE.Matrix4();
// Oriente un os de `a` vers `b` ; `pli` fixe sa rotation sur lui-même.
export function orienter(os, a, b, pli) {
  y.subVectors(b, a).normalize();
  z.copy(pli).addScaledVector(y, -pli.dot(y)).normalize();
  x.crossVectors(y, z);
  os.position.copy(a);
  os.quaternion.setFromRotationMatrix(base.makeBasis(x, y, z));
}
