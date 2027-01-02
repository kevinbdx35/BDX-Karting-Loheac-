// Siège baquet du kart : une coque mince d'un seul tenant, moulée autour du
// bassin et des côtes, posée devant l'arbre arrière. Sa face intérieure est lisse ;
// l'extérieur porte le bord roulé, les nervures de raidissement et les bossages des
// quatre points de fixation.
//
// Repère du kart : x vers l'avant, y vers le haut, z vers la droite.

import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { ruban } from "./carrosserie.js";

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
const LONGUEUR = profil.getLength();
const c0 = new THREE.Vector3();
const t0 = new THREE.Vector3();
const t1 = new THREE.Vector3();
const f0 = new THREE.Vector3();

// Sens de relevage des flancs, lissé le long de la ligne. Pris au plus court, il tourne
// trop vite au pli de l'assise et du dossier : les flancs, plus hauts que le rayon du
// pli, s'y replieraient sur eux-mêmes.
const LISSE = 0.28; // demi-fenêtre, en part de la ligne
const SENS = Array.from({ length: 201 }, (_, i) => {
  const d = new THREE.Vector3();
  for (let k = -10; k <= 10; k++) {
    const t = THREE.MathUtils.clamp(i / 200 + (k / 10) * LISSE, 0, 1);
    d.addScaledVector(profil.getTangent(t, t0), (1 - (k / 10) ** 2) ** 2);
  }
  return d.normalize();
});

// Ligne de pied des flancs, arrondie de même : leur bord passe le pli sans cran.
const PIEDS = Array.from({ length: 201 }, (_, i) => {
  const t = i / 200;
  const large = Math.min(0.13, t, 1 - t);
  const [m, f] = [new THREE.Vector3(), new THREE.Vector3()];
  let poids = 0;
  for (let k = -10; k <= 10; k++) {
    const w = (1 - (k / 10) ** 2) ** 2;
    const u = THREE.MathUtils.clamp(t + (k / 10) * large, 0, 1);
    m.addScaledVector(profil.getPoint(u, t0), w);
    f.addScaledVector(formes.getPoint(u, t0), w);
    poids += w;
  }
  return m.divideScalar(poids).setZ(f.y / poids);
});

// Point de la coque sans épaisseur : `l` va d'un flanc (-1) à l'autre (1).
function peau(l, s, cible) {
  const t = THREE.MathUtils.clamp(s, 0, 1);
  profil.getPoint(t, c0);
  profil.getTangent(t, t0);
  formes.getPoint(t, f0);
  const a = Math.min(1, Math.abs(l));
  const k = Math.min(199, Math.floor(t * 200));
  const flanc = THREE.MathUtils.smoothstep(a, 0.82, 1);
  if (flanc) {
    t1.lerpVectors(PIEDS[k], PIEDS[k + 1], t * 200 - k);
    c0.x += (t1.x - c0.x) * flanc;
    c0.y += (t1.y - c0.y) * flanc;
    f0.y += (t1.z - f0.y) * flanc;
  }
  // Le fond reste plat, puis la coque remonte franchement sur les côtés.
  const leve = f0.y * Math.pow(a, 3.4);
  // L'assise et le dossier, où le pilote s'appuie, gardent la perpendiculaire exacte.
  t0.lerp(t1.lerpVectors(SENS[k], SENS[k + 1], t * 200 - k), THREE.MathUtils.smoothstep(a, 0.45, 0.8)).normalize();
  const z = Math.sign(l) * f0.x * (1 - Math.pow(1 - a, 1.7));
  // Vers le pilote : perpendiculaire à la ligne, du côté de l'occupant.
  return cible.set(c0.x + t0.y * leve, c0.y - t0.x * leve, z);
}

const p = new THREE.Vector3();
const q = new THREE.Vector3();
const du = new THREE.Vector3();
const dv = new THREE.Vector3();
const { smoothstep } = THREE.MathUtils;

// Normale sortante (dos et dessous du baquet) au point (l, s).
function dehors(l, s, cible) {
  const h = 1e-3;
  const sn = THREE.MathUtils.clamp(s, 0.002, 0.998);
  du.copy(peau(l + h, s, p)).sub(peau(l - h, s, q));
  dv.copy(peau(l, sn + h, p)).sub(peau(l, sn - h, q));
  return cible.crossVectors(du, dv).normalize();
}

// Fixations : deux sur les côtes, deux sous l'assise. [flanc, position].
const COTES = 0.9;
const ASSISE = 0.62;
export const FIXATIONS = [[COTES, 0.735], [ASSISE, 0.2]];

// Point de la face extérieure, au ras de la coque, et sa normale.
export function appuiSiege([l, s], cote) {
  const normale = dehors(l * cote, s, new THREE.Vector3());
  return { point: peau(l * cote, s, new THREE.Vector3()).addScaledVector(normale, EPAISSEUR + 0.0024), normale };
}

