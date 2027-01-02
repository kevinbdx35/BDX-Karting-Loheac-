// Gant de pilote refermé sur la jante du volant.
//
// La main est décrite par un champ de distance : des segments arrondis (os de
// la paume, phalanges, pouce) fondus les uns dans les autres, puis convertis en
// maillage au chargement. La peau du gant est donc continue, sans pièces
// emboîtées. Les empiècements et les coutures sont ensuite plaqués dessus.
//
// Repère de la main droite : x vers l'extérieur du volant, y vers le haut dans
// le plan du volant, z vers le pilote ; la jante passe à l'origine.

import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

const RAYON_JANTE = 0.15; // du centre du volant au milieu de la jante
const GRILLE = 0.0045; // finesse du maillage (m)

// Teintes, multipliées par la couleur du matériau `gant`.
const CLAIR = [1, 1, 1];
const SOMBRE = [0.09, 0.095, 0.105];
const COUTURE = [0.3, 0.31, 0.33];
const VIF = [1.25, 0.2, 0.07];

// Poignet : où la main s'arrête, et où la manchette prend le relais.
export const POIGNET = [0.037, -0.027, 0.088];

// À la hauteur y, la jante s'est décalée vers le centre du volant.
const courbe = (y) => Math.sqrt(RAYON_JANTE * RAYON_JANTE - y * y) - RAYON_JANTE;
const sur = (angle, d, y) => {
  const a = (angle * Math.PI) / 180;
  return [Math.cos(a) * d + courbe(y), y, -Math.sin(a) * d];
};

// Doigts, de l'index à l'auriculaire : hauteur à la base, hauteur au bout,
// rayon, angle du bout autour de la jante. Ils s'arrêtent derrière la platine.
const DOIGTS = [
  [0.0345, 0.031, 0.0108, 146],
  [0.0118, 0.0105, 0.0114, 148],
  [-0.0112, -0.0102, 0.011, 148],
  [-0.0325, -0.0295, 0.0096, 146],
].map(([y, yb, r, fin]) => ({
  r,
  articulations: [
    [0.0465 + courbe(y), y, 0.0165],
    sur(44, 0.0235 + r, y * 0.99),
    sur(44 + (fin - 44) * 0.53, 0.0232 + r * 0.95, (y + yb) / 2),
    sur(fin, 0.0222 + r * 0.86, yb),
  ],
  rayons: [r * 1.1, r * 1.02, r * 0.95, r * 0.85],
}));

// Segments [a, b, rayon a, rayon b].
const OS_DOIGTS = DOIGTS.map(({ articulations: a, rayons: r }) => [0, 1, 2].map((k) => [a[k], a[k + 1], r[k], r[k + 1]]));
const PAUME = [
  ...DOIGTS.map(({ articulations: [base], r }, i) => [base, [0.039, -0.024 + base[1] * 0.42, 0.074], r * 1.16, 0.0145 - i * 0.0004]),
  // Talon de la main, côté auriculaire, posé contre la jante.
  [[0.031, -0.0305, 0.0325], [0.035, -0.034, 0.07], 0.0155, 0.0145],
  // Poignet, ovale.
  [[0.0375, -0.0155, 0.074], [0.0365, -0.0185, 0.1], 0.0175, 0.0165],
  [[0.0375, -0.0345, 0.074], [0.0365, -0.0355, 0.1], 0.0165, 0.0165],
];
const POUCE = [
  [[0.034, -0.012, 0.066], [0.024, 0.0135, 0.0475], 0.0165, 0.0148],
  [[0.024, 0.0135, 0.0475], [0.0085, 0.038, 0.0385], 0.0138, 0.0122],
  [[0.0085, 0.038, 0.0385], [-0.006, 0.0615, 0.0345], 0.0119, 0.0102],
];

