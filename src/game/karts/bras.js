// Membres du pilote : où se placent le coude et le genou quand la main suit le
// volant et que le pied suit la pédale. Partagé par le jeu et par le modeleur
// (tools/), pour que la pose de modelage soit exactement celle du volant droit.

import * as THREE from "three";

// Longueurs en mètres : épaule-coude et coude-poignet.
export const LONGUEURS = [0.33, 0.275];
// Articulation de l'épaule droite, dans le repère du kart.
export const EPAULE = [-0.398, 0.588, 0.181];
// Ce que l'épaule gagne vers l'avant quand la main s'éloigne.
export const AVANCE = 0.09;
// Jambe droite : hanche, genou et cheville (à l'ourlet), pied à plat.
export const HANCHE = [-0.18, 0.18, 0.094];
export const GENOU = [0.2, 0.335, 0.235];

// Volant très braqué, la main du bas ne reste pas figée sur la jante : elle
// glisse un peu vers le haut et roule autour d'elle, ce qui ménage le poignet.
// `tour` : braquage en radians, positif quand cette main descend.
const GLISSE = 0.07;
const ROULIS = 0.25;
const PRISE = 0.15; // rayon de la jante
export function tenirJante(main, cote, tour) {
  const bas = THREE.MathUtils.smoothstep(tour, 0.08, 0.42);
  main.position.set(cote * PRISE * Math.cos(GLISSE * bas), PRISE * Math.sin(GLISSE * bas), 0);
  main.rotation.set(0, cote * ROULIS * bas, cote * GLISSE * bas, "ZYX");
  return bas;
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

// Place le coude et, s'il le faut, avance l'épaule. `cote` : 1 à droite, -1 à
// gauche. `pli` reçoit la direction dans laquelle le coude pointe. `bas` (0 à 1) :
// la main est passée au bas du volant ; l'épaule s'ouvre et le coude se serre.
export function placerBras(main, cote, epaule, coude, pli, bas = 0) {
  const [l1, l2] = LONGUEURS;
  epaule.set(EPAULE[0] - 0.008 * bas, EPAULE[1], (EPAULE[2] + 0.014 * bas) * cote);
  d.subVectors(main, epaule);
  const manque = d.length() - (l1 + l2) * 0.965;
  if (manque > 0) epaule.addScaledVector(d.normalize(), Math.min(manque, AVANCE));
  // Le coude pend vers le bas, un peu écarté du corps.
  const ecart = 0.38 - 0.09 * bas;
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
