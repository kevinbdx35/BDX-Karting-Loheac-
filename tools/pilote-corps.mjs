// Corps du pilote en combinaison, d'une seule peau : bassin, torse, cou, bras
// et jambes, en position de conduite.
//
// Gabarit : homme de 1,75 m, sportif. Mesures de référence : hommes de 1,72 à
// 1,78 m de la base publique ANSUR II (1 405 sujets), plus l'aisance de la
// combinaison. Voir le tableau imprimé à la fin du modelage.
//
// Repère du kart : x vers l'avant, y vers le haut, z vers la droite. Le volume
// est symétrique ; les plis, lus dans tenue.js, diffèrent d'un côté à l'autre.

import * as THREE from "three";
import { LONGUEURS } from "../src/game/karts/bras.js";
import { construireSiege } from "../src/game/karts/siege.js";
import { PIECES, creuser, rayon as rayonPatron } from "../src/game/karts/tenue.js";
import { fondre, os, outils, ranger, union } from "./modelage.mjs";
import { CHEVILLE, E, G, H, J, PLI, W } from "./pilote-pose.mjs";

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const lisse = THREE.MathUtils.smoothstep;
const TAU = Math.PI * 2;

// Repère du tronc : s le long du dos depuis la hanche, f vers la poitrine.
const H0 = V(H.x, H.y, 0);
const U = V(-0.5505, 0.8348, 0);
const F = V(0.8348, 0.5505, 0);
const T = (s, f, z) => H0.clone().addScaledVector(U, s).addScaledVector(F, f).setZ(z).toArray();
// Repère d'un segment de membre : t de 0 à 1, `a` du côté de `avant`, `l` de
// l'autre. Le second axe se choisit par `vers`.
const segment = (A, B, avant, vers) => {
  const axe = B.clone().sub(A);
  const av = avant.clone().addScaledVector(axe, -avant.dot(axe) / axe.lengthSq()).normalize();
  const lat = V(0, 0, 0).crossVectors(axe, av).normalize();
  if (lat.dot(vers) < 0) lat.negate();
  return (t, a = 0, l = 0) => A.clone().addScaledVector(axe, t).addScaledVector(av, a).addScaledVector(lat, l).toArray();
};
const DEHORS = V(0, 0, 1);

// --- Tronc : os et muscles sous la toile.
const TRONC = union([
  os(T(-0.045, 0.006, 0.0), T(-0.045, 0.006, 0.064), 0.115, 0.112), // bassin
  os(T(0.07, 0.008, 0.0), T(0.075, 0.004, 0.05), 0.12, 0.115), // ventre
  os(T(0.17, 0.006, 0.0), T(0.18, 0.002, 0.048), 0.117, 0.114), // taille
  os(T(0.28, 0.012, 0.0), T(0.29, 0.008, 0.052), 0.126, 0.122), // côtes
  os(T(0.37, 0.014, 0.0), T(0.385, 0.01, 0.06), 0.124, 0.118), // poitrine
], 0.05);
const MUSCLES = union([
  os(T(0.335, 0.084, 0.05), T(0.392, 0.07, 0.108), 0.062, 0.058), // pectoral
  os(T(0.395, 0.066, 0.03), T(0.42, 0.052, 0.12), 0.056, 0.056), // pectoral, chef du haut
  os(T(0.24, -0.018, 0.088), T(0.385, -0.014, 0.122), 0.07, 0.076), // grand dorsal
  os(T(0.415, -0.034, 0.055), T(0.43, -0.014, 0.122), 0.084, 0.074), // omoplate
  os(T(0.45, 0.004, 0.02), T(0.456, 0.036, 0.143), 0.078, 0.062), // ceinture des épaules
  os([-0.474, 0.655, 0.0], [-0.462, 0.615, 0.07], 0.06, 0.058), // haut du dos
  os([-0.456, 0.618, 0.07], [-0.398, 0.592, 0.156], 0.058, 0.052), // épine de l'omoplate, jusqu'à l'épaule
  os(T(0.4, -0.062, 0.062), T(0.3, -0.056, 0.086), 0.05, 0.042), // omoplate, bord intérieur
  os([-0.462, 0.61, 0.075], [-0.466, 0.53, 0.104], 0.053, 0.056), // omoplate, au-dessus du dossier
  os([-0.462, 0.64, 0.012], [-0.462, 0.47, 0.03], 0.054, 0.058), // muscles le long de la colonne
], 0.03);
const TRAPEZE = union([os([-0.458, 0.672, 0.02], [-0.426, 0.62, 0.125], 0.044, 0.046), os([-0.46, 0.672, 0.02], [-0.452, 0.63, 0.07], 0.046, 0.052)], 0.03);
const COU = os([-0.438, 0.645, 0], [-0.454, 0.79, 0], 0.064, 0.063);
// Gouttière de la colonne, entre les omoplates.
const colonne = (x, y, z) => 0.004 * Math.exp(-((z / 0.02) ** 2)) * (1 - lisse(x, -0.5, -0.45)) * lisse(y, 0.42, 0.5) * (1 - lisse(y, 0.62, 0.7));
const torse = (x, y, z) => fondre(fondre(fondre(TRONC(x, y, z), MUSCLES(x, y, z), 0.026), TRAPEZE(x, y, z), 0.045), COU(x, y, z), 0.03) + colonne(x, y, z);