// Segment préparé : origine, vecteur, inverse du carré de la longueur, rayon,
// variation du rayon.
const preparer = ([a, b, ra, rb]) => {
  const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  return [...a, ...u, 1 / (u[0] * u[0] + u[1] * u[1] + u[2] * u[2]), ra, rb - ra];
};
function segment(x, y, z, s) {
  const px = x - s[0];
  const py = y - s[1];
  const pz = z - s[2];
  let t = (px * s[3] + py * s[4] + pz * s[5]) * s[6];
  t = t < 0 ? 0 : t > 1 ? 1 : t;
  const dx = px - s[3] * t;
  const dy = py - s[4] * t;
  const dz = pz - s[5] * t;
  // Math.sqrt : bien plus rapide que Math.hypot, appelé ici des millions de fois.
  return Math.sqrt(dx * dx + dy * dy + dz * dz) - (s[7] + s[8] * t);
}
const SEG_PAUME = PAUME.map(preparer);
const SEG_POUCE = POUCE.map(preparer);
const SEG_DOIGTS = OS_DOIGTS.map((os) => os.map(preparer));
// Union douce de deux distances, sur une épaisseur k.
const fondre = (a, b, k) => {
  const h = Math.max(0, k - Math.abs(a - b)) / k;
  return Math.min(a, b) - h * h * k * 0.25;
};

// Distance signée à la surface du gant.
function gant(x, y, z) {
  let paume = 1;
  for (const s of SEG_PAUME) paume = fondre(paume, segment(x, y, z, s), 0.013);
  let pouce = 1;
  for (const s of SEG_POUCE) pouce = fondre(pouce, segment(x, y, z, s), 0.004);
  paume = fondre(paume, pouce, 0.011);
  let doigts = 1;
  for (const os of SEG_DOIGTS) {
    let d = 1;
    for (const s of os) d = fondre(d, segment(x, y, z, s), 0.005);
    // Sillon net entre deux doigts voisins.
    doigts = fondre(doigts, d, 0.0022);
  }
  return fondre(paume, doigts, 0.008);
}

const n3 = new THREE.Vector3();
function normale(x, y, z, cible = n3) {
  // Quatre mesures en tétraèdre suffisent à donner la pente.
  const e = 0.0006;
  const a = gant(x + e, y - e, z - e);
  const b = gant(x - e, y - e, z + e);
  const c = gant(x - e, y + e, z - e);
  const d = gant(x + e, y + e, z + e);
  return cible.set(a - b - c + d, c + d - a - b, b + d - a - c).normalize();
}
// Amène un point sur la surface, à la distance `e`.
function plaquer(p, e = 0, tours = 4) {
  for (let k = 0; k < tours; k++) p.addScaledVector(normale(p.x, p.y, p.z), e - gant(p.x, p.y, p.z));
  return p;
}

