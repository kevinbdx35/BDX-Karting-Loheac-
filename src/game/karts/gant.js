// Gant du pilote : la main, modelée à l'avance (voir tools/pilote-main.mjs),
// et la manchette, qui plie avec le poignet.
//
// Repère de la main droite : x vers l'extérieur du volant, y vers le haut dans
// le plan du volant, z vers le pilote ; la jante passe à l'origine.

import * as THREE from "three";
import { lirePeau, miroir } from "./peau.js";
import { MAIN } from "./pilote-donnees.js";

// Teintes, multipliées par la couleur du matériau `gant`.
const CLAIR = [1, 1, 1];
const SOMBRE = [0.09, 0.095, 0.105];
const COUTURE = [0.3, 0.31, 0.33];
const VIF = [1.75, 0.23, 0.02]; // même orange que la carrosserie

// Poignet (main droite) : centre, direction de l'avant-bras, côté du pouce.
export const POIGNET = MAIN.poignet;
export const SORTIE = new THREE.Vector3(...MAIN.sortie);
export const LARGE = new THREE.Vector3(...MAIN.large);

// Géométrie d'une main : `cote` vaut 1 à droite, -1 à gauche (en miroir).
let droite = null;
export function construireMain(cote) {
  droite ??= lirePeau(MAIN, [CLAIR, SOMBRE, COUTURE, VIF]);
  return cote > 0 ? droite : miroir(droite, 0);
}