// --- Bras : deltoïde, biceps, triceps, muscles de l'avant-bras.
const B = segment(J, E, PLI, DEHORS);
const A = segment(E, W, PLI, DEHORS);
const HAUT = union([
  os(B(-0.02), B(1), 0.053, 0.04),
  os(B(0.0, -0.014, 0.006), B(0.33, -0.006, 0.014), 0.0565, 0.043), // deltoïde
  os(B(0.06, 0.014, 0.004), B(0.34, 0.01, 0.01), 0.05, 0.042), // deltoïde postérieur
  os(B(0.34, -0.02, 0), B(0.62, -0.021, 0), 0.0405, 0.0425), // biceps
  os(B(0.62, -0.021, 0), B(0.92, -0.006, 0), 0.0425, 0.036),
  os(B(0.24, 0.02, 0), B(0.54, 0.021, 0), 0.043, 0.0435), // triceps
  os(B(0.54, 0.021, 0), B(0.95, 0.008, 0), 0.0435, 0.035),
], 0.02);
const fin = (LONGUEURS[1] - 0.04) / LONGUEURS[1]; // la manche finit dans le gant
const BAS = union([
  os(A(0), A(fin), 0.041, 0.0265),
  os(E.clone().addScaledVector(PLI, 0.008).toArray(), A(0.1, 0.005), 0.0415, 0.041), // pointe du coude
  os(A(0.06, -0.01, 0.011), A(0.36, -0.008, 0.01), 0.041, 0.0415), // long supinateur
  os(A(0.36, -0.008, 0.01), A(0.7, -0.001, 0.002), 0.0415, 0.0295),
  os(A(0.12, 0.01, -0.007), A(0.38, 0.008, -0.005), 0.0405, 0.038), // fléchisseurs
], 0.018);
const bras = (x, y, z) => fondre(HAUT(x, y, z), BAS(x, y, z), 0.016);

// --- Jambe : quadriceps, ischio-jambiers, rotule, mollet, ourlet.
const DESSUS = V(0, 1, 0);
const C = segment(H, G, DESSUS, DEHORS);
const S = segment(G, CHEVILLE, V(0.3, 1, 0), DEHORS);
const CUISSE = union([
  os(C(-0.05, -0.006, -0.018), C(0.55, -0.002, 0.002), 0.082, 0.073),
  os(C(0.55, -0.002, 0.004), C(1, -0.002), 0.073, 0.054),
  os(C(0.16, 0.02, 0.012), C(0.62, 0.02, 0.008), 0.073, 0.062), // droit antérieur
  os(C(0.34, 0.006, 0.026), C(0.78, 0.008, 0.014), 0.062, 0.05), // vaste externe
  os(C(0.6, 0.006, -0.022), C(0.88, 0.004, -0.018), 0.05, 0.043), // vaste interne
  os(C(0.05, -0.034, 0.002), C(0.6, -0.03, 0.002), 0.075, 0.055), // ischio-jambiers, écrasés sur l'assise
], 0.03);
const FESSE = os([-0.2, 0.172, 0.062], [-0.12, 0.172, 0.08], 0.095, 0.09);
const MOLLET = union([
  os(S(0), S(0.5), 0.053, 0.047),
  os(S(0.5), S(0.84), 0.047, 0.044),
  os(C(0.97, 0.014), S(0.05, 0.012), 0.046, 0.044), // rotule
  os(S(0.1, 0.006), S(0.17, 0.004), 0.047, 0.046), // tubérosité du tibia
  os(S(0.12, -0.016, -0.006), S(0.36, -0.019, -0.006), 0.047, 0.051), // jumeau interne
  os(S(0.12, -0.014, 0.01), S(0.32, -0.016, 0.01), 0.046, 0.049), // jumeau externe
  os(S(0.36, -0.018, 0), S(0.7, -0.008, 0), 0.051, 0.045),
  os(S(0.82, -0.001), S(1.05, 0.001), 0.0465, 0.0515), // ourlet lâche sur la bottine
], 0.02);
const axeS = CHEVILLE.clone().sub(G).normalize();
const jambe = (x, y, z) => {
  const d = fondre(fondre(CUISSE(x, y, z), FESSE(x, y, z), 0.05), MOLLET(x, y, z), 0.018);
  const bout = (x - CHEVILLE.x) * axeS.x + (y - CHEVILLE.y) * axeS.y + (z - CHEVILLE.z) * axeS.z - 0.003;
  return -fondre(-d, -bout, 0.008);
};

