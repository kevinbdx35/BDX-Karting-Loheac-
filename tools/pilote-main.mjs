// Main gantée, refermée sur la jante du volant.
//
// Repère de la main droite : x vers l'extérieur du volant, y vers le haut dans
// le plan du volant, z vers le pilote ; la jante passe à l'origine.
//
// Prise d'un vrai volant à 9 h 15 : la jante traverse la paume en biais, les
// doigts s'enroulent en légère hélice, et le métacarpe descend vers
// l'avant-bras au lieu de partir droit vers le pilote.

import * as THREE from "three";
import { Peau, couture, empiecement, fondre, os, outils, union } from "./modelage.mjs";

const RJ = 0.15;
const SECTEURS = 22; // de la manchette, voir src/game/karts/gant.js
const courbe = (y) => Math.sqrt(RJ * RJ - y * y) - RJ;
const rad = (a) => (a * Math.PI) / 180;
const sur = (angle, d, y) => [Math.cos(rad(angle)) * d + courbe(y), y, -Math.sin(rad(angle)) * d];
const vec = (a) => new THREE.Vector3(...a);

// Centre du poignet, direction vers l'avant-bras, côté du pouce.
export const POIGNET = [0.0375, -0.0585, 0.0755];
export const SORTIE = new THREE.Vector3(0, -0.77, 0.638).normalize();
export const POUCE_VERS = new THREE.Vector3(0, 0.638, 0.77).normalize();
const W = vec(POIGNET);
const autour = (k, l, x = 0) => W.clone().addScaledVector(SORTIE, k).addScaledVector(POUCE_VERS, l).add(new THREE.Vector3(x, 0, 0)).toArray();

// Doigts : base [x, y, z], rayon, angles des articulations autour de la jante,
// montée en hélice. Longueurs de phalanges d'un adulte, gant compris.
const DOIGTS = [
  { base: [0.0465, 0.036, 0.0255], r: 0.0114, angles: [30, 84, 134], monte: [0.008, 0.013, 0.014] },
  { base: [0.0485, 0.0118, 0.021], r: 0.012, angles: [36, 92, 145], monte: [0.0085, 0.0135, 0.0145] },
  { base: [0.0475, -0.0122, 0.0155], r: 0.0116, angles: [42, 96, 147], monte: [0.0085, 0.0135, 0.0145] },
  { base: [0.044, -0.0345, 0.0085], r: 0.0102, angles: [46, 97, 141], monte: [0.007, 0.011, 0.012] },
].map(({ base, r, angles, monte }) => {
  const a = [
    [base[0] + courbe(base[1]), base[1], base[2]],
    sur(angles[0], 0.0235 + r, base[1] + monte[0]),
    sur(angles[1], 0.0222 + r, base[1] + monte[1]),
    sur(angles[2], 0.0215 + r * 0.9, base[1] + monte[2]),
  ];
  return { r, a };
});
const mi = (p, q, t) => p.map((x, k) => x + (q[k] - x) * t);
const doigt = ({ r, a }) => union([
  // Phalanges un peu creusées au milieu, articulations plus larges.
  ...[0, 1, 2].flatMap((k) => {
    const [r0, r1] = [[1.1, 1.03], [1.03, 0.97], [0.97, 0.86]][k];
    const m = mi(a[k], a[k + 1], 0.5);
    return [os(a[k], m, r * r0, r * ((r0 + r1) / 2) * 0.95), os(m, a[k + 1], r * ((r0 + r1) / 2) * 0.95, r * r1)];
  }),
], 0.003);
const DOIGT = DOIGTS.map(doigt);

const METACARPES = union(DOIGTS.map(({ a, r }, i) => os(a[0], autour(-0.012, 0.0125 - i * 0.0085, 0.001), r * 1.12, 0.0135)), 0.012);
// Têtes des métacarpiens : les bosses du poing.
const JOINTURES = union(DOIGTS.map(({ a, r }, i) => os([a[0][0] + (i ? 0.0028 : 0.001), a[0][1], a[0][2] + 0.001], [a[0][0] + 0.002, a[0][1] - 0.003, a[0][2] + 0.008], r * (i ? 1.03 : 0.94), r * 0.85)), 0.004);
const POIGNET_V = union([os(autour(-0.02, 0.0115), autour(0.03, 0.012), 0.0178, 0.0172), os(autour(-0.02, -0.0115), autour(0.03, -0.012), 0.0178, 0.0172)], 0.01);
// Éminences de la paume : côté petit doigt, puis côté pouce.
const TALON = os([0.033, -0.04, 0.0265], autour(-0.012, -0.015, -0.004), 0.0158, 0.0165);
const CMC = autour(-0.018, 0.021, -0.011);
const MCP = [0.0155, -0.0005, 0.0515];
// Le pouce croche la jante par-dessus : il plie à ses deux articulations et sa
// pulpe appuie côté intérieur, face aux doigts.
const IP = sur(-101, 0.0338, 0.021);
const BOUT = sur(-146, 0.0312, 0.034);
const THENAR = union([os(CMC, mi(CMC, MCP, 0.55), 0.0178, 0.0186), os(mi(CMC, MCP, 0.55), MCP, 0.0186, 0.0142), os([0.0335, -0.012, 0.047], MCP, 0.0125, 0.0125)], 0.012);
const POUCE = union([
  os(MCP, mi(MCP, IP, 0.5), 0.0138, 0.0118),
  os(mi(MCP, IP, 0.5), IP, 0.0118, 0.0127),
  os(IP, mi(IP, BOUT, 0.55), 0.0125, 0.0127),
  os(mi(IP, BOUT, 0.55), BOUT, 0.0127, 0.0102),
], 0.004);

