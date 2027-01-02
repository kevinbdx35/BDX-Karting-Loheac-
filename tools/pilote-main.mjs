// Main gantée, refermée sur la jante du volant, et sa manchette : une seule
// peau, des doigts à l'ouverture sur la manche.
//
// Repère de la main droite : x vers l'extérieur du volant, y vers le haut dans
// le plan du volant, z vers le pilote ; la jante passe à l'origine.
//
// Prise d'un vrai volant à 9 h 15 : la jante traverse la paume en biais, les
// doigts s'enroulent en légère hélice, et le métacarpe descend vers
// l'avant-bras au lieu de partir droit vers le pilote.

import * as THREE from "three";
import { Peau, couture, empiecement, fondre, os, outils, union } from "./modelage.mjs";
import { POIGNET, VERS_COUDE } from "./pilote-pose.mjs";

const RJ = 0.15;
const courbe = (y) => Math.sqrt(RJ * RJ - y * y) - RJ;
const rad = (a) => (a * Math.PI) / 180;
const sur = (angle, d, y) => [Math.cos(rad(angle)) * d + courbe(y), y, -Math.sin(rad(angle)) * d];
const vec = (a) => new THREE.Vector3(...a);

// Direction de la main vers l'avant-bras, côté du pouce.
// La paume tourne de 24° autour de la jante : le poignet sort vers l'extérieur,
// dans le prolongement d'un avant-bras dont le coude est écarté.
const tourne = (v, a) => v.applyAxisAngle(new THREE.Vector3(0, 1, 0), rad(a));
export const SORTIE = tourne(new THREE.Vector3(0, -0.77, 0.638).normalize(), 24);
export const POUCE_VERS = tourne(new THREE.Vector3(0, 0.638, 0.77).normalize(), 24);
const W = vec(POIGNET);
const autour = (k, l, x = 0) => W.clone().addScaledVector(SORTIE, k).addScaledVector(POUCE_VERS, l).add(new THREE.Vector3(x, 0, 0)).toArray();

// Doigts : base [x, y, z], rayon, angles des articulations autour de la jante,
// montée en hélice. Longueurs de phalanges d'un adulte, gant compris.
const DOIGTS = [
  { base: [0.0465, 0.036, 0.0255], r: 0.0114, angles: [27, 84, 152], monte: [0.007, 0.011, 0.011], bout: 0.6, pli: 0.93 },
  { base: [0.0485, 0.0118, 0.021], r: 0.012, angles: [36, 92, 145], monte: [0.0085, 0.0135, 0.0145] },
  { base: [0.0475, -0.0122, 0.0155], r: 0.0116, angles: [42, 96, 147], monte: [0.0085, 0.0135, 0.0145] },
  { base: [0.044, -0.0345, 0.0085], r: 0.0102, angles: [46, 97, 141], monte: [0.007, 0.011, 0.012] },
].map(({ base: b0, r, angles: a0, monte, bout = 0.9, pli = 1.02 }) => {
  // La tête des métacarpiens suit la paume à moitié, les doigts s'enroulent plus.
  const base = tourne(vec(b0), 14).toArray();
  const angles = a0.map((v, k) => v + [8, 7, 3][k]);
  const a = [
    [base[0] + courbe(base[1]), base[1], base[2]],
    sur(angles[0], 0.0235 + r, base[1] + monte[0]),
    sur(angles[1], 0.0222 + r, base[1] + monte[1]),
    sur(angles[2], 0.0215 + r * bout, base[1] + monte[2]), // la pulpe de l'index appuie plus
  ];
  return { r, a, pli };
});
// Tête du métacarpien du majeur : avec le poignet, elle donne l'axe de la paume.
export const PAUME = DOIGTS[1].a[0];
const mi = (p, q, t) => p.map((x, k) => x + (q[k] - x) * t);
const doigt = ({ r, a, pli }) => union([
  // Phalanges un peu creusées au milieu, articulations plus larges.
  ...[0, 1, 2].flatMap((k) => {
    const [r0, r1] = [[1.12, pli], [pli, 0.96], [0.96, 0.86]][k];
    const m = mi(a[k], a[k + 1], 0.5);
    return [os(a[k], m, r * r0, r * ((r0 + r1) / 2) * 0.985), os(m, a[k + 1], r * ((r0 + r1) / 2) * 0.985, r * r1)];
  }),
], 0.003);
const DOIGT = DOIGTS.map(doigt);
const RACINES = union([0, 1, 2].map((i) => os(DOIGTS[i].a[0], DOIGTS[i + 1].a[0], 0.012, 0.012)), 0.002);