// --- Baquet : distance à la face intérieure de la coque, côté occupant.
const baquet = (() => {
  const g = construireSiege(null).geometry;
  const p = g.attributes.position;
  const centre = V(-0.18, 0.36, 0);
  const tri = [];
  const [a, b, c] = [V(), V(), V()];
  for (let i = 0; i < g.index.count; i += 3) {
    [a, b, c].forEach((v, k) => v.fromBufferAttribute(p, g.index.getX(i + k)));
    const t = new THREE.Triangle(a.clone(), b.clone(), c.clone());
    const n = t.getNormal(V());
    const m = t.getMidpoint(V());
    // Face intérieure seulement ; l'assise et le dossier regardent l'occupant.
    if (t.getArea() < 1e-8 || n.dot(centre.clone().sub(m)) < 0.02 || m.z < -0.03) continue;
    tri.push({ t, n, m });
  }
  const min = [-0.64, 0.05, -0.02];
  const pas = 0.0125;
  const [nx, ny, nz] = [62, 46, 22];
  const grille = new Float32Array(nx * ny * nz);
  const q = V();
  const r = V();
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    q.set(min[0] + i * pas, min[1] + j * pas, min[2] + k * pas);
    let d2 = Infinity;
    let signe = 1; // passé le bord de la coque, rien ne retient le corps
    for (const { t, n, m } of tri) {
      if (m.distanceToSquared(q) > (Math.sqrt(d2) + 0.05) ** 2) continue;
      t.closestPointToPoint(q, r);
      const e = r.distanceToSquared(q);
      if (e < d2 - 1e-10) { d2 = e; r.subVectors(q, r); const c0 = r.dot(n) / (Math.sqrt(e) || 1); signe = c0 < -0.93 ? -1 : 1; }
    }
    grille[i + nx * (j + ny * k)] = Math.sqrt(d2) * Math.sign(signe);
  }
  return (x, y, z) => {
    const u = (x - min[0]) / pas;
    const v = (y - min[1]) / pas;
    const w = (z - min[2]) / pas;
    if (u < 0 || v < 0 || w < 0 || u >= nx - 1 || v >= ny - 1 || w >= nz - 1) return 1;
    const [i, j, k] = [Math.floor(u), Math.floor(v), Math.floor(w)];
    const [fu, fv, fw] = [u - i, v - j, w - k];
    let s = 0;
    for (let o = 0; o < 8; o++) s += grille[i + (o & 1) + nx * (j + ((o >> 1) & 1) + ny * (k + (o >> 2)))] * (o & 1 ? fu : 1 - fu) * (o & 2 ? fv : 1 - fv) * (o & 4 ? fw : 1 - fw);
    return s;
  };
})();

// Le volume, sans les plis : bras contre la poitrine, cuisses dans le bassin,
// et tout ce qui appuie sur la coque s'y écrase.
const q0 = V();
function volume(x, y, zz) {
  const z = Math.abs(zz);
  const t = q0.set(x, y, z).sub(J).dot(axeB) / LONGUEURS[0];
  let d = fondre(torse(x, y, z), jambe(x, y, z), 0.03);
  // Fondu large sur l'épaule, serré sous l'aisselle : pas de toile tendue.
  const dessus = 0.3 + 0.7 * lisse(y - J.y, -0.045, 0.015);
  d = fondre(d, bras(x, y, z), (0.05 - 0.044 * lisse(t, 0.02, 0.4)) * dessus);
  const s = 0.0035 - baquet(x, y, z);
  if (s > -0.05) d = -fondre(-d, -s, 0.016);
  // Col : coupé net, sous le casque.
  return Math.max(d, y - 0.765);
}
const axeB = E.clone().sub(J).normalize();
const axeA = W.clone().sub(E).normalize();
const genouPlan = G.clone().sub(H).normalize().add(axeS).normalize();
const coudePlan = axeB.clone().add(axeA).normalize();

