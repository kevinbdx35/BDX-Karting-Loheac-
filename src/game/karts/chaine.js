// Chaîne de transmission : ses maillons défilent autour du pignon et de la
// couronne. Un seul appel de dessin (maillage instancié) ; les positions
// possibles sont calculées une fois, puis relues à chaque image.

import * as THREE from "three";
import { cernerMaillage } from "./decoupe.js";
import { mergeGeometries, mergeVertices } from "three/addons/utils/BufferGeometryUtils.js";

const FINESSE = 24; // positions calculées par maillon

// Un maillon : deux plaques en huit, étranglées au milieu, et le rouleau d'un des
// deux axes ; le maillon voisin porte l'autre. Largeur 1, réglée par instance.
function maillon(pas) {
  const r = pas * 0.44;
  const contour = [];
  for (const c of [1, -1]) for (let k = 0; k <= 4; k++) {
    const a = (k / 4 - 0.5) * Math.PI * 0.86;
    contour.push([c * (pas / 2 + Math.cos(a) * r * 0.96), c * Math.sin(a) * r]);
  }
  const plaque = (z, e) => {
    const f = new THREE.Shape(contour.flatMap(([x, y], i) => [new THREE.Vector2(x, y), ...(i % 5 === 4 ? [new THREE.Vector2(0, Math.sign(y) * r * 0.66)] : [])]));
    return new THREE.ExtrudeGeometry(f, { depth: e, bevelEnabled: false }).translate(0, 0, z);
  };
  const rouleau = new THREE.CylinderGeometry(pas * 0.3, pas * 0.3, 0.96, 8, 1, true).rotateX(Math.PI / 2).translate(-pas / 2, 0, 0).toNonIndexed();
  return mergeVertices(mergeGeometries([plaque(-0.5, 0.13), plaque(0.37, 0.13), rouleau]), 1e-6);
}

// `contour` : points de la boucle (fermée), parcourue dans le sens direct.
// `pas` : longueur voulue d'un maillon. `largeurs` : maillons pairs et impairs.
export function construireChaine(contour, pas, mat, largeurs = [0.009, 0.013]) {
  const trajet = new THREE.CurvePath();
  for (let i = 0; i < contour.length; i++) trajet.add(new THREE.LineCurve3(contour[i], contour[(i + 1) % contour.length]));
  const longueur = trajet.getLength();
  const n = Math.round(longueur / pas / 2) * 2; // pair : deux sortes de maillons
  const reel = longueur / n;
  const places = Array.from({ length: n * FINESSE }, (_, k) => {
    const u = k / (n * FINESSE);
    const t = trajet.getTangentAt(u);
    return new THREE.Matrix4().makeRotationZ(Math.atan2(t.y, t.x)).setPosition(trajet.getPointAt(u));
  });
  const maillage = new THREE.InstancedMesh(maillon(reel), mat, n);
  maillage.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  const m = new THREE.Matrix4();
  let derniere = -1;
  // Avance de la chaîne en mètres, positive dans le sens du contour. Le motif
  // se répète tous les deux maillons : il suffit de décaler d'autant.
  const avancer = (metres) => {
    const cran = Math.round(THREE.MathUtils.euclideanModulo(metres / reel, 2) * FINESSE) % (2 * FINESSE);
    if (cran === derniere) return;
    derniere = cran;
    for (let k = 0; k < n; k++) {
      m.copy(places[(k * FINESSE + cran) % places.length]);
      // Largeur du maillon : troisième colonne de la matrice.
      m.elements[10] = largeurs[k % 2];
      maillage.setMatrixAt(k, m);
    }
    maillage.instanceMatrix.needsUpdate = true;
  };
  avancer(0);
  maillage.computeBoundingSphere();
  cernerMaillage(maillage, contour.flatMap(({ x, y, z }) => [-0.015, 0.015].flatMap((e) => [x + e, y + e, z + e])));
  return { maillage, avancer };
}