// Distance à la jante et à la platine du volant : le gant s'y écrase.
export const jante = (x, y, z) => Math.hypot(Math.hypot(x + RJ, y) - RJ, z) - 0.0215;
const platine = (x, y, z) => {
  const d = [x + 0.013, Math.abs(y - 0.009) - 0.021, Math.abs(z + 0.0035) - 0.0025];
  return Math.hypot(...d.map((v) => Math.max(v, 0))) + Math.min(0, Math.max(...d));
};

// Plis du cuir en travers des articulations, côté dos.
const PLIS = DOIGTS.flatMap(({ a, r }) => [[a[1], a[0], a[2], r], [a[2], a[1], a[3], r]]).concat([[IP, MCP, BOUT, 0.012]]).map(([c, p, q, r]) => ({ c: vec(c), axe: vec(q).sub(vec(p)).normalize(), r }));
const d0 = new THREE.Vector3();
function plis(x, y, z) {
  let s = 0;
  for (const { c, axe, r } of PLIS) {
    const l = d0.set(x - c.x, y - c.y, z - c.z).length();
    if (l > r * 2.2) continue;
    const t = d0.dot(axe);
    s += 0.00042 * Math.cos((t / 0.0042) * Math.PI * 2) * Math.exp(-((t / 0.0055) ** 2)) * (1 - THREE.MathUtils.smoothstep(l, r * 1.5, r * 2.2));
  }
  return s;
}

function champ(x, y, z) {
  let d = fondre(METACARPES(x, y, z), TALON(x, y, z), 0.013);
  d = fondre(d, JOINTURES(x, y, z), 0.006);
  d = fondre(d, POIGNET_V(x, y, z), 0.016);
  d = fondre(d, THENAR(x, y, z), 0.014);
  d = fondre(d, POUCE(x, y, z), 0.006);
  let f = 1;
  for (const g of DOIGT) f = fondre(f, g(x, y, z), 0.0016);
  d = fondre(d, f, 0.0065) + plis(x, y, z);
  return Math.max(d, 0.0003 - jante(x, y, z), 0.0003 - platine(x, y, z));
}