// --- Patron : axe courbe de chaque pièce et coordonnées à plat (tenue.js).
class Axe {
  // `zero` : points de l'axe où la longueur vaut `longueurs`.
  constructor(points, longueurs, devant, droite, etire = 1) {
    const c = new THREE.CatmullRomCurve3(points, false, "centripetal");
    const n = points.length - 1;
    this.pts = Array.from({ length: 241 }, (_, k) => {
      const t = k / 240;
      const i = Math.min(n - 1, Math.floor(t * n));
      const p = c.getPoint(t);
      const tg = c.getTangent(t);
      const av = devant.clone().addScaledVector(tg, -devant.dot(tg)).normalize();
      const la = V().crossVectors(tg, av);
      if (la.dot(droite) < 0) la.negate();
      return { p, tg, av, la, l: longueurs[i] + (longueurs[i + 1] - longueurs[i]) * (t * n - i) };
    });
    this.etire = etire;
  }
  lire(x, y, z) {
    let m = 0;
    let d = Infinity;
    for (let k = 0; k < this.pts.length; k++) {
      const { p } = this.pts[k];
      const e = (x - p.x) ** 2 + (y - p.y) ** 2 + (z - p.z) ** 2;
      if (e < d) { d = e; m = k; }
    }
    const { p, tg, av, la, l } = this.pts[m];
    const r = q0.set(x - p.x, y - p.y, z - p.z);
    // Entre deux points de l'axe : la longueur reste continue.
    const v = this.pts[Math.min(240, m + 1)];
    const w = this.pts[Math.max(0, m - 1)];
    const dl = (v.l - w.l) / v.p.distanceTo(w.p);
    return [Math.atan2(r.dot(la) * this.etire, r.dot(av)), l + THREE.MathUtils.clamp(r.dot(tg), -0.02, 0.02) * dl];
  }
}
const pt = (a) => V(...a);
// Une articulation est arrondie : l'axe coupe un peu l'angle.
const rond = (P, M, Q, l1, l2, e) => {
  const u = P.clone().sub(M).normalize();
  const w = Q.clone().sub(M).normalize();
  return [[M.clone().addScaledVector(u, e), l1 - e], [M.clone().addScaledVector(u, e * 0.3).addScaledVector(w, e * 0.3), l1], [M.clone().addScaledVector(w, e), l1 + e]];
};
const axe = (etapes, ...r) => new Axe(etapes.map((e) => e[0]), etapes.map((e) => e[1]), ...r);
const LC = H.distanceTo(G);
const LS = G.distanceTo(CHEVILLE);
const AXES = {
  tronc: axe([[pt(T(-0.2, 0.01, 0)), -0.2], [pt(T(0, 0.01, 0)), 0], [pt(T(0.2, 0.008, 0)), 0.2], [pt(T(0.36, 0.008, 0)), 0.36], [V(-0.415, 0.58, 0), 0.47], [V(-0.446, 0.655, 0), 0.552], [V(-0.437, 0.78, 0), 0.677]], V(1, 0, 0), DEHORS, 0.81),
  bras: axe([[J.clone().addScaledVector(axeB, -0.1), -0.1], [J, 0], [J.clone().lerp(E, 0.5), 0.155], ...rond(J, E, W, 0.31, LONGUEURS[1], 0.045), [E.clone().lerp(W, 0.55), 0.31 + 0.55 * LONGUEURS[1]], [W, 0.585], [W.clone().addScaledVector(axeA, 0.02), 0.605]], V(0, 0.6, 0.8), PLI),
  jambe: axe([[H.clone().addScaledVector(G.clone().sub(H).normalize(), -0.16), -0.16], [H, 0], [H.clone().lerp(G, 0.5), LC / 2], ...rond(H, G, CHEVILLE, LC, LS, 0.05), [G.clone().lerp(CHEVILLE, 0.55), LC + LS * 0.55], [CHEVILLE, LC + LS], [CHEVILLE.clone().addScaledVector(axeS, 0.02), LC + LS + 0.02]], V(0, 1, 0), DEHORS),
};
// À quelle pièce appartient un point, et de combien (en mètres).
// Deux lignes de couture, chacune là où sa fonction s'annule : l'emmanchure
// (négative dans la manche) et la hanche (négative dans la jambe).
const frontieres = (x, y, z) => {
  const [a, b, c] = [torse(x, y, z), bras(x, y, z), jambe(x, y, z)];
  // La couture de la hanche passe plus bas sur la cuisse que le pli de l'aine.
  const t = q0.set(x, y, z).sub(H).dot(axeC) / LC;
  const cj = c + 0.03 * (1 - lisse(t, 0.0, 0.3));
  return [b - Math.min(a, c) + 0.012, cj - a];
};
const appartenir = (x, y, z) => {
  const [m, j] = frontieres(x, y, z);
  if (m < 0) return ["bras", -m];
  return [j < 0 ? "jambe" : "tronc", Math.min(m, Math.abs(j))];
};
const axeC = G.clone().sub(H).normalize();
const aPlat = (piece, x, y, z) => {
  const [a, l] = AXES[piece].lire(x, y, z);
  return [a * rayonPatron(piece, l), l - PIECES[piece].debut, a, l];
};
const SAIGNEE = E.clone().addScaledVector(PLI, -0.035);
const AISSELLE = J.clone().addScaledVector(axeB, 0.035).add(V(0.01, -0.06, -0.02));
// Hauteur des plis en un point, z signé.
function plis(x, y, z) {
  const c = z < 0 ? -1 : 1;
  const m = Math.abs(z);
  const [piece, marge] = appartenir(x, y, m);
  if (marge < 0.002) return 0;
  const [u, v] = aPlat(piece, x, y, m);
  const h = piece === "tronc" ? creuser(piece, 0, u * c, v) : creuser(piece, c, u, v, 0.0125 - 0.004 * (1 - lisse(q0.set(x, y, m).distanceTo(SAIGNEE), 0.05, 0.08)));
  // Sous l'aisselle, la toile doit s'ouvrir quand le bras se lève : pas de pli.
  const creux = 1 - lisse(q0.set(x, y, m).distanceTo(AISSELLE), 0.045, 0.085);
  return h * lisse(marge, 0.002, 0.014 + 0.02 * creux) * (1 - 0.8 * creux);
}

const b64 = (a) => Buffer.from(a.buffer, a.byteOffset, a.byteLength).toString("base64");

// Maillage deux fois plus fin autour d'un point : chaque arête dont le milieu
// est dans la boule est coupée en deux.
function affiner(sommets, triangles, centre, rayon, plaquer) {
  const milieux = new Map();
  const milieu = (i, j) => {
    const cle = i < j ? `${i}/${j}` : `${j}/${i}`;
    if (!milieux.has(cle)) {
      const p = sommets[i].clone().add(sommets[j]).multiplyScalar(0.5);
      milieux.set(cle, p.distanceTo(centre) < rayon ? sommets.push(plaquer(p, 0, 4)) - 1 : -1);
    }
    return milieux.get(cle);
  };
  return triangles.flatMap((t) => {
    const m = t.map((i, k) => milieu(i, t[(k + 1) % 3]));
    const n = m.filter((v) => v >= 0).length;
    if (!n) return [t];
    if (n === 3) return [[t[0], m[0], m[2]], [m[0], t[1], m[1]], [m[2], m[1], t[2]], m];
    const k = n === 1 ? m.findIndex((v) => v >= 0) : (m.findIndex((v) => v < 0) + 1) % 3;
    const [a, b, c] = [t[k], t[(k + 1) % 3], t[(k + 2) % 3]];
    if (n === 1) return [[a, m[k], c], [m[k], b, c]];
    const [p, q] = [m[k], m[(k + 1) % 3]]; // milieux de ab et de bc
    return [[p, b, q], [a, p, q], [a, q, c]];
  });
}