// Surépaisseur de la face extérieure, en mètres.
function matiere(l, s) {
  const a = Math.abs(l);
  const d = s * LONGUEUR;
  const fin = LONGUEUR - d;
  // Bord roulé sur tout le tour.
  // Largeur et hauteur du bord varient un peu : moulage, retouches et usure.
  const ecart = 0.5 * Math.sin(s * 23 + Math.sign(l)) + 0.5 * Math.sin(s * 51 + 2 * Math.sign(l));
  const tour = (1 + 0.16 * ecart) * Math.max(smoothstep(a, 0.932 + 0.012 * ecart, 0.975 + 0.006 * ecart), 1 - smoothstep(Math.min(d, fin), 0.008, 0.02));
  // Trois nervures montantes dans le dos, et deux plis près des côtes.
  const dos = smoothstep(s, 0.47, 0.54) * (1 - smoothstep(s, 0.86, 0.93));
  const nervure = Math.max(...[0, 0.3, 0.56].map((c) => 1 - smoothstep(Math.abs(a - c), 0.028, 0.062))) * dos;
  // Traverses basses sous l'assise.
  const assise = Math.max(...[0.13, 0.27].map((c) => 1 - smoothstep(Math.abs(s - c), 0.008, 0.018))) * (1 - smoothstep(a, 0.6, 0.72));
  const bossage = Math.max(...FIXATIONS.map(([fl, fs]) => 1 - smoothstep(Math.hypot((a - fl) * 0.24, (s - fs) * LONGUEUR), 0.02, 0.03)));
  return 0.0055 * tour + 0.0065 * nervure * (1 - tour) + 0.004 * assise * (1 - tour) + 0.0024 * bossage * (1 - tour);
}

// Répartit les mailles là où la forme change : bords et nervures.
function graduer(debut, fin, fins, grossier, fin_) {
  const g = [debut];
  while (g.at(-1) < fin - 1e-6) {
    const x = g.at(-1);
    g.push(Math.min(fin, x + (fins.some(([a, b]) => x >= a && x < b) ? fin_ : grossier)));
  }
  return g;
}

// Usure du bord des flancs, où l'on s'appuie pour monter et descendre.
export function usureSiege() {
  const rubans = [-1, 1].map((c) => {
    const ss = Array.from({ length: 15 }, (_, i) => 0.3 + i * 0.024);
    return ruban([0.9, 0.95, 0.995].map((l) => ss.map((s) => {
      const n = dehors(c * l * 0.998, s, new THREE.Vector3());
      return peau(c * l, s, new THREE.Vector3()).addScaledVector(n, -EPAISSEUR - 0.0012).toArray();
    })), { depart: 1 + c * 0.3 });
  });
  return mergeGeometries(rubans);
}

export function construireSiege(mat) {
  // `u` fait le tour de la tranche : face intérieure, bord, face extérieure.
  const point = (u, v, cible) => {
    const angle = u * Math.PI * 2;
    const l = Math.cos(angle);
    const s = THREE.MathUtils.clamp(v, 0, 1);
    dehors(l * 0.998, s, normale);
    // L'épaisseur s'annule aux deux bouts : bords fermés et arrondis.
    const bout = Math.sqrt(Math.min(1, Math.min(s, 1 - s) / 0.012));
    const face = Math.tanh(7 * Math.sin(angle));
    const e = EPAISSEUR * bout * face - (face < 0 ? -face * bout * matiere(l, s) : 0);
    peau(l, s, cible);
    return cible.addScaledVector(normale, -e);
  };
  const normale = new THREE.Vector3();
  // Face intérieure : 14 mailles suffisent. Extérieure : serrée sur les nervures.
  const interieur = Array.from({ length: 15 }, (_, i) => (i / 14) * 0.5);
  const ls = graduer(-1, 1, [[-1, -0.9], [-0.64, -0.48], [-0.38, -0.22], [-0.08, 0.08], [0.22, 0.38], [0.48, 0.64], [0.9, 1]], 0.09, 0.021);
  const us = [...interieur, ...ls.slice(1).map((l) => 1 - Math.acos(l) / (Math.PI * 2))];
  const vs = graduer(0, 1, [[0, 0.03], [0.11, 0.15], [0.25, 0.29], [0.46, 0.55], [0.85, 0.94], [0.97, 1]], 0.045, 0.011);
  const pos = [];
  const idx = [];
  const c = new THREE.Vector3();
  for (const [j, v] of vs.entries()) {
    for (const [i, u] of us.entries()) {
      point(u, v, c);
      pos.push(c.x, c.y, c.z);
      if (i && j) {
        const k = j * us.length + i;
        idx.push(k - us.length - 1, k - us.length, k, k - us.length - 1, k, k - 1);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  // Raccord de la première et de la dernière colonne : même normale.
  const n = g.attributes.normal;
  const m = us.length;
  for (let j = 0; j < vs.length; j++) {
    const [a, b] = [j * m, j * m + m - 1];
    p.fromBufferAttribute(n, a).add(q.fromBufferAttribute(n, b)).normalize();
    for (const k of [a, b]) n.setXYZ(k, p.x, p.y, p.z);
  }
  return new THREE.Mesh(g, mat);
}