// Maillage de la surface : un sommet par cellule traversée, posé au milieu des
// traversées puis ramené sur la surface ; une facette par arête traversée.
function mailler() {
  const min = [-0.052, -0.056, -0.05];
  const n = [0.066, 0.08, 0.121].map((m, k) => Math.ceil((m - min[k]) / GRILLE) + 1);
  const [nx, ny, nz] = n;
  const champ = new Float32Array(nx * ny * nz);
  const id = (i, j, k) => i + nx * (j + ny * k);
  // Par blocs : loin de la surface, une seule mesure vaut pour tout le bloc.
  const B = 4;
  const portee = GRILLE * (B - 1) * 0.5 * Math.sqrt(3) + GRILLE;
  const au = (k, i) => min[k] + i * GRILLE;
  for (let k0 = 0; k0 < nz; k0 += B) {
    for (let j0 = 0; j0 < ny; j0 += B) {
      for (let i0 = 0; i0 < nx; i0 += B) {
        const m = (B - 1) / 2;
        const d = gant(au(0, i0 + m), au(1, j0 + m), au(2, k0 + m));
        const loin = Math.abs(d) > portee;
        for (let k = k0; k < Math.min(nz, k0 + B); k++) for (let j = j0; j < Math.min(ny, j0 + B); j++) for (let i = i0; i < Math.min(nx, i0 + B); i++) champ[id(i, j, k)] = loin ? d : gant(au(0, i), au(1, j), au(2, k));
      }
    }
  }
  const sommet = new Int32Array(nx * ny * nz).fill(-1);
  const sommets = [];
  const v = new Float32Array(8);
  const ARETES = [];
  for (let a = 0; a < 8; a++) for (const bit of [1, 2, 4]) if (!(a & bit)) ARETES.push([a, a | bit]);
  for (let k = 0; k < nz - 1; k++) {
    for (let j = 0; j < ny - 1; j++) {
      for (let i = 0; i < nx - 1; i++) {
        let dedans = 0;
        for (let c = 0; c < 8; c++) {
          v[c] = champ[id(i + (c & 1), j + ((c >> 1) & 1), k + (c >> 2))];
          if (v[c] < 0) dedans++;
        }
        if (dedans === 0 || dedans === 8) continue;
        let x = 0, y = 0, z = 0, m = 0;
        for (const [a, b] of ARETES) {
          if (v[a] < 0 === v[b] < 0) continue;
          const t = v[a] / (v[a] - v[b]);
          x += (a & 1) + t * ((b & 1) - (a & 1));
          y += ((a >> 1) & 1) + t * (((b >> 1) & 1) - ((a >> 1) & 1));
          z += (a >> 2) + t * ((b >> 2) - (a >> 2));
          m++;
        }
        sommet[id(i, j, k)] = sommets.length;
        sommets.push(plaquer(new THREE.Vector3(min[0] + (i + x / m) * GRILLE, min[1] + (j + y / m) * GRILLE, min[2] + (k + z / m) * GRILLE), 0, 1));
      }
    }
  }
  const triangles = [];
  const pas = [1, nx, nx * ny];
  for (let k = 1; k < nz - 1; k++) {
    for (let j = 1; j < ny - 1; j++) {
      for (let i = 1; i < nx - 1; i++) {
        const o = id(i, j, k);
        for (let axe = 0; axe < 3; axe++) {
          const dedans = champ[o] < 0;
          if (dedans === champ[o + pas[axe]] < 0) continue;
          const u = pas[(axe + 1) % 3];
          const w = pas[(axe + 2) % 3];
          const [a, b, c, d] = [sommet[o], sommet[o - u], sommet[o - u - w], sommet[o - w]];
          if (dedans) triangles.push([a, b, c], [a, c, d]);
          else triangles.push([a, c, b], [a, d, c]);
        }
      }
    }
  }
  // Grain du cuir : projeté selon la face la plus proche du plan d'un axe.
  const pos = [];
  const nor = [];
  const uv = [];
  const idx = [];
  const vus = new Int32Array(sommets.length * 3).fill(-1);
  const normales = sommets.map((p) => normale(p.x, p.y, p.z, new THREE.Vector3()));
  const ab = new THREE.Vector3();
  const ac = new THREE.Vector3();
  for (const t of triangles) {
    ab.subVectors(sommets[t[1]], sommets[t[0]]);
    ac.subVectors(sommets[t[2]], sommets[t[0]]);
    ab.cross(ac);
    const m = [Math.abs(ab.x), Math.abs(ab.y), Math.abs(ab.z)];
    const axe = m.indexOf(Math.max(...m));
    for (const s of t) {
      const cle = s * 3 + axe;
      if (vus[cle] < 0) {
        vus[cle] = pos.length / 3;
        const p = sommets[s].toArray();
        pos.push(...p);
        nor.push(...normales[s].toArray());
        uv.push(p[(axe + 1) % 3] / 0.05, p[(axe + 2) % 3] / 0.05);
      }
      idx.push(vus[cle]);
    }
  }
  return geometrie(pos, nor, uv, idx, CLAIR);
}

function geometrie(pos, nor, uv, idx, teinte) {
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute("color", new THREE.Float32BufferAttribute(pos.map((_, i) => teinte[i % 3]), 3));
  g.setIndex(idx);
  return g;
}

// Empiècement : nappe `trace(u, v)`, u et v de 0 à 1, plaquée sur le gant à
// l'épaisseur `e` ; son pourtour rentre dans la peau.
function empiecement(trace, e, teinte, nu, nv) {
  const pos = [];
  const nor = [];
  const uv = [];
  const idx = [];
  const p = new THREE.Vector3();
  const serrer = (i, n) => (i === 0 ? 0 : i === n ? 1 : 0.03 + (0.94 * (i - 1)) / (n - 2));
  for (let j = 0; j <= nv; j++) {
    for (let i = 0; i <= nu; i++) {
      const bord = i === 0 || j === 0 || i === nu || j === nv;
      p.fromArray(trace(serrer(i, nu), serrer(j, nv)));
      plaquer(p, bord ? -0.0006 : e);
      pos.push(p.x, p.y, p.z);
      nor.push(...normale(p.x, p.y, p.z).toArray());
      uv.push(p.y / 0.05, p.z / 0.05);
      if (i < nu && j < nv) {
        const a = j * (nu + 1) + i;
        idx.push(a, a + 1, a + nu + 2, a, a + nu + 2, a + nu + 1);
      }
    }
  }
  // Sens des facettes : accordé à la normale du gant.
  const c = Math.floor(idx.length / 12) * 6;
  const A = new THREE.Vector3().fromArray(pos, idx[c] * 3);
  const B = new THREE.Vector3().fromArray(pos, idx[c + 1] * 3).sub(A);
  const C = new THREE.Vector3().fromArray(pos, idx[c + 2] * 3).sub(A);
  if (B.cross(C).dot(n3.fromArray(nor, idx[c] * 3)) < 0) for (let i = 0; i < idx.length; i += 3) [idx[i], idx[i + 1]] = [idx[i + 1], idx[i]];
  return geometrie(pos, nor, uv, idx, teinte);
}