// Découpe le maillage le long des lignes de couture : chaque triangle tombe en
// entier dans une seule pièce. Un sommet tout proche de la ligne y est posé, les
// autres arêtes traversées reçoivent un sommet. Rend la pièce de chaque triangle
// et les lignes, comme suites de sommets.
function decouper(sommets, triangles, plaquer) {
  const ligne = new Set();
  const trancher = (k, permis) => {
    const voisins = sommets.map(() => new Set());
    for (const [a, b, c] of triangles) { voisins[a].add(b).add(c); voisins[b].add(a).add(c); voisins[c].add(a).add(b); }
    let f = sommets.map((p) => frontieres(p.x, p.y, p.z)[k]);
    // Une coupe de tailleur est une courbe douce.
    for (let t = 0; t < 14; t++) f = f.map((v, i) => { let s = 0; for (const j of voisins[i]) s += f[j]; return v * 0.4 + (0.6 * s) / voisins[i].size; });
    const actif = triangles.map((t) => t.every(permis));
    const touche = (i, j) => f[i] * f[j] < 0;
    const approche = new Map();
    triangles.forEach((t, q) => {
      if (!actif[q]) return;
      for (let e = 0; e < 3; e++) for (const [i, j] of [[t[e], t[(e + 1) % 3]], [t[(e + 1) % 3], t[e]]]) {
        if (!touche(i, j) || (sommets[i].z === 0) !== (sommets[j].z === 0)) continue;
        const u = f[i] / (f[i] - f[j]);
        if (u < 0.3 && u < (approche.get(i)?.u ?? 1)) approche.set(i, { u, p: sommets[i].clone().lerp(sommets[j], u) });
      }
    });
    for (const [i, { p }] of approche) { const z0 = sommets[i].z === 0; sommets[i].copy(p); if (z0) sommets[i].z = 0; f[i] = 0; ligne.add(i); }
    const neufs = new Map();
    const couper = (i, j) => {
      const cle = i < j ? `${i}/${j}` : `${j}/${i}`;
      if (!neufs.has(cle)) { f.push(0); ligne.add(sommets.length); neufs.set(cle, sommets.push(sommets[i].clone().lerp(sommets[j], f[i] / (f[i] - f[j]))) - 1); }
      return neufs.get(cle);
    };
    const suite = [];
    const cote = [];
    triangles.forEach((t, q) => {
      const s = t.map((i) => Math.sign(f[i]));
      if (!actif[q] || !(s.includes(1) && s.includes(-1))) { suite.push(t); cote.push(actif[q] ? Math.sign(s[0] + s[1] + s[2]) || 1 : 1); return; }
      const z = s.indexOf(0);
      if (z >= 0) {
        const [a, b, c] = [t[z], t[(z + 1) % 3], t[(z + 2) % 3]];
        const m = couper(b, c);
        suite.push([a, b, m], [a, m, c]);
        cote.push(Math.sign(f[b]), Math.sign(f[c]));
        return;
      }
      const o = s.findIndex((v, i) => v !== s[(i + 1) % 3] && v !== s[(i + 2) % 3]);
      const [a, b, c] = [t[o], t[(o + 1) % 3], t[(o + 2) % 3]];
      const [m, n] = [couper(a, b), couper(a, c)];
      suite.push([a, m, n]);
      cote.push(s[o]);
      if (sommets[m].distanceTo(sommets[c]) < sommets[n].distanceTo(sommets[b])) suite.push([m, b, c], [m, c, n]); else suite.push([m, b, n], [b, c, n]);
      cote.push(-s[o], -s[o]);
    });
    triangles = suite;
    return cote;
  };
  const manche = trancher(0, () => true);
  const avant = triangles;
  const deManche = new Set();
  avant.forEach((t, q) => { if (manche[q] < 0) t.forEach((i) => deManche.add(i)); });
  const jambes = trancher(1, (i) => !deManche.has(i));
  // La seconde découpe ne touche pas aux manches : on les reconnaît à leurs sommets.
  const pieces = triangles.map((t, q) => (t.every((i) => deManche.has(i)) && frontieres(...t.reduce((s, i) => s.add(sommets[i]), V()).divideScalar(3).toArray())[0] < 0.006 ? "bras" : jambes[q] < 0 ? "jambe" : "tronc"));
  // Lignes : arêtes entre deux pièces, mises bout à bout.
  const bords = new Map();
  triangles.forEach((t, q) => t.forEach((i, e) => {
    const j = t[(e + 1) % 3];
    const cle = i < j ? `${i}/${j}` : `${j}/${i}`;
    bords.set(cle, [...(bords.get(cle) ?? []), pieces[q]]);
  }));
  const suivants = new Map();
  for (const [cle, p] of bords) {
    if (p.length < 2 || p[0] === p[1]) continue;
    const [i, j] = cle.split("/").map(Number);
    const nom = p.includes("bras") ? "bras" : "jambe";
    for (const [u, v] of [[i, j], [j, i]]) suivants.set(u, [...(suivants.get(u) ?? []), { v, nom }]);
  }
  const lignes = [];
  const faits = new Set();
  const departs = [...suivants.keys()].sort((a, b) => suivants.get(a).length - suivants.get(b).length);
  for (const d of departs) {
    if (faits.has(d)) continue;
    const pts = [d];
    faits.add(d);
    const nom = suivants.get(d)[0].nom;
    for (let i = d; ;) {
      const s = suivants.get(i).find(({ v }) => !faits.has(v));
      if (!s) { if (pts.length > 2 && suivants.get(i).some(({ v }) => v === d)) pts.push(d); break; }
      i = s.v;
      faits.add(i);
      pts.push(i);
    }
    lignes.push({ nom, pts });
  }
  // Détendues le long de la surface : plus aucun zigzag.
  for (const { pts } of lignes) {
    const ferme = pts[0] === pts.at(-1);
    const n = pts.length - (ferme ? 1 : 0);
    for (let t = 0; t < 12; t++) {
      const neuf = Array.from({ length: n }, (_, k) => {
        const p = sommets[pts[k]];
        if (!ferme && (k === 0 || k === n - 1)) return p.clone();
        const q = p.clone().multiplyScalar(0.5).addScaledVector(sommets[pts[(k + n - 1) % n]], 0.25).addScaledVector(sommets[pts[(k + 1) % n]], 0.25);
        plaquer(q, 0, 2);
        if (p.z === 0) q.z = 0;
        return q;
      });
      neuf.forEach((q, k) => sommets[pts[k]].copy(q));
    }
  }
  return { triangles, pieces, lignes };
}