// Manchette du gant : un fourreau souple qui part de la main et rejoint la
// manche. Recalculée à chaque image, elle plie avec le poignet.
//
// Ses premiers anneaux suivent le contour exact du poignet, relevé au
// modelage : elle naît de la main sans laisser de jour, quel que soit le pli.
// [contour, décalage de la peau, teinte]
const BAGUES = [
  [0, -0.0006, CLAIR],
  [0, 0.001, CLAIR],
  [1, 0.001, CLAIR],
];
// Puis le fourreau : [part du trajet, demi-largeur, demi-épaisseur, teinte]
const ANNEAUX = [
  [0.07, 0.0306, 0.0196, CLAIR],
  [0.14, 0.0314, 0.0212, CLAIR],
  [0.21, 0.032, 0.0228, CLAIR],
  // Bande de serrage.
  [0.22, 0.0332, 0.0243, SOMBRE],
  [0.28, 0.0336, 0.0254, SOMBRE],
  [0.34, 0.034, 0.0266, SOMBRE],
  [0.4, 0.0343, 0.0277, SOMBRE],
  [0.41, 0.0331, 0.0268, CLAIR],
  [0.5, 0.0342, 0.0295, CLAIR],
  [0.6, 0.0356, 0.0323, CLAIR],
  [0.7, 0.0369, 0.0349, CLAIR],
  [0.8, 0.038, 0.037, CLAIR],
  // Ourlet vif, puis bord élastique refermé sur la manche.
  [0.9, 0.0388, 0.0382, CLAIR],
  [0.905, 0.04, 0.0394, VIF],
  [0.985, 0.0402, 0.0398, VIF],
  [1, 0.0388, 0.0384, SOMBRE],
  [1, 0.0305, 0.0305, SOMBRE],
];
const SECTEURS = MAIN.contours[0].r.length;
const LIGNE = SECTEURS + 1;
export function construireManchette(mat) {
  const teintes = [...BAGUES.map((b) => b[2]), ...ANNEAUX.map((a) => a[3])];
  const n = teintes.length * LIGNE;
  const uv = [];
  const idx = [];
  const couleur = [];
  teintes.forEach((teinte, i) => {
    const t = i < BAGUES.length ? (i === 2 ? 0 : -0.16) : ANNEAUX[i - BAGUES.length][0];
    for (let s = 0; s <= SECTEURS; s++) {
      uv.push((s / SECTEURS) * 4.5, t * 1.8);
      couleur.push(...teinte);
      if (i < teintes.length - 1 && s < SECTEURS) {
        const a = i * LIGNE + s;
        const b = a + LIGNE;
        idx.push(a, a + 1, b, a + 1, b + 1, b);
      }
    }
  });
  const g = new THREE.BufferGeometry();
  for (const nom of ["position", "normal"]) g.setAttribute(nom, new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute("color", new THREE.Float32BufferAttribute(couleur, 3));
  g.setIndex(idx);
  const m = new THREE.Mesh(g, mat);
  m.frustumCulled = false; // sa position réelle est dans ses sommets
  return m;
}

const a = new THREE.Vector3();
const c = new THREE.Vector3();
const tg = new THREE.Vector3();
const w = new THREE.Vector3();
const e = new THREE.Vector3();
const p = new THREE.Vector3();
const r0 = new THREE.Vector3();
// Plie la manchette entre le poignet (point `main`, direction sortante `da`)
// et la manche (point `b`, direction `db`). `large` : côté large du poignet,
// perpendiculaire à `da`. `cote` : 1 à droite, -1 à gauche.
export function plierManchette(maillage, cote, main, da, b, db, large) {
  const { position, normal } = maillage.geometry.attributes;
  w.copy(large);
  e.crossVectors(da, w);
  BAGUES.forEach(([contour, decalage], i) => {
    const { k, r } = MAIN.contours[contour];
    c.copy(main).addScaledVector(da, k);
    for (let q = 0; q <= SECTEURS; q++) {
      const angle = (q / SECTEURS) * Math.PI * 2;
      const co = Math.cos(angle);
      const si = Math.sin(angle);
      const l = r[(cote > 0 ? q : SECTEURS - q) % SECTEURS] + decalage;
      p.copy(c).addScaledVector(w, co * l).addScaledVector(e, si * l);
      position.setXYZ(i * LIGNE + q, p.x, p.y, p.z);
      r0.copy(w).multiplyScalar(co / 0.03).addScaledVector(e, si / 0.0188).normalize();
      normal.setXYZ(i * LIGNE + q, r0.x, r0.y, r0.z);
    }
  });
  a.copy(main).addScaledVector(da, MAIN.contours[1].k);
  const k = a.distanceTo(b) * 0.42;
  ANNEAUX.forEach(([t, l, h], i) => {
    const s = 1 - t;
    const ligne = (i + BAGUES.length) * LIGNE;
    // Courbe de Bézier : a, a + k·da, b - k·db, b.
    c.copy(a).multiplyScalar(s * s * s + 3 * s * s * t).addScaledVector(da, 3 * s * s * t * k).addScaledVector(b, 3 * s * t * t + t * t * t).addScaledVector(db, -3 * s * t * t * k);
    tg.copy(da).multiplyScalar(3 * s * s * k - 6 * s * t * k).addScaledVector(db, -6 * s * t * k + 3 * t * t * k).addScaledVector(r0.subVectors(b, a), 6 * s * t).normalize();
    w.copy(large).addScaledVector(tg, -large.dot(tg)).normalize();
    e.crossVectors(tg, w);
    for (let q = 0; q <= SECTEURS; q++) {
      const angle = (q / SECTEURS) * Math.PI * 2;
      const co = Math.cos(angle);
      const si = Math.sin(angle);
      const j = ligne + q;
      p.copy(c).addScaledVector(w, co * l).addScaledVector(e, si * h);
      // Poignet très plié : au creux, le cuir se tasse au lieu de se croiser.
      if (i < ANNEAUX.length - 1) {
        r0.fromBufferAttribute(position, j - LIGNE);
        const avance = r0.subVectors(p, r0).dot(tg);
        if (avance < 0.0004) p.addScaledVector(tg, 0.0004 - avance);
      }
      position.setXYZ(j, p.x, p.y, p.z);
      r0.copy(w).multiplyScalar(co / l).addScaledVector(e, si / h).normalize();
      if (i >= ANNEAUX.length - 2) r0.copy(tg); // le bord regarde vers le coude
      normal.setXYZ(j, r0.x, r0.y, r0.z);
    }
  });
  position.needsUpdate = true;
  normal.needsUpdate = true;
}
