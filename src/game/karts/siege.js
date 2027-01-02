// Siège baquet du kart : une coque mince d'un seul tenant, moulée autour du
// bassin et des côtes, posée devant l'arbre arrière.
//
// Repère du kart : x vers l'avant, y vers le haut, z vers la droite.

import * as THREE from "three";
import { nappe } from "./pilote.js";

// Ligne médiane, du bord avant de l'assise au haut du dossier :
// [x, y, demi-largeur, hauteur des flancs].
const LIGNE = [
  [0.075, 0.128, 0.165, 0.012],
  [0.02, 0.1, 0.182, 0.035],
  [-0.08, 0.083, 0.196, 0.075],
  [-0.2, 0.083, 0.203, 0.14],
  [-0.305, 0.112, 0.205, 0.185],
  [-0.362, 0.19, 0.206, 0.175],
  [-0.412, 0.285, 0.208, 0.15],
  [-0.468, 0.38, 0.21, 0.125],
  [-0.522, 0.465, 0.2, 0.085],
  [-0.56, 0.53, 0.165, 0.04],
];
const EPAISSEUR = 0.0045; // demi-épaisseur de la coque
const profil = new THREE.CatmullRomCurve3(LIGNE.map(([x, y]) => new THREE.Vector3(x, y, 0)));
const formes = new THREE.CatmullRomCurve3(LIGNE.map(([, , l, h]) => new THREE.Vector3(l, h, 0)));
const c0 = new THREE.Vector3();
const t0 = new THREE.Vector3();
const f0 = new THREE.Vector3();

// Point de la coque sans épaisseur : `l` va d'un flanc (-1) à l'autre (1).
function peau(l, s, cible) {
  const t = THREE.MathUtils.clamp(s, 0, 1);
  profil.getPoint(t, c0);
  profil.getTangent(t, t0);
  formes.getPoint(t, f0);
  const a = Math.min(1, Math.abs(l));
  // Le fond reste plat, puis la coque remonte franchement sur les côtés.
  const leve = f0.y * Math.pow(a, 3.4);
  const z = Math.sign(l) * f0.x * (1 - Math.pow(1 - a, 1.7));
  // Vers le pilote : perpendiculaire à la ligne, du côté de l'occupant.
  return cible.set(c0.x + t0.y * leve, c0.y - t0.x * leve, z);
}

const p = new THREE.Vector3();
const q = new THREE.Vector3();
const du = new THREE.Vector3();
const dv = new THREE.Vector3();

export function construireSiege(mat) {
  // `u` fait le tour de la tranche : face intérieure, bord, face extérieure.
  const point = (u, v, cible) => {
    const angle = u * Math.PI * 2;
    const l = Math.cos(angle);
    const s = THREE.MathUtils.clamp(v, 0, 1);
    const li = l * 0.998;
    const h = 1e-3;
    du.copy(peau(li + h, s, p)).sub(peau(li - h, s, q));
    const sn = THREE.MathUtils.clamp(s, 0.002, 0.998);
    dv.copy(peau(li, sn + h, p)).sub(peau(li, sn - h, q));
    du.cross(dv).normalize();
    // L'épaisseur s'annule aux deux bouts : bords fermés et arrondis.
    const bout = Math.sqrt(Math.min(1, Math.min(s, 1 - s) / 0.012));
    const e = EPAISSEUR * bout * Math.tanh(7 * Math.sin(angle));
    peau(l, s, cible);
    return cible.addScaledVector(du, -e);
  };
  return nappe(point, 44, 30, mat);
}