export function modelerCorps(pas = 0.0125) {
  const o = outils(volume);
  const { sommets, triangles: entiers } = o.mailler({ min: [-0.66, 0.05, 0], max: [0.6, 0.8, 0.42], pas, symetrie: true, tours: 8 });
  const faux = sommets.filter((p) => !p.toArray().every(Number.isFinite)).length;
  if (faux) throw new Error(`${faux} sommets invalides`);
  const { triangles, pieces: quelle, lignes } = decouper(sommets, affiner(sommets, entiers, SAIGNEE, 0.058, o.plaquer), o.plaquer);
  const n = sommets.length;

  // Part de chaque os : épaule (elle avance), bras, avant-bras, ou cuisse,
  // tibia. Le reste suit le châssis.
  const q = V();
  let poids = sommets.map((p) => {
    const [a, b, c] = [torse(p.x, p.y, p.z), bras(p.x, p.y, p.z), jambe(p.x, p.y, p.z)];
    const t = q.copy(p).sub(J).dot(axeB) / LONGUEURS[0];
    const part = lisse(a - b, -0.024, 0.045) * lisse(t, -0.3, 0.14) * (1 - lisse(b, 0.02, 0.05));
    const av = lisse(q.copy(p).sub(E).dot(coudePlan), -0.04, 0.04) * (t > 0.5 ? 1 : 0);
    const r = q.copy(p).sub(J).length();
    const clav = (1 - lisse(r, 0.045, 0.2)) * lisse(p.z, 0.03, 0.12) * (1 - part);
    const tc = q.copy(p).sub(H).dot(axeC) / LC;
    const cu = lisse(a - c, -0.03, 0.05) * lisse(tc, 0, 0.3);
    const ti = lisse(q.copy(p).sub(G).dot(genouPlan), -0.045, 0.045) * (tc > 0.5 ? 1 : 0);
    return [clav, part * (1 - av), part * av, cu * (1 - ti), cu * ti];
  });
  const voisins = sommets.map(() => new Set());
  for (const [a, b, c] of triangles) { voisins[a].add(b).add(c); voisins[b].add(a).add(c); voisins[c].add(a).add(b); }
  // Adoucis de proche en proche : aucune pointe aux aisselles ni à l'aine.
  // Le bras entraîne un peu la poitrine et le dos : la toile s'y répartit.
  for (let k = 0; k < 20; k++) poids = poids.map((w, i) => w.map((v, j) => { if (k >= 8 && (j > 1 || sommets[i].distanceTo(J) > 0.17)) return v; let s = 0; for (const m of voisins[i]) s += poids[m][j]; return v * 0.5 + (0.5 * s) / voisins[i].size; }));

  // Au milieu du corps, les deux moitiés se touchent : rien n'y suit un membre.
  poids = poids.map((w, i) => w.map((v) => v * lisse(sommets[i].z, 0, 0.03)));

  // Normales du maillage sans plis : le jeu les recalcule de la même façon pour
  // remettre les plis en relief.
  const nues = sommets.map(() => V());
  for (const [a, b, c] of triangles) {
    const nf = V().subVectors(sommets[b], sommets[a]).cross(q.subVectors(sommets[c], sommets[a]));
    for (const i of [a, b, c]) nues[i].add(nf);
  }
  nues.forEach((v, i) => { if (sommets[i].z === 0) v.z = 0; v.normalize(); });

  // Une forme par côté : les mêmes sommets, déplacés par les plis de ce côté.
  const cotes = [1, -1].map((c) => {
    const champ = (x, y, z) => volume(x, y, z) - plis(x, y, z);
    const oc = outils(champ);
    const obstacle = (x, y, z) => Math.min(volume(x, y, z), baquet(x, y, Math.abs(z)) + 0.002);
    return sommets.map((p, i) => {
      const m = V(p.x, p.y, p.z * c);
      const nn = nues[i].clone();
      nn.z *= c;
      // Dans la coque, la toile est aplatie.
      const libre = lisse(baquet(p.x, p.y, p.z), 0.004, 0.02);
      const h = plis(m.x, m.y, m.z) * libre;
      m.addScaledVector(nn, h);
      const nor = oc.normale(m, V(), 0.0035);
      if (p.z === 0) m.z = 0;
      return { h, n: nor, ombre: o.ombrage(m, nn, { portee: 0.06, force: 0.9 - 0.55 * (1 - lisse(q.copy(p).distanceTo(AISSELLE), 0.05, 0.11)), obstacle }) };
    });
  });

  // Dépliage : chaque triangle est lu dans sa pièce.
  const S_ = [];
  const index = [];
  const vus = new Map();
  const pieces = ["tronc", "bras", "jambe"];
  const coords = sommets.map(() => ({}));
  const lire = (i, piece) => (coords[i][piece] ??= aPlat(piece, sommets[i].x, sommets[i].y, sommets[i].z));
  for (const [q1, t] of triangles.entries()) {
    const piece = quelle[q1];
    const uv = t.map((i) => lire(i, piece));
    index.push(...t.map((i, k) => {
      let [u, v, a, l] = uv[k];
      if (sommets[i].z === 0 && piece === "tronc") a = Math.abs(a) > Math.PI / 2 ? Math.PI : 0;
      if (a - uv[0][2] > Math.PI) a -= TAU; else if (a - uv[0][2] < -Math.PI) a += TAU;
      u = a * rayonPatron(piece, l);
      const cle = `${i}/${piece}/${u.toFixed(4)}`;
      if (!vus.has(cle)) vus.set(cle, S_.push({ i, piece: pieces.indexOf(piece), u, v }) - 1);
      return vus.get(cle);
    }));
  }
  const m = S_.length;
  if (m * 2 > 65535) throw new Error("trop de sommets");
  // Membres d'abord : la vue cockpit ne dessine qu'eux. Le haut du deltoïde est
  // masqué avec le torse.
  const haut = (k) => { const { i, piece } = S_[k]; return piece === 2 ? lire(i, "jambe")[3] > 0.02 : piece === 1 && lire(i, "bras")[3] > 0.1; };
  const tris = [];
  for (let k = 0; k < index.length; k += 3) tris.push(index.slice(k, k + 3));
  const membre = tris.map((t) => t.every(haut));
  const { ordre, indices } = ranger([tris.filter((_, k) => membre[k]), tris.filter((_, k) => !membre[k])], m);

  const lo = ["x", "y", "z"].map((k) => sommets.reduce((s, p) => Math.min(s, p[k]), 9));
  const etendue = Math.max(...["x", "y", "z"].map((k, j) => sommets.reduce((s, p) => Math.max(s, p[k] - lo[j]), 0)));
  const pasP = etendue / 65535;
  const P = new Uint16Array(n * 3);
  const D = new Int8Array(n * 2);
  const N = new Int8Array(n * 6);
  const O = new Uint8Array(n * 2);
  const K = new Uint8Array(n * 5);
  const PAS_PLI = 0.0001;
  sommets.forEach((p, i) => {
    ["x", "y", "z"].forEach((k, j) => (P[i * 3 + j] = Math.round((p[k] - lo[j]) / pasP)));
    cotes.forEach((c, j) => {
      D[i * 2 + j] = Math.round(THREE.MathUtils.clamp(c[i].h / PAS_PLI, -127, 127));
      O[i * 2 + j] = Math.round(c[i].ombre * 255);
      ["x", "y", "z"].forEach((k, l) => (N[i * 6 + j * 3 + l] = Math.round(c[i].n[k] * 127)));
    });
    poids[i].forEach((v, j) => (K[i * 5 + j] = Math.round(THREE.MathUtils.clamp(v, 0, 1) * 255)));
  });
  const I = new Uint16Array(m);
  const UV = new Int16Array(m * 2);
  const Z = new Uint8Array(m);
  ordre.map((k) => S_[k]).forEach((s, k) => { I[k] = s.i; UV[k * 2] = Math.round(s.u * 20000); UV[k * 2 + 1] = Math.round(s.v * 20000); Z[k] = s.piece; });

  // Lignes de couture à plat, dans chacune des deux pièces qu'elles réunissent ;
  // en dixièmes de millimètre. Le patron y grave la couture (tenue.js).
  const coutures = lignes.flatMap(({ nom, pts }) => [nom, "tronc"].map((piece) => {
    let avant = null;
    return [piece, pts.flatMap((i) => {
      let [, v, a, l] = lire(i, piece);
      if (avant !== null) a += Math.round((avant - a) / TAU) * TAU;
      avant = a;
      return [Math.round(a * rayonPatron(piece, l) * 1e4), Math.round(v * 1e4)];
    })];
  }));
  console.log(`coutures : ${lignes.map(({ nom, pts }) => `${nom} ${pts.length} points, ${(pts.slice(1).reduce((s, i, k) => s + sommets[i].distanceTo(sommets[pts[k]]), 0) * 100).toFixed(0)} cm${pts[0] === pts.at(-1) ? "" : " (ouverte)"}`).join(" ; ")}`);

  // --- Mensurations, lues sur la forme sans pli.
  const loin = (f, c, dir) => { let r = 0; while (f(c.x + dir.x * r, c.y + dir.y * r, c.z + dir.z * r) < 0 && r < 0.5) r += 0.0005; return r; };
  const tour = (f, c, a, b) => { let l = 0; let p0 = null; for (let k = 0; k <= 90; k++) { const g = (k / 90) * TAU; const dir = a.clone().multiplyScalar(Math.cos(g)).addScaledVector(b, Math.sin(g)); const p = c.clone().addScaledVector(dir, loin(f, c, dir)); if (p0) l += p.distanceTo(p0); p0 = p; } return l * 100; };
  const base = (d) => { const a = V(0, 1, 0).addScaledVector(d, -d.y).normalize(); return [a, V().crossVectors(d, a)]; };
  const sym = (f) => (x, y, z) => f(x, y, Math.abs(z));
  const ep = (s) => { const c = pt(T(s, 0.008, 0)); return (loin(sym(torse), c, F) + loin(sym(torse), c, F.clone().negate())) * 100; };
  const la = (s) => loin(sym(torse), pt(T(s, 0.008, 0)), DEHORS) * 200;
  const maxZ = (filtre) => sommets.filter(filtre).reduce((s, p) => Math.max(s, p.z), 0) * 200;
  const sec = (s) => tour(sym(torse), pt(T(s, 0.008, 0)), F, DEHORS);
  const tb = (t) => tour(bras, pt(B(t)), ...base(axeB));
  const ta = (t) => tour(bras, pt(A(t)), ...base(axeA));
  const tc = (t) => tour(jambe, pt(C(t)), ...base(axeC));
  const ts = (t) => tour(jambe, pt(S(t)), ...base(axeS));
  const tableau = [
    ["épaule-coude", LONGUEURS[0] * 100, "32,7-34,1 (acromion-radius)"], ["coude-poignet", LONGUEURS[1] * 100, "26,0-27,4"],
    ["largeur d'épaules", maxZ((p) => p.y > 0.55), "49,0-53,0"], ["largeur aux coudes", maxZ((p) => p.x < 0), "54,7-61,3 (bras au corps)"],
    ["tour de poitrine", sec(0.37), "99,8-111,6"], ["épaisseur de poitrine", ep(0.37), "23,6-27,2"],
    ["tour de taille", sec(0.17), "85,7-101,1"], ["épaisseur de taille", ep(0.17), "21,1-25,9"], ["largeur de taille", la(0.17), "30,1-34,9"],
    ["largeur de bassin assis", maxZ((p) => p.x < -0.12 && p.y < 0.3), "35,9-39,5"],
    ["cou", tour(sym(torse), V(-0.446, 0.725, 0), DEHORS, V(1, 0.1, 0).normalize()), "38,0-41,2"],
    ["tour de bras", Math.max(tb(0.45), tb(0.55), tb(0.62)), "33,4-37,8 (contracté)"], ["avant-bras", Math.max(ta(0.25), ta(0.35)), "29,5-32,3 (contracté)"],
    ["haut de cuisse", Math.max(tc(0.3), tc(0.24)), "58,8-65,9"], ["bas de cuisse", tc(0.84), "38,8-42,7"], ["mollet", Math.max(ts(0.28), ts(0.36)), "37,3-41,2"],
  ];
  console.log("Mensurations en cm, toile comprise | ANSUR II, 25e-75e centile, peau nue");
  for (const [nom, v, ref] of tableau) console.log(`  ${nom.padEnd(26)} ${v.toFixed(1).padStart(6)} | ${ref}`);

  // Dégagements : réservoir, et coque du siège.
  const reservoir = (x, y, z) => { const d = [Math.abs(x - 0.31) - 0.11, Math.abs(y - 0.2025) - 0.1305, Math.abs(z) - 0.085]; return Math.hypot(...d.map((v) => Math.max(v, 0))) + Math.min(0, Math.max(...d)); };
  let [dR, dS] = [1, 1];
  cotes.forEach((c, k) => sommets.forEach((p, i) => { const nn = nues[i].clone().multiplyScalar(c[i].h).add(p); dR = Math.min(dR, reservoir(nn.x, nn.y, nn.z)); dS = Math.min(dS, baquet(nn.x, nn.y, nn.z)); }));
  console.log(`dégagements (mm) : réservoir ${(dR * 1e3).toFixed(0)}, coque du siège ${(dS * 1e3).toFixed(1)}`);
  console.log(`corps entier : ${tris.length * 2} triangles (membres ${membre.filter(Boolean).length * 2}), ${m * 2} sommets`);
  return { lo: lo.map((v) => +v.toFixed(6)), pas: pasP, n, m, pasPli: PAS_PLI, membres: membre.filter(Boolean).length * 3, p: b64(P), d: b64(D), no: b64(N), o: b64(O), w: b64(K), s: b64(I), uv: b64(UV), z: b64(Z), coutures, aisselle: AISSELLE.toArray().map((v) => +v.toFixed(4)), ni: index.length, i: b64(indices) };
}
