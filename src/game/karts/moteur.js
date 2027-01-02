// Groupe motopropulseur du kart : petit 4 temps de location, échappement,
// chaîne et frein. Formes génériques, sans reproduire un modèle précis.
//
// Repère du kart : x vers l'avant, y vers le haut, z vers la droite. Les pièces
// fixes sont rendues à plat dans une liste : le modèle les réunit par matériau.
// Les pièces tournantes sont à part, centrées sur leur axe.

import * as THREE from "three";
import { construireChaine } from "./chaine.js";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const T = Math.PI * 2;

// `essieu` : position en x de l'arbre arrière ; il tourne à 14 cm du sol.
export function piecesMoteur(M, essieu) {
  const pieces = [];
  const arbre = new THREE.Group(); // arbre arrière, couronne, disque
  const pignon = new THREE.Group();
  const creer = (geo, mat, x, y, z) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    return m;
  };
  const poser = (geo, mat, x = 0, y = 0, z = 0) => {
    const m = creer(geo, mat, x, y, z);
    pieces.push(m);
    return m;
  };
  const surArbre = (geo, mat, z, x = 0, y = 0) => arbre.add(creer(geo, mat, x, y, z));
  const moulee = (l, h, p, r) => new RoundedBoxGeometry(l, h, p, 2, r);
  // Cylindre d'axe z (pièces tournantes) ou pièce de révolution d'axe z.
  const rond = (r, e, n = 20) => new THREE.CylinderGeometry(r, r, e, n).rotateX(Math.PI / 2);
  // Profils donnés du centre vers le bord, retournés pour que la face regarde
  // vers l'extérieur.
  const tour = (profil, n = 24) => new THREE.LatheGeometry([...profil].reverse().map(([r, y]) => new THREE.Vector2(r, y)), n).rotateX(Math.PI / 2);
  const conduit = (points, r, n = 20, cotes = 10) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), n, r, cotes);

  // Bloc : carter en aluminium sur sa platine, couvercle latéral boulonné.
  const X = -0.3;
  const Z = 0.375;
  poser(moulee(0.27, 0.014, 0.17, 0.005), M.acier, X, 0.092, Z);
  poser(moulee(0.2, 0.125, 0.15, 0.022), M.fonte, X, 0.16, Z);
  poser(tour([[0.001, 0.03], [0.05, 0.03], [0.062, 0.022], [0.066, 0]]), M.fonte, X - 0.02, 0.155, Z - 0.1).rotation.y = Math.PI;
  for (let k = 0; k < 6; k++) poser(rond(0.006, 0.008, 6), M.acier, X - 0.02 + 0.055 * Math.cos((k / 6) * T), 0.155 + 0.055 * Math.sin((k / 6) * T), Z - 0.122);
  poser(new THREE.CylinderGeometry(0.011, 0.011, 0.02, 8), M.carrosserie, X + 0.085, 0.228, Z - 0.03); // jauge d'huile

  // Cylindre incliné vers l'avant : ailettes, culasse, cache-culbuteurs, bougie.
  const pente = -0.44;
  const base = V(X + 0.03, 0.2, Z);
  const axe = V(0, 1, 0).applyAxisAngle(V(0, 0, 1), pente);
  const surAxe = (geo, mat, h, z = 0) => {
    const m = poser(geo, mat);
    m.position.copy(base).addScaledVector(axe, h);
    m.position.z += z;
    m.rotation.z = pente;
    return m;
  };
  surAxe(new THREE.CylinderGeometry(0.043, 0.047, 0.14, 16), M.moteur, 0.06);
  for (let k = 0; k < 8; k++) surAxe(moulee(0.128 - 0.01 * Math.abs(k - 5) * 0.5, 0.0045, 0.142, 0.0022), M.fonte, 0.026 + k * 0.0125);
  surAxe(moulee(0.1, 0.034, 0.118, 0.012), M.moteur, 0.137);
  for (const [dx, dz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
    const v = surAxe(new THREE.CylinderGeometry(0.0055, 0.0055, 0.008, 6), M.acier, 0.155, dz * 0.045);
    v.position.addScaledVector(V(Math.cos(pente), Math.sin(pente), 0), dx * 0.037);
  }
  poser(conduit([V(-0.185, 0.3, Z - 0.055), V(-0.165, 0.335, Z - 0.075), V(-0.24, 0.35, Z - 0.085), V(-0.33, 0.27, Z - 0.085)], 0.0038, 18, 6), M.plastique); // fil de bougie
  poser(new THREE.SphereGeometry(0.011, 8, 6), M.plastique, -0.186, 0.298, Z - 0.055);

  // Ventilateur et lanceur, côté extérieur : carter coloré, grille, poignée.
  const zl = Z + 0.078;
  poser(tour([[0.001, 0.03], [0.05, 0.03], [0.052, 0.024], [0.078, 0.02], [0.09, 0.008], [0.092, -0.012]], 28), M.carrosserie, X, 0.185, zl);
  poser(rond(0.047, 0.004), M.plastique, X, 0.185, zl + 0.031);
  for (const r of [0.018, 0.031, 0.044]) poser(new THREE.TorusGeometry(r, 0.0022, 5, 22), M.acier, X, 0.185, zl + 0.034);
  for (let k = 0; k < 10; k++) {
    const fente = poser(moulee(0.022, 0.006, 0.004, 0.0018), M.plastique, X + 0.066 * Math.cos((k / 10) * T), 0.185 + 0.066 * Math.sin((k / 10) * T), zl + 0.022);
    fente.rotation.z = (k / 10) * T;
  }
  poser(moulee(0.05, 0.014, 0.016, 0.006), M.plastique, X + 0.07, 0.262, zl + 0.012).rotation.z = -0.6;

  // Réservoir du moteur, bouchon, et pattes qui le tiennent.
  poser(moulee(0.2, 0.082, 0.165, 0.032), M.plastique, X - 0.085, 0.365, Z + 0.005);
  poser(moulee(0.206, 0.007, 0.171, 0.003), M.plastique, X - 0.085, 0.362, Z + 0.005); // joint des deux coques
  poser(new THREE.CylinderGeometry(0.021, 0.023, 0.018, 12), M.carrosserie, X - 0.12, 0.413, Z + 0.02);
  for (const dx of [-0.15, -0.03]) for (const dz of [-0.045, 0.045]) poser(moulee(0.012, 0.13, 0.018, 0.004), M.moteur, X + dx, 0.27, Z + dz);

  // Admission : carburateur, filtre à air nervuré.
  poser(rond(0.019, 0.05, 12), M.fonte, -0.17, 0.235, Z + 0.06);
  poser(moulee(0.085, 0.1, 0.115, 0.018), M.plastique, -0.13, 0.285, Z + 0.035);
  for (let k = 0; k < 5; k++) poser(moulee(0.006, 0.075, 0.1, 0.0025), M.plastique, -0.156 + k * 0.013, 0.298, Z + 0.035).scale.y = 1.25;
  poser(new THREE.CylinderGeometry(0.009, 0.012, 0.014, 8), M.acier, -0.13, 0.342, Z + 0.035);

  // Échappement : coude, pot aux bouts bombés cerclé de deux colliers, sortie.
  poser(conduit([V(-0.3, 0.27, Z - 0.05), V(-0.36, 0.285, Z - 0.065), V(-0.45, 0.275, Z - 0.05), V(-0.52, 0.29, Z - 0.02)], 0.0135, 22), M.echappement);
  const long = 0.2;
  const pot = [[0.001, 0], [0.024, 0.003], [0.04, 0.014], [0.044, 0.028], [0.044, long - 0.028], [0.04, long - 0.014], [0.024, long - 0.003], [0.001, long]];
  const corps = poser(new THREE.LatheGeometry(pot.map(([r, y]) => new THREE.Vector2(r, y)), 20), M.echappement, -0.5, 0.29, Z - 0.02);
  corps.rotation.z = Math.PI / 2 + 0.06;
  for (const d of [0.045, 0.155]) {
    const collier = poser(new THREE.CylinderGeometry(0.0458, 0.0458, 0.011, 20), M.acier, -0.5 - d * Math.cos(0.06), 0.29 - d * Math.sin(0.06), Z - 0.02);
    collier.rotation.z = Math.PI / 2 + 0.06;
    poser(moulee(0.01, 0.11, 0.02, 0.003), M.acier, -0.5 - d, 0.215, Z - 0.02);
  }
  poser(conduit([V(-0.69, 0.279, Z - 0.02), V(-0.725, 0.275, Z - 0.02), V(-0.755, 0.258, Z - 0.012)], 0.0125, 10), M.echappement);
  poser(new THREE.CircleGeometry(0.0105, 10).rotateY(-Math.PI / 2), M.plastique, -0.7552, 0.258, Z - 0.012);

  // Transmission : pignon, couronne dentée, chaîne, protège-chaîne.
  const zc = 0.27;
  const roueDentee = (dents, r, trous, e) => {
    const s = new THREE.Shape();
    for (let k = 0; k < dents * 4; k++) {
      const a = (k / (dents * 4)) * T;
      const R = k % 4 < 2 ? r + 0.004 : r - 0.003;
      if (k) s.lineTo(Math.cos(a) * R, Math.sin(a) * R);
      else s.moveTo(R, 0);
    }
    for (let k = 0; k < trous; k++) {
      const a = (k / trous) * T;
      s.holes.push(new THREE.Path().absarc(Math.cos(a) * r * 0.64, Math.sin(a) * r * 0.64, r * 0.2, 0, T, true));
    }
    return new THREE.ExtrudeGeometry(s, { depth: e, bevelEnabled: false, curveSegments: 6 }).translate(0, 0, -e / 2);
  };
  const rc = 0.082;
  const rp = 0.03;
  const xp = X + 0.01;
  const yp = 0.15;
  const dents = [38, 13];
  arbre.position.set(essieu, 0.14, 0);
  surArbre(roueDentee(dents[0], rc, 6, 0.006), M.acier, zc);
  surArbre(rond(0.03, 0.03), M.moteur, zc);
  pignon.position.set(xp, yp, zc);
  pignon.add(creer(roueDentee(dents[1], rp, 3, 0.006), M.acier, 0, 0, 0));
  // Arbre : ses clavettes et ses bagues à vis rendent la rotation lisible.
  surArbre(rond(0.02, 1.2, 16), M.acier, 0);
  for (const z of [-0.33, 0]) {
    surArbre(moulee(0.008, 0.007, 0.09, 0.002), M.moteur, z, 0, 0.0195);
    surArbre(rond(0.028, 0.016), M.moteur, z + 0.07);
    surArbre(new THREE.CylinderGeometry(0.0045, 0.0045, 0.012, 6), M.acier, z + 0.07, 0, 0.03);
  }
  // Contour de la chaîne : deux brins et deux arcs.
  const d = Math.hypot(xp - essieu, yp - 0.14);
  const incl = Math.atan2(yp - 0.14, xp - essieu);
  const beta = Math.acos((rc - rp) / d);
  const point = (cx, cy, r, a) => V(cx + r * Math.cos(a), cy + r * Math.sin(a), zc);
  const arc = (cx, cy, r, a0, a1, n) => Array.from({ length: n + 1 }, (_, i) => point(cx, cy, r, a0 + ((a1 - a0) * i) / n));
  const tourChaine = [...arc(essieu, 0.14, rc, incl + beta, incl + T - beta, 14), ...arc(xp, yp, rp, incl - beta, incl + beta, 6)];
  const chaine = construireChaine(tourChaine, (T * rc) / dents[0], M.moteur);
  poser(moulee(d * 0.95, 0.012, 0.034, 0.004), M.plastique, (xp + essieu) / 2, 0.232, zc).rotation.z = -0.13;
  poser(moulee(d * 0.9, 0.05, 0.004, 0.0018), M.plastique, (xp + essieu) / 2, 0.208, zc - 0.016).rotation.z = -0.13;

  // Frein : disque percé, moyeu, étrier, à gauche du siège ; paliers de l'arbre.
  // Disque et moyeu tournent, l'étrier et les paliers sont fixes.
  const zf = -0.235;
  const disque = new THREE.Shape().absarc(0, 0, 0.082, 0, T, false);
  disque.holes.push(new THREE.Path().absarc(0, 0, 0.04, 0, T, true));
  for (let k = 0; k < 12; k++) disque.holes.push(new THREE.Path().absarc(Math.cos((k / 12) * T) * 0.062, Math.sin((k / 12) * T) * 0.062, 0.0062, 0, T, true));
  surArbre(new THREE.ExtrudeGeometry(disque, { depth: 0.006, bevelEnabled: false, curveSegments: 10 }).translate(0, 0, -0.003), M.acier, zf);
  surArbre(rond(0.042, 0.012), M.moteur, zf);
  surArbre(rond(0.03, 0.03), M.moteur, zf);
  for (const c of [-1, 1]) {
    poser(moulee(0.06, 0.062, 0.018, 0.006), M.carrosserie, essieu - 0.062, 0.17, zf + c * 0.014);
    poser(rond(0.032, 0.036), M.moteur, essieu, 0.14, c * 0.44);
    poser(moulee(0.085, 0.05, 0.02, 0.008), M.acier, essieu, 0.118, c * 0.44);
  }
  return { pieces, arbre, pignon, chaine, rayonCouronne: rc, rapport: dents[0] / dents[1] };
}
