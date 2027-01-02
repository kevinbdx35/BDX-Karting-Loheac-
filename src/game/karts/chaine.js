// Chaîne de transmission : ses maillons défilent autour du pignon et de la
// couronne. Un seul appel de dessin (maillage instancié) ; les positions
// possibles sont calculées une fois, puis relues à chaque image.

import * as THREE from "three";

const FINESSE = 24; // positions calculées par maillon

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
  const maillage = new THREE.InstancedMesh(new THREE.BoxGeometry(reel * 1.04, 0.0085, 1), mat, n);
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
      // Un maillon sur deux est plus bas : ils se recouvrent sans se confondre.
      if (k % 2 === 0) {
        m.elements[4] *= 0.72;
        m.elements[5] *= 0.72;
      }
      maillage.setMatrixAt(k, m);
    }
    maillage.instanceMatrix.needsUpdate = true;
  };
  avancer(0);
  maillage.computeBoundingSphere();
  return { maillage, avancer };
}