const METACARPES = union(DOIGTS.map(({ a, r }, i) => os(a[0], autour(-0.012, 0.0125 - i * 0.0085, 0.001), r * 1.12, 0.0135)), 0.012);
// Têtes des métacarpiens : les bosses du poing.
const JOINTURES = union(DOIGTS.map(({ a, r }, i) => os([a[0][0] + (i ? 0.0028 : 0.001), a[0][1], a[0][2] + 0.001], [a[0][0] + 0.002, a[0][1] - 0.003, a[0][2] + 0.008], r * (i ? 1.03 : 0.94), r * 0.85)), 0.004);
const POIGNET_V = union([os(autour(-0.02, 0.0115), autour(0.006, 0.0115), 0.0178, 0.0172), os(autour(-0.02, -0.0115), autour(0.006, -0.0115), 0.0178, 0.0172)], 0.01);
// Éminences de la paume : côté petit doigt, puis côté pouce.
const TALON = os(tourne(vec([0.033, -0.04, 0.0265]), 20).toArray(), autour(-0.012, -0.015, -0.004), 0.0158, 0.0165);
const CMC = autour(-0.018, 0.021, -0.011);
const MCP = [0.0235, -0.0005, 0.0485];
// Le pouce monte d'abord le long de la jante, puis sa dernière phalange plie
// franchement par-dessus : sa pulpe appuie côté intérieur, face aux doigts.
const IP = sur(-86, 0.0346, 0.0365);
const BOUT = sur(-143, 0.0315, 0.0428);
const THENAR = union([os(CMC, mi(CMC, MCP, 0.55), 0.0178, 0.0186), os(mi(CMC, MCP, 0.55), MCP, 0.0186, 0.0142), os([0.046, -0.012, 0.035], MCP, 0.0125, 0.0125)], 0.012);
const POUCE = union([
  os(MCP, mi(MCP, IP, 0.5), 0.0138, 0.0118),
  os(mi(MCP, IP, 0.5), IP, 0.0118, 0.0127),
  os(IP, mi(IP, BOUT, 0.55), 0.0125, 0.0127),
  os(mi(IP, BOUT, 0.55), BOUT, 0.0127, 0.0102),
], 0.004);