// Couture extérieure : fin bourrelet qui suit une ligne de la surface.
function couture(points, rayon = 0.0009, teinte = COUTURE, n = 14) {
  const ligne = new THREE.CatmullRomCurve3(points.map((p) => plaquer(new THREE.Vector3(...p), 0.0002, 6)));
  const plaquee = new THREE.CatmullRomCurve3(ligne.getPoints(n).map((p) => plaquer(p, 0.0003)));
  const g = new THREE.TubeGeometry(plaquee, n, rayon, 4);
  g.setAttribute("color", new THREE.Float32BufferAttribute(Array.from(g.attributes.position.array, (_, i) => teinte[i % 3]), 3));
  return g;
}

let modele = null;
function mainDroite() {
  const pieces = [mailler()];
  // Renfort sombre sur les jointures et le dos de la main, liseré vif.
  const dos = (y, recul) => [0.072, y * (1 - recul * 3.4) - recul * 0.3, 0.0135 + recul];
  pieces.push(empiecement((u, v) => dos(-0.0375 + 0.0775 * u, 0.002 + 0.032 * v - 0.007 * Math.cos((u - 0.5) * 2.4) * (1 - v)), 0.0013, SOMBRE, 18, 9));
  pieces.push(empiecement((u, v) => dos(-0.034 + 0.07 * u, 0.0365 + 0.0045 * v), 0.0011, VIF, 16, 4));
  // Deux coutures le long de chaque doigt, et un renfort sur la phalange.
  for (const { articulations: a, r } of DOIGTS) {
    const ligne = new THREE.CatmullRomCurve3(a.map((p) => new THREE.Vector3(...p)));
    const loin = (t, biais) => {
      const p = ligne.getPoint(t);
      const centre = courbe(p.y);
      const l = Math.hypot(p.x - centre, p.z);
      return [p.x + ((p.x - centre) / l) * r * 1.3, p.y + biais, p.z + (p.z / l) * r * 1.3];
    };
    for (const cote of [-1, 1]) pieces.push(couture([0.14, 0.34, 0.54, 0.74, 0.92].map((t) => loin(t, cote * r * 0.72))));
    pieces.push(empiecement((u, v) => loin(0.16 + 0.17 * u, (v - 0.5) * r * 1.05), 0.0011, SOMBRE, 7, 5));
  }
  // Pouce : couture sur le dessus, du poignet à l'ongle.
  pieces.push(couture([[0.03, -0.004, 0.08], [0.02, 0.02, 0.066], [0.006, 0.042, 0.055], [-0.006, 0.06, 0.048]]));
  const g = mergeGeometries(pieces);
  pieces.forEach((p) => p.dispose());
  return g;
}

// Géométrie d'une main : `cote` vaut 1 à droite, -1 à gauche (en miroir).
export function construireMain(cote) {
  modele ??= mainDroite();
  const g = modele.clone();
  if (cote > 0) return g;
  for (const nom of ["position", "normal"]) {
    const a = g.attributes[nom];
    for (let i = 0; i < a.count; i++) a.setX(i, -a.getX(i));
  }
  const ix = g.index;
  for (let i = 0; i < ix.count; i += 3) {
    const b = ix.getX(i + 1);
    ix.setX(i + 1, ix.getX(i + 2));
    ix.setX(i + 2, b);
  }
  return g;
}

