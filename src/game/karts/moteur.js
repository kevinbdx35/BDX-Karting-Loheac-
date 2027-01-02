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
  // Tube d'acier tendu entre deux points.
  const tige = (a, b, r) => {
    const l = V(0, 0, 0).subVectors(b, a);
    const m = poser(new THREE.CylinderGeometry(r, r, l.length(), 12), M.acier);
    m.position.copy(a).addScaledVector(l, 0.5);
    m.quaternion.setFromUnitVectors(V(0, 1, 0), l.normalize());
  };
  const conduit = (points, r, n = 20, cotes = 10) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), n, r, cotes);

  // Bloc : carter en aluminium sur sa platine, couvercle latéral boulonné.
  const X = -0.3;
  const Z = 0.375;
  poser(moulee(0.235, 0.014, 0.17, 0.005), M.acier, X + 0.0175, 0.092, Z); // s'arrête avant le palier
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
  // Devant, posées sur le carter ; derrière, boulonnées à sa face arrière. Elles
  // laissent passer le coude d'échappement.
  for (const dz of [-0.01, 0.05]) {
    poser(moulee(0.012, 0.115, 0.018, 0.004), M.moteur, X - 0.045, 0.275, Z + dz);
    poser(moulee(0.008, 0.16, 0.022, 0.003), M.moteur, X - 0.104, 0.25, Z + dz);
    poser(new THREE.CylinderGeometry(0.0058, 0.0058, 0.007, 6).rotateZ(Math.PI / 2), M.acier, X - 0.111, 0.186, Z + dz);
  }

  // Admission : carburateur, filtre à air nervuré.
  poser(rond(0.019, 0.05, 12), M.fonte, -0.17, 0.235, Z + 0.06);
  poser(moulee(0.085, 0.1, 0.115, 0.018), M.plastique, -0.13, 0.285, Z + 0.035);
  for (let k = 0; k < 5; k++) poser(moulee(0.006, 0.075, 0.1, 0.0025), M.plastique, -0.156 + k * 0.013, 0.298, Z + 0.035).scale.y = 1.25;
  poser(new THREE.CylinderGeometry(0.009, 0.012, 0.014, 8), M.acier, -0.13, 0.342, Z + 0.035);

  // Échappement : coude, pot aux bouts bombés cerclé de deux colliers, sortie.
  poser(conduit([V(-0.3, 0.27, Z - 0.05), V(-0.36, 0.285, Z - 0.065), V(-0.45, 0.275, Z - 0.05), V(-0.52, 0.29, Z - 0.02)], 0.0135, 22), M.echappement);
  const long = 0.2;
  const pot = [[0.001, 0], [0.024, 0.003], [0.04, 0.014], [0.044, 0.028], [0.044, long - 0.028], [0.04, long - 0.014], [0.024, long - 0.003], [0.001, long]];
  const corps = poser(new THREE.LatheGeometry(pot.map(([r, y]) => new THREE.Vector2(r, y)), 32), M.echappement, -0.5, 0.29, Z - 0.02);
  corps.rotation.z = Math.PI / 2 + 0.06;
  for (const d of [0.045, 0.155]) {
    const collier = poser(new THREE.CylinderGeometry(0.0458, 0.0458, 0.011, 32), M.acier, -0.5 - d * Math.cos(0.06), 0.29 - d * Math.sin(0.06), Z - 0.02);
    collier.rotation.z = Math.PI / 2 + 0.06;
    poser(moulee(0.01, 0.11, 0.02, 0.003), M.acier, -0.5 - d, 0.215, Z - 0.02);
    poser(rond(0.006, 0.03, 6), M.moteur, -0.5 - d, 0.17, Z - 0.02);
  }
  // Berceau du silencieux : un rail sous les deux colliers, porté par le longeron.
  tige(V(-0.53, 0.17, Z - 0.02), V(-0.672, 0.17, Z - 0.02), 0.008);
  for (const x of [-0.605, -0.655]) tige(V(x, 0.08, 0.27), V(x, 0.17, Z - 0.02), 0.008);
  poser(conduit([V(-0.69, 0.279, Z - 0.02), V(-0.725, 0.275, Z - 0.02), V(-0.755, 0.258, Z - 0.012)], 0.0125, 10), M.echappement);
  poser(new THREE.CircleGeometry(0.0105, 10).rotateY(-Math.PI / 2), M.plastique, -0.7552, 0.258, Z - 0.012);

  // Transmission : pignon, couronne dentée, chaîne, protège-chaîne.
  // Dans l'espace entre le siège et le longeron droit.
  const zc = 0.235;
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
  // Bout d'arbre du moteur : il sort du couvercle et porte le pignon.
  pignon.add(creer(rond(0.0095, 0.046, 16), M.acier, 0, 0, 0.011), creer(rond(0.015, 0.014, 20), M.acier, 0, 0, 0), creer(rond(0.0125, 0.006, 6), M.acier, 0, 0, -0.01));
  // Arbre : ses clavettes et ses bagues à vis rendent la rotation lisible.
  surArbre(rond(0.02, 1.2, 28), M.acier, 0);
  for (const [z, bague] of [[-0.33, -0.385], [0, 0.07]]) {
    surArbre(moulee(0.008, 0.007, 0.09, 0.002), M.moteur, z, 0, 0.0195);
    surArbre(rond(0.028, 0.016), M.moteur, bague);
    surArbre(new THREE.CylinderGeometry(0.0045, 0.0045, 0.012, 6), M.acier, bague, 0, 0.03);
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
  // Patte du protège-chaîne, boulonnée sur le carter.
  poser(moulee(0.03, 0.005, 0.095, 0.0015), M.acier, -0.35, 0.2255, 0.2885);
  poser(new THREE.CylinderGeometry(0.0055, 0.0055, 0.006, 6), M.acier, -0.35, 0.231, 0.326);

  // Frein à gauche du siège. Disque et moyeu tournent ; l'étrier, boulonné à une
  // patte du longeron, enjambe le bord du disque. Paliers de l'arbre fixes.
  const zf = -0.235;
  const cercle = (x, y, r, n, Forme) => new Forme().setFromPoints(Array.from({ length: n }, (_, k) => new THREE.Vector2(x + Math.cos((k / n) * T) * r, y + Math.sin((k / n) * T) * r)));
  const disque = cercle(0, 0, 0.082, 64, THREE.Shape);
  disque.holes.push(cercle(0, 0, 0.04, 32, THREE.Path));
  for (let k = 0; k < 24; k++) disque.holes.push(cercle(Math.cos((k / 24) * T) * (k % 2 ? 0.07 : 0.056), Math.sin((k / 24) * T) * (k % 2 ? 0.07 : 0.056), 0.0042, 10, THREE.Path));
  surArbre(new THREE.ExtrudeGeometry(disque, { depth: 0.006, bevelEnabled: false }).translate(0, 0, -0.003), M.acier, zf);
  surArbre(rond(0.044, 0.01, 32), M.moteur, zf);
  surArbre(rond(0.03, 0.03, 24), M.moteur, zf);
  for (let k = 0; k < 6; k++) surArbre(rond(0.0036, 0.016, 6), M.acier, zf, 0.037 * Math.cos((k / 6) * T), 0.037 * Math.sin((k / 6) * T));

  // Étrier, dans un repère tourné vers l'arrière et le haut : x suit le rayon.
  const versEtrier = (Math.PI * 5) / 6;
  const surEtrier = (geo, mat, rayon, t, z) => {
    const m = poser(geo, mat, essieu + rayon * Math.cos(versEtrier) - t * Math.sin(versEtrier), 0.14 + rayon * Math.sin(versEtrier) + t * Math.cos(versEtrier), zf + z);
    m.rotation.z = versEtrier;
  };
  for (const c of [-1, 1]) {
    surEtrier(moulee(0.054, 0.074, 0.015, 0.005), M.fonte, 0.069, 0, c * 0.0155);
    surEtrier(rond(0.0165, 0.005, 20), M.fonte, 0.064, 0, c * 0.0245);
    surEtrier(rond(0.0115, 0.003, 20), M.moteur, 0.064, 0, c * 0.0275);
    surEtrier(new THREE.BoxGeometry(0.036, 0.056, 0.0042), M.plastique, 0.063, 0, c * 0.0059); // plaquettes
    surEtrier(rond(0.0058, 0.05, 6), M.acier, 0.0925, c * 0.026, 0); // boulons d'assemblage
  }
  surEtrier(moulee(0.014, 0.036, 0.03, 0.003), M.fonte, 0.0915, 0, 0); // pont
  // Patte soudée au longeron, et levier tiré par la commande de frein.
  // L'étrier s'y boulonne par une oreille, sous le piston.
  poser(moulee(0.034, 0.068, 0.006, 0.002), M.acier, essieu - 0.069, 0.112, zf - 0.0262);
  surEtrier(moulee(0.046, 0.018, 0.006, 0.002), M.acier, 0.062, 0.031, -0.0262);
  for (const rayon of [0.046, 0.078]) surEtrier(rond(0.0052, 0.006, 6), M.moteur, rayon, 0.031, -0.0315);
  tige(V(essieu - 0.055, 0.172, zf - 0.029), V(essieu - 0.04, 0.226, zf - 0.029), 0.0055);
  tige(V(essieu - 0.04, 0.226, zf - 0.029), V(-0.3, 0.13, -0.27), 0.0035);
  // Chapes et axes aux deux bouts du tirant.
  for (const [x, y, z] of [[essieu - 0.04, 0.226, zf - 0.029], [-0.3, 0.13, -0.27]]) {
    poser(moulee(0.022, 0.014, 0.014, 0.004), M.moteur, x, y, z);
    poser(rond(0.0035, 0.022, 8), M.acier, x, y, z);
  }

  // Paliers : corps, flasques boulonnés, et bras qui les relient au longeron.
  for (const c of [-1, 1]) {
    poser(rond(0.034, 0.03, 32), M.moteur, essieu, 0.14, c * 0.44);
    poser(rond(0.027, 0.036, 28), M.acier, essieu, 0.14, c * 0.44);
    poser(moulee(0.088, 0.05, 0.02, 0.006), M.acier, essieu, 0.112, c * 0.44);
    for (const dx of [-0.033, 0.033]) poser(rond(0.0055, 0.03, 6), M.moteur, essieu + dx, 0.122, c * 0.44);
    for (const x of [essieu - 0.034, essieu + 0.004]) tige(V(x, 0.075, c * 0.27), V(x, 0.096, c * 0.438), 0.0105);
  }
  return { pieces, arbre, pignon, chaine, rayonCouronne: rc, rapport: dents[0] / dents[1] };
}