// Manchette : elle quitte la main dans son axe, rejoint celui de l'avant-bras
// (volant droit) et s'évase sur la manche.
const LONGUEUR = 0.08;
const COTE = new THREE.Vector3().crossVectors(SORTIE, POUCE_VERS);
const axeManchette = new THREE.CatmullRomCurve3([-0.02, 0, 0.022, 0.045, 0.07, LONGUEUR + 0.02].map((k) => {
  const t = THREE.MathUtils.smoothstep(k, -0.02, 0.05);
  return W.clone().addScaledVector(SORTIE, k * (1 - t)).addScaledVector(VERS_COUDE, k * t);
}));
const pas = Array.from({ length: 85 }, (_, i) => {
  const k = -0.02 + ((LONGUEUR + 0.04) * i) / 84;
  const t = i / 84;
  const p = axeManchette.getPointAt(t);
  const tg = axeManchette.getTangentAt(t);
  const w = POUCE_VERS.clone().addScaledVector(tg, -POUCE_VERS.dot(tg)).normalize();
  return { k, p, tg, w, e: new THREE.Vector3().crossVectors(tg, w) };
});
// Coordonnées dans la manchette : distance au poignet, largeur, épaisseur.
const r1 = new THREE.Vector3();
function situer(x, y, z) {
  let m = pas[0];
  let d = Infinity;
  for (const q of pas) {
    const e = (x - q.p.x) ** 2 + (y - q.p.y) ** 2 + (z - q.p.z) ** 2;
    if (e < d) { d = e; m = q; }
  }
  r1.set(x - m.p.x, y - m.p.y, z - m.p.z);
  return [m.k + r1.dot(m.tg), r1.dot(m.w), r1.dot(m.e)];
}
// [distance au poignet, demi-largeur, demi-épaisseur]
const GALBE = [[-0.02, 0.027, 0.018], [-0.004, 0.0292, 0.0198], [0.012, 0.0305, 0.0222], [0.024, 0.0328, 0.0268], [0.038, 0.0385, 0.036], [0.053, 0.0422, 0.041], [0.068, 0.0445, 0.0436], [0.11, 0.047, 0.0465]];
const galbe = (k, c) => {
  let i = 1;
  while (i < GALBE.length - 1 && k > GALBE[i][0]) i++;
  const [a, b] = [GALBE[i - 1], GALBE[i]];
  const t = THREE.MathUtils.smoothstep(k, a[0], b[0]);
  return a[c] + (b[c] - a[c]) * t;
};
function manchette(x, y, z) {
  const [k, l, h] = situer(x, y, z);
  const [a, b] = [galbe(k, 1), galbe(k, 2)];
  const n = Math.hypot(l / a, h / b);
  // Cuir tassé au pli du poignet, soufflets irréguliers plus haut.
  const g = Math.atan2(h, l);
  const fronce = 0.0011 * Math.exp(-(((k - 0.032) / 0.007) ** 2)) * Math.sin(g * 9 + 1.3 * Math.sin(g * 2 + 0.6));
  const vague = 0.0012 * THREE.MathUtils.smoothstep(k, 0.036, 0.047) * (1 - THREE.MathUtils.smoothstep(k, 0.06, 0.07)) * Math.sin(((k + 0.004 * Math.sin(g * 2 + 1)) / 0.0165) * Math.PI * 2 + 0.8 * Math.sin(g * 3)) * (0.5 + 0.5 * Math.sin(g + 2.2));
  const corps = (n - 1) * Math.min(a, b) * 0.96 - fronce - vague;
  const bouts = Math.max(k - LONGUEUR - 0.012, -0.022 - k); // coupé plus bas, au maillage
  return Math.max(corps, bouts);
}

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
    s += 0.0005 * Math.exp(-((t / 0.0045) ** 2)) * (1 - THREE.MathUtils.smoothstep(l, r * 1.5, r * 2.2));
  }
  return s;
}

function champ(x, y, z) {
  let d = fondre(METACARPES(x, y, z), TALON(x, y, z), 0.013);
  d = fondre(d, JOINTURES(x, y, z), 0.006);
  d = fondre(d, POIGNET_V(x, y, z), 0.016);
  d = fondre(d, manchette(x, y, z), 0.008);
  d = fondre(d, THENAR(x, y, z), 0.014);
  d = fondre(d, POUCE(x, y, z), 0.006);
  let f = 1;
  // Entre deux doigts, le cuir se rejoint à la racine et se sépare au-delà.
  const racine = 0.0028 + 0.006 * (1 - THREE.MathUtils.smoothstep(RACINES(x, y, z), 0.002, 0.014));
  for (const g of DOIGT) f = fondre(f, g(x, y, z), racine);
  d = fondre(d, f, 0.0065) + plis(x, y, z);
  // Le cuir s'arrondit contre la platine. Les bords de la main laissent un peu de jeu à la
  // jante, pour rouler autour d'elle sans y entrer.
  return -fondre(fondre(-d, platine(x, y, z) - 0.0003, 0.004), jante(x, y, z) - 0.0003 - 0.7 * y * y, 0.0015);
}