// Manchette du gant : un fourreau souple qui part de la main et rejoint la
// manche. Recalculée à chaque image, elle plie avec le poignet.
// [part du trajet, demi-largeur, demi-épaisseur, teinte]
const ANNEAUX = [
  [0, 0.0275, 0.0195, CLAIR],
  [0.1, 0.031, 0.0225, CLAIR],
  [0.24, 0.0318, 0.0245, CLAIR],
  // Bande de serrage.
  [0.25, 0.0335, 0.0262, SOMBRE],
  [0.43, 0.0345, 0.029, SOMBRE],
  [0.44, 0.033, 0.0278, CLAIR],
  [0.6, 0.036, 0.033, CLAIR],
  [0.8, 0.0395, 0.0385, CLAIR],
  // Ourlet vif, puis retour à l'intérieur.
  [0.9, 0.0412, 0.0408, CLAIR],
  [0.905, 0.0424, 0.042, VIF],
  [0.985, 0.043, 0.0428, VIF],
  [1, 0.0418, 0.0415, SOMBRE],
  [0.99, 0.034, 0.034, SOMBRE],
];
const SECTEURS = 22;
export function construireManchette(mat) {
  const n = ANNEAUX.length * (SECTEURS + 1);
  const pos = new Float32Array(n * 3);
  const uv = [];
  const idx = [];
  ANNEAUX.forEach(([t], i) => {
    for (let s = 0; s <= SECTEURS; s++) {
      uv.push((s / SECTEURS) * 4.5, t * 2);
      if (i < ANNEAUX.length - 1 && s < SECTEURS) {
        const a = i * (SECTEURS + 1) + s;
        const b = a + SECTEURS + 1;
        idx.push(a, a + 1, b, a + 1, b + 1, b);
      }
    }
  });
  const g = geometrie(Array.from(pos), Array.from(pos), uv, idx, CLAIR);
  const c = g.attributes.color;
  ANNEAUX.forEach(([, , , teinte], i) => {
    for (let s = 0; s <= SECTEURS; s++) c.setXYZ(i * (SECTEURS + 1) + s, ...teinte);
  });
  g.attributes.position.setUsage(THREE.DynamicDrawUsage);
  g.attributes.normal.setUsage(THREE.DynamicDrawUsage);
  const m = new THREE.Mesh(g, mat);
  m.frustumCulled = false; // sa position réelle est dans ses sommets
  return m;
}

const c = new THREE.Vector3();
const tg = new THREE.Vector3();
const w = new THREE.Vector3();
const e = new THREE.Vector3();
const r0 = new THREE.Vector3();
// Plie la manchette entre la main (point `a`, direction sortante `da`) et la
// manche (point `b`, direction `db`). `large` : côté large du poignet.
export function plierManchette(maillage, a, da, b, db, large) {
  const { position, normal } = maillage.geometry.attributes;
  const k = a.distanceTo(b) * 0.42;
  ANNEAUX.forEach(([t, l, h], i) => {
    const s = 1 - t;
    // Courbe de Bézier : a, a + k·da, b - k·db, b.
    c.copy(a).multiplyScalar(s * s * s + 3 * s * s * t).addScaledVector(da, 3 * s * s * t * k).addScaledVector(b, 3 * s * t * t + t * t * t).addScaledVector(db, -3 * s * t * t * k);
    tg.copy(da).multiplyScalar(3 * s * s * k - 6 * s * t * k).addScaledVector(db, -6 * s * t * k + 3 * t * t * k).addScaledVector(r0.subVectors(b, a), 6 * s * t).normalize();
    w.copy(large).addScaledVector(tg, -large.dot(tg)).normalize();
    e.crossVectors(tg, w);
    for (let q = 0; q <= SECTEURS; q++) {
      const angle = (q / SECTEURS) * Math.PI * 2;
      const co = Math.cos(angle);
      const si = Math.sin(angle);
      const j = i * (SECTEURS + 1) + q;
      position.setXYZ(j, c.x + w.x * co * l + e.x * si * h, c.y + w.y * co * l + e.y * si * h, c.z + w.z * co * l + e.z * si * h);
      r0.copy(w).multiplyScalar(co / l).addScaledVector(e, si / h).normalize();
      if (i === ANNEAUX.length - 1) r0.negate();
      normal.setXYZ(j, r0.x, r0.y, r0.z);
    }
  });
  position.needsUpdate = true;
  normal.needsUpdate = true;
}
