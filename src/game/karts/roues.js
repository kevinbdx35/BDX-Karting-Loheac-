// Roues du kart : pneu slick, jante à deux lèvres et voile ajouré, moyeu boulonné.
// Formes génériques, sans reproduire un modèle précis.
//
// Repère de la roue : axe de rotation z, z vers l'extérieur du kart.

import * as THREE from "three";
import { V, boulon, reunir, tourner } from "./outils.js";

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

const T = Math.PI * 2;
const JANTE = 0.0715; // rayon des lèvres, le même à l'avant et à l'arrière

// `moyeu` : [rayon, z intérieur, z extérieur].
// `arbre` : rayon de l'arbre qui traverse le voile, 0 pour un moyeu fermé.
export function construireRoue(M, { rayon: R, largeur, moyeu, arbre = 0 }) {
  const w = largeur / 2;
  // Pneu : talon pris sous la lèvre, flanc bombé, épaule ronde, bande plate.
  const flanc = [[0.066, 0.8, 0.02], [0.073, 0.87, 0.06]];
  const h = R - 0.073;
  for (const [f, z, v] of [[0.14, 0.945, 0.12], [0.3, 0.99, 0.19], [0.46, 1, 0.25], [0.62, 0.985, 0.29], [0.76, 0.945, 0.32], [0.87, 0.885, 0.34], [0.945, 0.81, 0.36], [0.985, 0.72, 0.38], [1, 0.6, 0.41]]) flanc.push([0.073 + h * f, z, v]);
  const pneu = tour([...flanc.map(([r, z, v]) => [r, -z * w, v]), ...flanc.reverse().map(([r, z, v]) => [r, z * w, 1 - v])], 42);

  // Jante : lèvres et fût d'une seule surface, puis voile coulé à six ouvertures. Le
  // voile est décalé vers l'extérieur : de l'intérieur du kart, on voit un fût profond.
  const l = 0.86 * w; // face extérieure des lèvres
  const d = 0.2 * w; // milieu du voile
  const t = arbre || 0.004;
  const fut = tour(
    [
      [0.064, l - 0.012], [0.071, l - 0.008], [JANTE, l - 0.004], [0.0705, l - 0.0005], [0.0685, l], [0.065, l - 0.003], [0.0625, l - 0.01],
      [0.0605, d + 0.022], [0.059, d + 0.012], [0.056, d + 0.006], [0.0535, d + 0.0045], [0.0535, d - 0.0045], [0.056, d - 0.006], [0.059, d - 0.012], [0.0605, d - 0.022],
      [0.0625, 0.01 - l], [0.065, 0.003 - l], [0.0685, -l], [0.0705, 0.0005 - l], [JANTE, 0.004 - l], [0.071, 0.008 - l], [0.064, 0.012 - l],
    ],
    32,
  );
  const disque = new THREE.Shape().absarc(0, 0, 0.0555, 0, T, false);
  disque.holes.push(new THREE.Path().absarc(0, 0, t, 0, T, true));
  for (let k = 0; k < 6; k++) {
    // Ouverture en haricot, entre le moyeu et le fût.
    const [a0, a1] = [-0.3, 0.3].map((e) => ((k + 0.5) / 6) * T + e);
    const [r0, r1] = [0.0425, 0.0505];
    const ronde = (a, rc, debut) => [Math.cos(a) * rc, Math.sin(a) * rc, (r1 - r0) / 2, debut, debut - Math.PI, true];
    const trou = new THREE.Path().absarc(0, 0, r1, a1, a0, true);
    trou.absarc(...ronde(a0, (r0 + r1) / 2, a0));
    trou.absarc(0, 0, r0, a0, a1, false);
    trou.absarc(...ronde(a1, (r0 + r1) / 2, a1 + Math.PI));
    disque.holes.push(trou);
  }
  const voile = new THREE.ExtrudeGeometry(disque, { depth: 0.005, bevelEnabled: true, bevelThickness: 0.0015, bevelSize: 0.0012, bevelOffset: -0.0012, bevelSegments: 1, curveSegments: 4 }).translate(0, 0, d - 0.0025);

  // Moyeu, sa bride contre le voile, trois goujons et leurs écrous freinés, valve.
  const [rm, z0, z1] = moyeu;
  const acier = [];
  const sombre = [];
  const bride = 0.0395;
  acier.push(tourner([[0, z0], [rm * 0.94, z0], [rm, z0 + 0.0015], [rm, d - 0.0115], [bride, d - 0.0115], [bride, d - 0.004]], 24));
  if (arbre) {
    // Roue arrière : l'arbre claveté dépasse du moyeu, arrêté par son anneau.
    acier.push(tourner([[0.029, d + 0.003], [0.029, z1 - 0.002], [0.0275, z1], [0.0195, z1]], 24));
    sombre.push(tourner([[0.0225, z1], [0.0225, z1 + 0.0025], [0.0196, z1 + 0.0025]], 20));
  } else {
    // Roue avant folle : roulement, rondelle et écrou de fusée au bout de l'axe.
    acier.push(tourner([[rm, d + 0.003], [rm, z1 - 0.0045], [rm - 0.0015, z1 - 0.003], [rm - 0.004, z1 - 0.003], [rm - 0.004, z1 - 0.006], [0.0125, z1 - 0.006]], 28));
    sombre.push(tourner([[rm - 0.0045, z1 - 0.0055], [0.011, z1 - 0.0045], [0, z1 - 0.0045]], 24));
    acier.push(boulon(V(0, 0, z1 - 0.0045), V(0, 0, 1), 0.0098, { rondelle: 0.0135, filet: 0.007 }));
  }
  for (let k = 0; k < 3; k++) {
    const a = (k / 3) * T;
    const [x, y] = [Math.cos(a) * 0.0335, Math.sin(a) * 0.0335];
    acier.push(boulon(V(x, y, d + 0.004), V(0, 0, 1), 0.0074, { rondelle: 0.0094, filet: 0.0065 }));
    sombre.push(rond(0.0076, 0.007, d - 0.0148, 6).translate(x, y, 0));
  }
  // Valve : pied en caoutchouc dans le fût, corps en laiton terni, bouchon.
  const va = Math.PI / 6;
  const valve = (r0, r1, e, z) => new THREE.CylinderGeometry(r1, r0, e, 12).rotateX(Math.PI / 2).rotateX(0.16).translate(0, -0.0558, z).rotateZ(va);
  sombre.push(valve(0.0062, 0.0042, 0.008, d + 0.0105), valve(0.0039, 0.0036, 0.008, d + 0.0285));
  acier.push(valve(0.0031, 0.0031, 0.013, d + 0.0195));
  // Masses d'équilibrage collées dans le fût.
  for (const k of [0, 1, 2]) acier.push(new THREE.BoxGeometry(0.0022, 0.009, 0.016).translate(0.0602, 0, (l + d) / 2 + 0.004).rotateZ(2.3 + k * 0.17));

  const groupe = new THREE.Group();
  groupe.add(new THREE.Mesh(pneu, M.pneu), new THREE.Mesh(reunir([fut, voile]), M.jante), new THREE.Mesh(reunir(acier), M.acier), new THREE.Mesh(reunir(sombre), M.plastique));
  return groupe;
}