export const TEINTES = { CLAIR: 0, SOMBRE: 1, COUTURE: 2, VIF: 3 };
export function modelerMain(pas = 0.0044) {
  const o = outils(champ);
  const peau = new Peau();
  const obstacle = (x, y, z) => Math.min(champ(x, y, z), jante(x, y, z));
  const decrire = (teinte) => (p, n) => ({ teinte, ombre: o.ombrage(p, n, { portee: 0.016, force: 1.15, obstacle }), u: p.y / 0.05, v: p.z / 0.05 });
  const { sommets, triangles } = o.mailler({ min: [-0.052, -0.13, -0.052], max: [0.075, 0.08, 0.135], pas });
  const nor = sommets.map((p) => o.normale(p, new THREE.Vector3()));
  const omb = sommets.map((p, i) => o.ombrage(p, nor[i], { portee: 0.016, force: 1.15, obstacle }));
  const vus = new Map();
  const ab = new THREE.Vector3();
  const ac = new THREE.Vector3();
  for (const t of triangles) {
    // Écrasé contre la jante ou caché dans la manchette : inutile.
    if (t.every((i) => jante(...sommets[i].toArray()) < 0.0011)) continue;
    if (t.every((i) => ab.copy(sommets[i]).sub(W).dot(SORTIE) > 0.003)) continue;
    ab.subVectors(sommets[t[1]], sommets[t[0]]);
    ac.subVectors(sommets[t[2]], sommets[t[0]]);
    const m = ab.cross(ac).toArray().map(Math.abs);
    const axe = m.indexOf(Math.max(...m));
    peau.triangle(...t.map((i) => {
      const cle = i * 3 + axe;
      if (!vus.has(cle)) {
        const q = sommets[i].toArray();
        vus.set(cle, peau.sommet({ p: sommets[i], n: nor[i], teinte: 0, ombre: omb[i], u: q[(axe + 1) % 3] / 0.05, v: q[(axe + 2) % 3] / 0.05 }));
      }
      return vus.get(cle);
    }));
  }
  const nuPeau = peau.t.length;

  // Dos de la main : point entre la ligne des jointures (v = 0) et le poignet.
  const bases = new THREE.CatmullRomCurve3(DOIGTS.map(({ a }) => vec(a[0])));
  const dos = (u, v) => {
    const k = bases.getPoint(Math.min(1, Math.max(0, u)));
    const w = vec(autour(-0.008, 0.016 - 0.032 * u));
    return k.lerp(w, v).add(new THREE.Vector3(0.03, 0, 0)).toArray();
  };
  const { SOMBRE, COUTURE, VIF } = TEINTES;
  // Renfort moulé du dos, en chevron, puis liseré vif et patte du poignet.
  empiecement(peau, o, (u, v) => dos(0.03 + 0.94 * u, 0.14 + 0.36 * v + 0.07 * (1 - Math.abs(2 * u - 1)) * v), 0.0014, 18, 9, decrire(SOMBRE));
  empiecement(peau, o, (u, v) => dos(0.06 + 0.88 * u, 0.55 + 0.055 * v + 0.07 * (1 - Math.abs(2 * u - 1))), 0.0011, 16, 4, decrire(VIF));
  for (const { a, r } of DOIGTS) {
    const ligne = new THREE.CatmullRomCurve3(a.map(vec));
    const loin = (t, biais) => {
      const p = ligne.getPoint(t);
      const c = courbe(p.y);
      const l = Math.hypot(p.x - c, p.z);
      return [p.x + ((p.x - c) / l) * r * 1.4, p.y + biais, p.z + (p.z / l) * r * 1.4];
    };
    for (const cote of [-1, 1]) couture(peau, o, [0.12, 0.3, 0.5, 0.7, 0.9].map((t) => loin(t, cote * r * 0.78)), 0.0008, 14, decrire(COUTURE));
    // Renforts des deux premières phalanges, séparés au pli de l'articulation.
    empiecement(peau, o, (u, v) => loin(0.1 + 0.15 * u, (v - 0.5) * r * 1.15), 0.0011, 6, 5, decrire(SOMBRE));
    empiecement(peau, o, (u, v) => loin(0.42 + 0.14 * u, (v - 0.5) * r * 1.05), 0.0009, 5, 4, decrire(SOMBRE));
  }
  // Pouce : coutures de part et d'autre, renfort sur le dessus.
  const dessus = (t, l) => {
    const c = new THREE.CatmullRomCurve3([CMC, MCP, IP, BOUT].map(vec));
    const p = c.getPoint(t);
    const tg = c.getTangent(t);
    const haut = new THREE.Vector3(0.25, 0.1, 1).addScaledVector(tg, -tg.dot(new THREE.Vector3(0.25, 0.1, 1))).normalize();
    const lat = new THREE.Vector3().crossVectors(tg, haut);
    return p.addScaledVector(haut, 0.016 * Math.cos(l)).addScaledVector(lat, 0.016 * Math.sin(l)).toArray();
  };
  for (const l of [-1, 1]) couture(peau, o, [0.12, 0.3, 0.5, 0.7, 0.92].map((t) => dessus(t, l)), 0.0008, 18, decrire(COUTURE));
  empiecement(peau, o, (u, v) => dessus(0.42 + 0.18 * u, (v - 0.5) * 1.2), 0.0011, 7, 5, decrire(SOMBRE));
  const axe = (t) => vec(DOIGTS[1].a[0]).distanceTo(W);
  console.log(`main : ${peau.t.length} triangles (peau ${nuPeau}), ${peau.s.length} sommets ; métacarpe + carpe ${(axe() * 1e3).toFixed(0)} mm ; phalanges du majeur ${[0, 1, 2].map((k) => (vec(DOIGTS[1].a[k]).distanceTo(vec(DOIGTS[1].a[k + 1])) * 1e3).toFixed(0)).join(" + ")} ; largeur ${((DOIGTS[0].a[0][1] - DOIGTS[3].a[0][1] + 0.0216 * 1.1) * 1e3).toFixed(0)} mm ; pouce ${[[CMC, MCP], [MCP, IP], [IP, BOUT]].map(([p, q]) => (vec(p).distanceTo(vec(q)) * 1e3).toFixed(0)).join(" + ")}`);
  // Contour du poignet, pour que la manchette naisse de la main sans jour :
  // à chaque distance du poignet, le rayon de la peau dans 22 directions.
  const cote = new THREE.Vector3().crossVectors(SORTIE, POUCE_VERS);
  const contours = [-0.006, 0.009].map((k) => ({
    k,
    r: Array.from({ length: SECTEURS }, (_, s) => {
      const g = (s / SECTEURS) * Math.PI * 2;
      const dir = POUCE_VERS.clone().multiplyScalar(Math.cos(g)).addScaledVector(cote, Math.sin(g));
      const p = vec(autour(k, 0));
      let r = 0;
      while (champ(p.x + dir.x * r, p.y + dir.y * r, p.z + dir.z * r) < 0) r += 0.0002;
      return +r.toFixed(4);
    }),
  }));
  console.log("contours du poignet (mm)", contours.map(({ r }) => r.map((v) => (v * 1e3).toFixed(0)).join(" ")));
  return { ...peau.exporter(), contours };
}
