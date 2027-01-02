// Gants du pilote : main et manchette d'une seule peau, modelées à l'avance
// (voir tools/pilote-main.mjs). Le poignet plie sans raccord entre la main, qui
// suit le volant, et l'avant-bras.
//
// Repère de la main droite : x vers l'extérieur du volant, y vers le haut dans
// le plan du volant, z vers le pilote ; la jante passe à l'origine.

import * as THREE from "three";
import { lirePeau, miroir, octets } from "./peau.js";
import { MAIN } from "./pilote-donnees.js";

// Teintes, multipliées par la couleur du matériau `gant`.
const CLAIR = [1, 1, 1];
const SOMBRE = [0.13, 0.14, 0.155];
const COUTURE = [0.42, 0.43, 0.45];
const VIF = [1.75, 0.23, 0.02]; // même orange que la carrosserie

// Poignet de la main droite, dans son repère.
export const POIGNET = MAIN.poignet;

// Os d'une main : la main, le pli du poignet, la manchette.
const OS = 3;

const o = new THREE.Vector3();
const x = new THREE.Vector3();
const y = new THREE.Vector3();
const z = new THREE.Vector3();
const base = new THREE.Matrix4();

export function construireGants(mat) {
  mat.vertexColors = true;
  mat.normalMap.repeat.set(3.4, 3.4); // grain fin, à l'échelle de la main
  mat.normalScale.set(0.3, 0.3);
  const droite = lirePeau(MAIN, [CLAIR, SOMBRE, COUTURE, VIF]);
  const gauche = miroir(droite, 0);
  const n = MAIN.n;
  const g = new THREE.BufferGeometry();
  for (const nom of ["position", "normal", "uv", "color"]) {
    const { array, itemSize } = droite.attributes[nom];
    const a = new Float32Array(n * itemSize * 2);
    a.set(gauche.attributes[nom].array);
    a.set(array, n * itemSize);
    g.setAttribute(nom, new THREE.BufferAttribute(a, itemSize));
  }
  const W = new Uint8Array(octets(MAIN.w));
  const quels = new Uint8Array(n * 8);
  const poids = new Float32Array(n * 8);
  for (let i = 0; i < n * 2; i++) {
    const d = i < n ? 0 : OS;
    const [pli, avant] = [W[(i % n) * 2] / 255, W[(i % n) * 2 + 1] / 255];
    quels.set([d, d + 1, d + 2, 0], i * 4);
    poids.set([1 - pli - avant, pli, avant, 0], i * 4);
  }
  g.setAttribute("skinIndex", new THREE.BufferAttribute(quels, 4));
  g.setAttribute("skinWeight", new THREE.BufferAttribute(poids, 4));
  const [ig, id] = [gauche.index.array, droite.index.array];
  const ix = new Uint16Array(ig.length * 2);
  ix.set(ig);
  ix.set(id.map((v) => v + n), ig.length);
  g.setIndex(new THREE.BufferAttribute(ix, 1));

  const maillage = new THREE.SkinnedMesh(g, mat);
  maillage.name = "gants";
  maillage.boundingSphere = new THREE.Sphere(new THREE.Vector3(0.12, 0.5, 0), 0.5);
  const os = Array.from({ length: OS * 2 }, () => new THREE.Bone());
  maillage.add(...os);

  // Place les trois os d'une main (0 : gauche, 1 : droite) : `main` est sa
  // matrice, `coude` un point, dans le repère du maillage.
  function plier(i, main, coude) {
    const cote = i === 0 ? -1 : 1;
    const [m, pli, avant] = os.slice(i * OS, i * OS + OS);
    main.decompose(m.position, m.quaternion, m.scale);
    o.set(POIGNET[0] * cote, POIGNET[1], POIGNET[2]).applyMatrix4(main);
    // La manchette vise le coude sans vriller : son grand côté reste celui de
    // la main.
    y.subVectors(coude, o).normalize();
    x.set(0, MAIN.large[1], MAIN.large[2]).applyQuaternion(m.quaternion);
    x.addScaledVector(y, -x.dot(y)).normalize();
    z.crossVectors(x, y);
    avant.position.copy(o);
    avant.quaternion.setFromRotationMatrix(base.makeBasis(x, y, z));
    pli.position.copy(o);
  }
  // Pose de modelage : chaque main dans son propre repère, coude à sa place.
  const neutre = new THREE.Matrix4();
  const rel = [0, 1].map((i) => {
    const cote = i === 0 ? -1 : 1;
    plier(i, neutre, o.clone().set((POIGNET[0] + MAIN.coude[0]) * cote, POIGNET[1] + MAIN.coude[1], POIGNET[2] + MAIN.coude[2]));
    // Rotation de la main qui suit l'avant-bras dans cette pose.
    return os[i * OS + 2].quaternion.clone().invert();
  });
  maillage.updateMatrixWorld(true);
  maillage.bind(new THREE.Skeleton(os));
  const suivi = new THREE.Quaternion();
  return {
    maillage,
    plier(i, main, coude) {
      plier(i, main, coude);
      const [m, pli, avant] = os.slice(i * OS, i * OS + OS);
      // Le pli du poignet tourne de la moitié de l'écart.
      suivi.copy(avant.quaternion).multiply(rel[i]);
      pli.quaternion.slerpQuaternions(m.quaternion, suivi, 0.5);
    },
  };
}