export const TEINTES = { CLAIR: 0, SOMBRE: 1, COUTURE: 2, VIF: 3 };
export function modelerMain(maille = 0.0053) {
  const o = outils(champ);
  const peau = new Peau();
  const obstacle = (x, y, z) => Math.min(champ(x, y, z), jante(x, y, z));
  const OMBRE = { portee: 0.018, force: 0.85, obstacle };
  const decrire = (teinte) => (p, n) => ({ teinte, ombre: Math.max(0.35, o.ombrage(p, n, OMBRE)), u: p.y / 0.05, v: p.z / 0.05 });
  const { sommets, triangles } = o.mailler({ min: [-0.052, -0.225, -0.052], max: [0.17, 0.08, 0.17], pas: maille });
  const nor = sommets.map((p) => o.normale(p, new THREE.Vector3(), 0.002)); // lue à l'échelle des facettes
  // Ombre propre, étalée de proche en proche : douce entre les doigts, jamais en
  // taches d'un sommet à l'autre.
  let omb = sommets.map((p, i) => Math.max(0.35, o.ombrage(p, nor[i], OMBRE)));
  const voisins = sommets.map(() => new Set());
  for (const [a, b, c] of triangles) { voisins[a].add(b).add(c); voisins[b].add(a).add(c); voisins[c].add(a).add(b); }
  // Normales étalées aussi : au fond du creux entre deux doigts, elles se contredisent.
  for (let t = 0; t < 3; t++) { const avant = nor.map((n) => n.clone()); nor.forEach((n, i) => { for (const j of voisins[i]) n.addScaledVector(avant[j], 0.8 / voisins[i].size); if (voisins[i].size) n.normalize(); }); }
  for (let t = 0; t < 7; t++) omb = omb.map((v, i) => { let m = 0; for (const j of voisins[i]) m += omb[j]; return voisins[i].size ? v * 0.45 + (0.55 * m) / voisins[i].size : v; });
  // Au-delà, la manchette est ouverte : son bord est construit à part.
  const auBout = sommets.map((p) => situer(p.x, p.y, p.z)[0] > LONGUEUR - 0.0035);
  const vus = new Map();
  const ab = new THREE.Vector3();
  const ac = new THREE.Vector3();
  for (const t of triangles) {
    // Écrasé contre la jante : inutile.
    if (t.every((i) => jante(...sommets[i].toArray()) < 0.0011)) continue;
    if (t.some((i) => auBout[i])) continue;
    ab.subVectors(sommets[t[1]], sommets[t[0]]);
    ac.subVectors(sommets[t[2]], sommets[t[0]]);
    const m = ab.cross(ac).toArray().map(Math.abs);
    const axe = m.indexOf(Math.max(...m));
    peau.triangle(...t.map((i) => {
      const cle = i * 3 + axe;
      if (!vus.has(cle)) {
        const q = sommets[i].toArray();
        vus.set(cle, peau.sommet({ p: sommets[i], n: nor[i], teinte: TEINTES.CLAIR, ombre: omb[i], u: q[(axe + 1) % 3] / 0.05, v: q[(axe + 2) % 3] / 0.05 }));
      }
      return vus.get(cle);
    }));
  }
  const nuPeau = peau.t.length;

  // Coutures et pièces rapportées se posent sur les facettes elles-mêmes, pas
  // sur la forme exacte : rien ne flotte ni ne se décolle en silhouette.
  const facettes = peau.t.map((t) => { const f = new THREE.Triangle(...t.map((i) => peau.s[i].p)); return { f, m: f.getMidpoint(new THREE.Vector3()) }; });
  const q1 = new THREE.Vector3();
  const pose = {
    ...o,
    plaquer(p, e = 0, tours = 6) {
      o.plaquer(p, 0, tours);
      let d = Infinity;
      const proche = p.clone();
      for (const { f, m } of facettes) {
        if (m.distanceToSquared(p) > 1e-4) continue;
        f.closestPointToPoint(p, q1);
        const l = q1.distanceToSquared(p);
        if (l < d) { d = l; proche.copy(q1); }
      }
      return p.copy(proche).addScaledVector(o.normale(p), e);
    },
  };

  // Dos de la main : point entre la ligne des jointures (v = 0) et le poignet.
  const bases = new THREE.CatmullRomCurve3(DOIGTS.map(({ a }) => vec(a[0])));
  const dos = (u, v) => {
    const k = bases.getPoint(Math.min(1, Math.max(0, u)));
    const w = vec(autour(-0.008, 0.016 - 0.032 * u));
    return k.lerp(w, v).add(new THREE.Vector3(0.03, 0, 0)).toArray();
  };
  const { SOMBRE, COUTURE, VIF } = TEINTES;
  // Un carré aux coins ronds : aucune pièce du gant n'a d'angle vif.
  const arrondir = (u, v) => {
    const [x, y] = [u * 2 - 1, v * 2 - 1];
    return [0.5 + 0.5 * x * Math.sqrt(1 - 0.36 * y * y), 0.5 + 0.5 * y * Math.sqrt(1 - 0.36 * x * x)];
  };
  // Dos de la main : trois baguettes piquées, comme les autres coutures.
  for (const u of [0.24, 0.5, 0.76]) couture(peau, pose, [0.16, 0.28, 0.4, 0.52, 0.64].map((v) => dos(u + (0.5 - u) * v * 0.45, v)), 0.0007, 20, decrire(COUTURE));
  for (const { a, r } of DOIGTS) {
    const ligne = new THREE.CatmullRomCurve3(a.map(vec));
    const loin = (t, biais) => {
      const p = ligne.getPoint(t);
      const c = courbe(p.y);
      const l = Math.hypot(p.x - c, p.z);
      return [p.x + ((p.x - c) / l) * r * 1.4, p.y + biais, p.z + (p.z / l) * r * 1.4];
    };
    for (const cote of [-1, 1]) couture(peau, pose, [0.12, 0.3, 0.5, 0.7, 0.9].map((t) => loin(t, cote * r * 0.78)), 0.0006, 20, decrire(COUTURE));
  }
  // Pouce : deux coutures, rien de rapporté.
  const dessus = (t, l) => {
    const c = new THREE.CatmullRomCurve3([CMC, MCP, IP, BOUT].map(vec));
    const p = c.getPoint(t);
    const tg = c.getTangent(t);
    const haut = new THREE.Vector3(0.25, 0.1, 1).addScaledVector(tg, -tg.dot(new THREE.Vector3(0.25, 0.1, 1))).normalize();
    const lat = new THREE.Vector3().crossVectors(tg, haut);
    return p.addScaledVector(haut, 0.016 * Math.cos(l)).addScaledVector(lat, 0.016 * Math.sin(l)).toArray();
  };
  for (const l of [-1, 1]) couture(peau, pose, [0.12, 0.3, 0.5, 0.7, 0.92].map((t) => dessus(t, l)), 0.0006, 24, decrire(COUTURE));
  // Manchette : bande de serrage, patte, bord vif, couture du dessus.
  const sur2 = (g, k) => {
    const i = THREE.MathUtils.clamp(((k + 0.02) / (LONGUEUR + 0.04)) * 84, 0, 83.999);
    const [q, f] = [pas[Math.floor(i)], i % 1];
    const s = pas[Math.floor(i) + 1];
    return q.p.clone().lerp(s.p, f).addScaledVector(q.w, Math.cos(g) * galbe(k, 1)).addScaledVector(q.e, Math.sin(g) * galbe(k, 2)).toArray();
  };
  const TOUR = Math.PI * 2;
  empiecement(peau, pose, (u, v) => sur2(1.1 + u * TOUR * 1.09, 0.009 + 0.019 * v), 0.0012, 40, 4, decrire(SOMBRE));
  empiecement(peau, pose, (u, v) => { const [a, b] = arrondir(u, v); return sur2(-2.5 + 1.5 * a, 0.0105 + 0.016 * b); }, 0.0026, 14, 6, decrire(SOMBRE));
  // Languette : petit rectangle net, à plat sur la patte.
  empiecement(peau, pose, (u, v) => { const [a, b] = arrondir(u, v); return sur2(-1.66 + 0.16 * a, 0.0128 + 0.0114 * b); }, 0.0033, 5, 5, decrire(VIF), 0.0022);
  // Bord de la manchette : biais vif, lèvre arrondie, puis doublure dans l'ombre.
  // [distance, rayon ajouté, normale (rayon, axe), teinte, ombre]
  const L = LONGUEUR;
  const anneaux = [
    [L - 0.0128, -0.0006, 0.9, -0.4, VIF, 0.9], [L - 0.0118, 0.0013, 1, 0, VIF, 1], [L - 0.0012, 0.0013, 0.95, 0.3, VIF, 1], [L + 0.0002, 0, 0.5, 0.87, VIF, 1], [L, -0.0026, -0.3, 0.95, VIF, 0.85],
    [L, -0.0026, -0.3, 0.95, SOMBRE, 0.8], [L - 0.004, -0.0036, -1, 0.2, SOMBRE, 0.5], [L - 0.022, -0.006, -1, 0, SOMBRE, 0.3],
  ];
  const NB = 56;
  const rangs = anneaux.map(([k, dr, nr, na, teinte, ombre]) => Array.from({ length: NB + 1 }, (_, i) => {
    const g = (i / NB) * TOUR;
    const p = vec(sur2(g, k));
    const axe = vec(sur2(g, k)).sub(vec(sur2(g, k - 0.002))).normalize();
    const n = o.normale(vec(sur2(g, L - 0.006)), new THREE.Vector3()).clone();
    n.addScaledVector(axe, -n.dot(axe)).normalize();
    p.addScaledVector(n, dr);
    return peau.sommet({ p, n: n.clone().multiplyScalar(nr).addScaledVector(axe, na).normalize(), teinte, ombre, u: (g * 0.045) / 0.05, v: k / 0.05 });
  }));
  for (let j = 0; j < anneaux.length - 1; j++) {
    if (j === 4) continue; // même anneau, autre teinte
    for (let i = 0; i < NB; i++) {
      const [a, b, c, d] = [rangs[j][i], rangs[j][i + 1], rangs[j + 1][i + 1], rangs[j + 1][i]];
      const [pa, pb, pd] = [a, b, d].map((q) => peau.s[q].p);
      const direct = pb.clone().sub(pa).cross(pd.clone().sub(pa)).dot(peau.s[a].n.clone().add(peau.s[d].n)) > 0;
      if (direct) { peau.triangle(a, b, c); peau.triangle(a, c, d); } else { peau.triangle(a, c, b); peau.triangle(a, d, c); }
    }
  }
  couture(peau, pose, Array.from({ length: 25 }, (_, k) => sur2((k / 24) * TOUR, LONGUEUR - 0.0165)), 0.0007, 60, decrire(COUTURE));
  const axe = (t) => vec(DOIGTS[1].a[0]).distanceTo(W);
  console.log(`main : ${peau.t.length} triangles (peau ${nuPeau}), ${peau.s.length} sommets ; métacarpe + carpe ${(axe() * 1e3).toFixed(0)} mm ; phalanges du majeur ${[0, 1, 2].map((k) => (vec(DOIGTS[1].a[k]).distanceTo(vec(DOIGTS[1].a[k + 1])) * 1e3).toFixed(0)).join(" + ")} ; largeur ${((DOIGTS[0].a[0][1] - DOIGTS[3].a[0][1] + 0.0216 * 1.1) * 1e3).toFixed(0)} mm ; pouce ${[[CMC, MCP], [MCP, IP], [IP, BOUT]].map(([p, q]) => (vec(p).distanceTo(vec(q)) * 1e3).toFixed(0)).join(" + ")}`);
  // Poids : main, puis pli du poignet, puis avant-bras.
  for (const s of peau.s) {
    const [k] = situer(s.p.x, s.p.y, s.p.z);
    const hors = s.p.clone().sub(W).dot(SORTIE);
    const t = THREE.MathUtils.smoothstep(Math.min(k, hors + 0.012), -0.02, 0.03);
    s.poids = [t < 0.5 ? t * 2 : 2 - t * 2, t < 0.5 ? 0 : t * 2 - 1];
  }
  return peau.exporter();
}
