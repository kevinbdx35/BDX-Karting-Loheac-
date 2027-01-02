// Roues du kart : pneu slick, jante à deux lèvres et voile boulonné, moyeu.
// Formes génériques, sans reproduire un modèle précis.
//
// Repère de la roue : axe de rotation z, z vers l'extérieur du kart.

import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

// Solide de révolution d'axe z. `profil` : [rayon, z, v], parcouru en laissant
// la matière du côté du petit rayon quand z augmente. `v`, facultatif, place le
// point dans la largeur de la texture.
function tour(profil, secteurs) {
  const g = new THREE.LatheGeometry(profil.map(([r, z]) => new THREE.Vector2(r, z)), secteurs);
  const uv = g.attributes.uv;
  if (profil[0].length > 2) for (let i = 0; i < uv.count; i++) uv.setY(i, profil[i % profil.length][2]);
  return g.rotateX(Math.PI / 2);
}
const rond = (r, e, z, n = 16) => new THREE.CylinderGeometry(r, r, e, n).rotateX(Math.PI / 2).translate(0, 0, z);

const JANTE = 0.0715; // rayon des lèvres, le même à l'avant et à l'arrière

// `moyeu` : [rayon, z intérieur, z extérieur].
// `arbre` : rayon de l'arbre qui traverse le voile, 0 pour un moyeu fermé.
export function construireRoue(M, { rayon: R, largeur, moyeu, arbre = 0 }) {
  const w = largeur / 2;
  // Pneu : talon pris sous la lèvre, flanc bombé, épaule ronde, bande plate.
  const flanc = [[0.066, 0.8, 0.02], [0.073, 0.87, 0.06]];
  const h = R - 0.073;
  for (const [f, z, v] of [[0.14, 0.945, 0.12], [0.3, 0.99, 0.19], [0.46, 1, 0.25], [0.62, 0.985, 0.29], [0.76, 0.945, 0.32], [0.87, 0.885, 0.34], [0.945, 0.81, 0.36], [0.985, 0.72, 0.38], [1, 0.6, 0.41]]) flanc.push([0.073 + h * f, z, v]);
  const pneu = tour([...flanc.map(([r, z, v]) => [r, -z * w, v]), ...flanc.reverse().map(([r, z, v]) => [r, z * w, 1 - v])], 40);

  // Jante : lèvres, fût creux et voile, d'une seule surface fermée. Le voile est
  // décalé vers l'extérieur : de l'intérieur du kart, on voit un fût profond.
  const l = 0.86 * w; // face extérieure des lèvres
  const d = 0.2 * w; // milieu du voile
  const t = arbre || 0.004;
  const jante = tour(
    [
      [0.064, l - 0.012], [0.071, l - 0.008], [JANTE, l - 0.004], [0.0705, l - 0.0005], [0.0685, l], [0.065, l - 0.003], [0.062, l - 0.012],
      [0.0605, d + 0.018], [0.0585, d + 0.009], [0.054, d + 0.005], [0.05, d + 0.004], [t, d + 0.004],
      [t, d - 0.004], [0.05, d - 0.004], [0.055, d - 0.005], [0.059, d - 0.01], [0.0605, d - 0.02],
      [0.062, 0.012 - l], [0.065, 0.003 - l], [0.0685, -l], [0.0705, 0.0005 - l], [JANTE, 0.004 - l], [0.071, 0.008 - l], [0.064, 0.012 - l],
    ],
    32,
  );

  // Moyeu, sa bride contre le voile, trois goujons et leurs écrous, valve.
  const [rm, z0, z1] = moyeu;
  const pieces = [rond(rm, z1 - z0, (z0 + z1) / 2, 18), rond(0.043, 0.007, d - 0.0075, 24)];
  for (let k = 0; k < 3; k++) {
    const a = (k / 3) * Math.PI * 2;
    const place = (g) => pieces.push(g.translate(Math.cos(a) * 0.035, Math.sin(a) * 0.035, 0));
    place(rond(0.0038, 0.036, d, 8));
    place(rond(0.0072, 0.007, d + 0.0075, 6));
    place(rond(0.0076, 0.009, d - 0.0155, 6));
  }
  pieces.push(rond(0.0032, 0.026, d + 0.02, 8).translate(0.0545, 0, 0));

  const groupe = new THREE.Group();
  groupe.add(new THREE.Mesh(pneu, M.pneu), new THREE.Mesh(jante, M.jante), new THREE.Mesh(mergeGeometries(pieces), M.acier));
  return groupe;
}
