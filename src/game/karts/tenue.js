// Combinaison du pilote, vue comme un patron de couture : cinq pièces posées à
// plat (tronc, manches, jambes), sur lesquelles sont dessinés plis, coutures,
// empiècements et renforts. Le modeleur (tools/pilote-corps.mjs) lit les mêmes
// plis pour creuser la forme ; le jeu en tire la teinte et le relief fin.
//
// Coordonnées d'une pièce : angle en degrés autour du membre et longueur en
// mètres le long de son axe.
//   tronc   0 devant, 90 côté droit ; longueur depuis la hanche vers le col
//   bras    0 dessus et dehors, 90 pointe du coude, -90 saignée
//   jambe   0 dessus (rotule), 90 dehors, 180 dessous
// À plat : u = angle × rayon local, v = longueur, en mètres. Les deux côtés
// n'ont pas les mêmes plis : un vêtement porté n'est jamais symétrique.

import * as THREE from "three";
import { hasard } from "../render/textures.js";

// Rayon moyen selon la longueur, place dans la planche (centre, demi-largeur).
export const PIECES = {
  tronc: { debut: -0.2, fin: 0.68, rayon: [[-0.2, 0.15], [-0.05, 0.16], [0.17, 0.154], [0.36, 0.17], [0.44, 0.158], [0.51, 0.105], [0.57, 0.073], [0.68, 0.072]] },
  bras: { debut: -0.1, fin: 0.6, rayon: [[-0.1, 0.064], [0.06, 0.066], [0.2, 0.058], [0.31, 0.053], [0.38, 0.053], [0.53, 0.039], [0.6, 0.036]] },
  jambe: { debut: -0.16, fin: 0.84, rayon: [[-0.16, 0.1], [0.05, 0.098], [0.25, 0.087], [0.4, 0.069], [0.5, 0.066], [0.6, 0.063], [0.75, 0.053], [0.84, 0.052]] },
};
const COLONNES = [["tronc", 0, 0.56], ["bras", 1, 0.222], ["bras", -1, 0.222], ["jambe", 1, 0.328], ["jambe", -1, 0.328]];
export const LARGEUR = COLONNES.reduce((s, c) => s + c[2] * 2, 0);
export const HAUTEUR = 1;
let bord = 0;
export const PLACES = COLONNES.map(([piece, cote, demi]) => {
  const place = { piece, cote, demi, centre: bord + demi };
  bord += demi * 2;
  return place;
});

export function rayon(piece, l) {
  const t = PIECES[piece].rayon;
  if (l <= t[0][0]) return t[0][1];
  for (let i = 1; i < t.length; i++) {
    if (l < t[i][0]) return t[i - 1][1] + ((t[i][1] - t[i - 1][1]) * (l - t[i - 1][0])) / (t[i][0] - t[i - 1][0]);
  }
  return t[t.length - 1][1];
}
export const aPlat = (piece, angle, l) => [((angle * Math.PI) / 180) * rayon(piece, l), l - PIECES[piece].debut];

// --- Plis. Chaque pli : { pts à plat, a : hauteur, w : demi-largeur, forme :
// part qui déforme le corps (le reste n'est que relief fin) }.
const RND = { 0: hasard(41), 1: hasard(1207), "-1": hasard(3391) };
function lister() {
  const plis = { "tronc/0": [], "bras/1": [], "bras/-1": [], "jambe/1": [], "jambe/-1": [] };
  // Trace un pli de (a0, l0) à (a1, l1), bombé de `b` mètres, un peu dévié.
  const pli = (piece, cote, a0, l0, a1, l1, b, a, w, forme = 1) => {
    const r = RND[cote];
    const j = (v) => (r() - 0.5) * 2 * v;
    const [p, q] = [aPlat(piece, a0 + j(5), l0 + j(0.005)), aPlat(piece, a1 + j(7), l1 + j(0.007))];
    const [dx, dy] = [q[0] - p[0], q[1] - p[1]];
    const n = Math.hypot(dx, dy);
    const f = b + j(0.25) * Math.abs(b) + j(0.0035);
    const s = 0.5 + j(0.16); // le ventre du pli n'est jamais au milieu
    const c = [p[0] + dx * s - (dy / n) * f * 2, p[1] + dy * s + (dx / n) * f * 2];
    const pts = Array.from({ length: 8 }, (_, k) => {
      const t = k / 7;
      return [0, 1].map((i) => p[i] * (1 - t) ** 2 + 2 * c[i] * t * (1 - t) + q[i] * t * t);
    });
    plis[`${piece}/${cote}`].push({ pts, n, a: a * (piece === "bras" ? 1.85 : 1.65) * (1 + j(0.3)), w: w * (1 + j(0.22)), forme, biais: j(0.5), plein: 0.42 + j(0.2) });
  };
  for (const c of [1, -1]) {
    const r = RND[c];
    // Saignée du coude : la toile s'écrase en éventail. Le pli du milieu est le
    // plus profond ; les autres s'ouvrent vers la pointe du coude.
    for (const [d, a, e] of [[-0.052, 2.8, -34], [-0.027, 4, -18], [-0.002, 4.6, 2], [0.024, 4, 20], [0.05, 2.8, 30]]) {
      pli("bras", c, -95, 0.308 + d * 0.5, -14 + r() * 26, 0.308 + d + e * 0.0009, d * 0.14, a * 1e-3, 0.0105, 0.6);
      pli("bras", c, -92, 0.308 + d * 0.5, -158 - r() * 26, 0.308 + d * 1.25 - 0.004, d * 0.12, a * 0.95e-3, 0.0105, 0.6);
    }
    // Coude : toile tendue sur la pointe.
    pli("bras", c, 64, 0.285, 30, 0.215, 0.006, 1.6e-3, 0.008);
    pli("bras", c, 118, 0.33, 150, 0.262, -0.005, 1.7e-3, 0.008);
    pli("bras", c, 60, 0.335, 8, 0.39, 0.006, 1.7e-3, 0.008);
    // Haut du bras : traction de l'aisselle vers le dehors du coude.
    pli("bras", c, -150, 0.075, -18, 0.185, 0.012, 3.2e-3, 0.012);
    pli("bras", c, -128, 0.115, 6, 0.235, 0.01, 2.8e-3, 0.0105);
    pli("bras", c, 168, 0.1, 62, 0.2, -0.01, 2.6e-3, 0.011);
    pli("bras", c, 40, 0.1, 104, 0.19, 0.01, 2.6e-3, 0.0105);
    pli("bras", c, -36, 0.15, 30, 0.262, 0.01, 2.4e-3, 0.0095);
    pli("bras", c, -70, 0.052, 10, 0.1, 0.008, 1.7e-3, 0.01);
    pli("bras", c, -60, 0.2, -118, 0.245, 0.006, 2.4e-3, 0.0085);
    // Avant-bras : vrille lâche, puis manche tassée au-dessus du gant.
    pli("bras", c, -112, 0.37, 26, 0.43, 0.014, 3.3e-3, 0.0105);
    pli("bras", c, -40, 0.395, 84, 0.475, 0.011, 2.8e-3, 0.009);
    pli("bras", c, 120, 0.385, -158, 0.45, 0.01, 2.6e-3, 0.0095);
    pli("bras", c, -72, 0.425, -2, 0.47, -0.005, 1.8e-3, 0.007);
    for (const [a0, a1, l, a] of [[-70, 40, 0.482, 3.4], [58, 165, 0.49, 3], [-165, -62, 0.496, 3.2], [-30, 62, 0.507, 2.9], [150, 262, 0.476, 2.6], [70, 150, 0.512, 2.4]]) pli("bras", c, a0, l, a1, l + (r() - 0.35) * 0.018, (r() - 0.5) * 0.014, a * 1e-3, 0.0072);

    // Aine : plis tirés du creux intérieur vers le dehors de la hanche.
    for (const [l0, l1, a, a1] of [[0.045, -0.035, 5, 52], [0.062, 0.016, 6, 66], [0.083, 0.07, 5, 48], [0.112, 0.128, 3.8, 34]]) pli("jambe", c, -78, l0, a1, l1, 0.011, a * 1e-3, 0.0115);
    pli("jambe", c, 62, 0.03, 128, 0.085, 0.01, 3.4e-3, 0.012);
    // Cuisse : tissu tendu dans la longueur, tiré vers le genou.
    pli("jambe", c, -42, 0.15, 14, 0.3, 0.014, 2.3e-3, 0.0125);
    pli("jambe", c, 36, 0.13, 66, 0.285, -0.013, 2.6e-3, 0.0125);
    pli("jambe", c, -96, 0.14, -62, 0.265, -0.01, 2.6e-3, 0.012);
    pli("jambe", c, 92, 0.19, 124, 0.32, 0.01, 2.8e-3, 0.012);
    // Devant du genou : deux croissants au-dessus de la rotule, un dessous.
    pli("jambe", c, -62, 0.345, 54, 0.338, -0.016, 2.5e-3, 0.0085);
    pli("jambe", c, -30, 0.318, 64, 0.322, -0.012, 1.9e-3, 0.008);
    pli("jambe", c, -52, 0.502, 48, 0.512, 0.015, 2.6e-3, 0.009);
    // Arrière du genou : la toile s'écrase et les plis remontent sur les flancs.
    for (const [d, a] of [[-0.05, 3.6], [-0.022, 5.6], [0.004, 6.6], [0.03, 5.4], [0.058, 3.8]]) {
      pli("jambe", c, 176, 0.432 + d * 0.6, 72 + r() * 18, 0.432 + d * 1.5, d * 0.14, a * 1e-3, 0.0105);
      pli("jambe", c, -176, 0.432 + d * 0.6, -74 - r() * 18, 0.432 + d * 1.5, -d * 0.14, a * 0.9e-3, 0.0105);
    }
    // Tibia : chute lâche, puis toile tassée sur la bottine.
    pli("jambe", c, -76, 0.545, 22, 0.63, 0.016, 3.2e-3, 0.0115);
    pli("jambe", c, 96, 0.535, 18, 0.655, -0.015, 3.4e-3, 0.0115);
    pli("jambe", c, 168, 0.57, 88, 0.685, -0.012, 3.2e-3, 0.011);
    pli("jambe", c, -150, 0.58, -70, 0.68, 0.012, 3e-3, 0.011);
    for (const [a0, a1, l, a] of [[-78, 34, 0.702, 4.2], [30, 150, 0.716, 4.4], [-176, -72, 0.72, 4], [-30, 74, 0.742, 4.6], [96, 210, 0.752, 4], [-130, -28, 0.762, 4.2], [10, 104, 0.776, 3.6]]) pli("jambe", c, a0, l, a1, l + (r() - 0.5) * 0.026, (r() - 0.5) * 0.022, a * 1e-3, 0.0095);

    // Poitrine : plis tirés de l'aisselle, vers le sternum et vers le flanc.
    pli("tronc", 0, c * 66, 0.415, c * 17, 0.392, c * 0.008, 3.4e-3, 0.0105);
    pli("tronc", 0, c * 70, 0.385, c * 24, 0.335, c * 0.01, 3.8e-3, 0.011);
    pli("tronc", 0, c * 76, 0.36, c * 38, 0.285, c * 0.01, 3.4e-3, 0.011);
    pli("tronc", 0, c * 86, 0.34, c * 66, 0.235, c * 0.008, 3e-3, 0.0105);
    pli("tronc", 0, c * 60, 0.442, c * 30, 0.452, -c * 0.005, 2e-3, 0.0095);
    // Flanc : compression du côté assis.
    pli("tronc", 0, c * 112, 0.235, c * 58, 0.212, c * 0.008, 3.4e-3, 0.01);
    pli("tronc", 0, c * 120, 0.185, c * 64, 0.172, c * 0.007, 3e-3, 0.0095);
    pli("tronc", 0, c * 106, 0.32, c * 74, 0.285, c * 0.007, 2.4e-3, 0.009);
    // Haut du dos, tendu par les bras ; omoplates.
    pli("tronc", 0, c * 122, 0.43, c * 158, 0.4, c * 0.008, 2.6e-3, 0.0115);
    // Toile tendue d'une épaule à l'autre, sous l'empiècement : longs plis bas.
    pli("tronc", 0, c * 112, 0.492, c * 170, 0.474, c * 0.005, 3.4e-3, 0.011);
    pli("tronc", 0, c * 116, 0.47, c * 164, 0.447, c * 0.007, 3.6e-3, 0.0115);
    pli("tronc", 0, c * 108, 0.522, c * 146, 0.535, -c * 0.004, 2.2e-3, 0.0095);
    pli("tronc", 0, c * 118, 0.395, c * 150, 0.34, c * 0.01, 2.8e-3, 0.0115);
    pli("tronc", 0, c * 128, 0.462, c * 166, 0.452, -c * 0.006, 1.8e-3, 0.01);
  }
  // Ventre : la toile se tasse au-dessus de la ceinture ; aucun pli ne traverse
  // tout le corps, et la fermeture les interrompt.
  for (const [a0, l0, a1, l1, b, a] of [[-52, 0.166, -4, 0.174, 0.006, 4.2], [14, 0.172, 62, 0.163, 0.006, 4.4], [-16, 0.198, 48, 0.19, -0.009, 4.8], [-62, 0.196, -22, 0.208, -0.006, 3.6], [-46, 0.232, 8, 0.224, -0.008, 3.6], [22, 0.222, 60, 0.236, 0.006, 3.2], [4, 0.256, 44, 0.264, -0.007, 2.6], [-40, 0.276, -8, 0.262, -0.006, 2.4]]) pli("tronc", 0, a0, l0, a1, l1, b, a * 1e-3, 0.011);
  // Bas-ventre : croissants entre les cuisses.
  for (const [a0, l0, a1, l1, b, a] of [[-30, 0.062, -4, 0.03, 0.006, 3], [28, 0.056, 6, 0.018, -0.006, 3.2], [-34, 0.088, 24, 0.08, 0.008, 2.8]]) pli("tronc", 0, a0, l0, a1, l1, b, a * 1e-3, 0.0105);
  return plis;
}
export const PLIS = lister();

// Profils tabulés une fois : ils servent des millions de fois au lancement.
const tabuler = (f, max, n) => {
  const t = Float32Array.from({ length: n + 2 }, (_, k) => f((k / n) * max));
  const e = n / max;
  return (x) => { const q = x * e; const i = q | 0; return t[i] + (t[i + 1] - t[i]) * (q - i); };
};
const LOIN = 4.2;
// Travers d'un pli, de -LOIN à LOIN : crête nette d'un côté, creux de l'autre.
const TRAVERS = tabuler((q) => {
  const x = q - LOIN;
  const raide = x > 0 ? 1.25 : 0.85;
  return Math.exp(-((x * raide) ** 2)) - 0.42 * Math.exp(-(((x - 1.55) / 0.95) ** 2)) - 0.16 * Math.exp(-(((x + 1.9) / 1.2) ** 2));
}, LOIN * 2, 2048);
const EFFILE = tabuler((e) => Math.pow(Math.sin((e * Math.PI) / 2), 1.3), 1, 512);
// Travers d'une couture, selon la distance au fil : sillon pincé, toiles bombées.
const PIQURE = 0.0068;
const SILLON = tabuler((e) => -0.0011 * Math.exp(-((e / 0.0011) ** 2)) + 0.0006 * Math.exp(-(((e - 0.0026) / 0.0016) ** 2)), PIQURE, 256);

// Hauteur d'un pli à plat au point (u, v) ; `large` : demi-largeur minimale.
function preparerPli(p) {
  const fin = p.pts.length - 1;
  const [[ax, ay], [bx, by]] = [p.pts[0], p.pts[fin]];
  const n = Math.hypot(bx - ax, by - ay) || 1e-6;
  p.nx = -(by - ay) / n;
  p.ny = (bx - ax) / n;
  p.n0 = ax * p.nx + ay * p.ny;
  p.loin = Math.max(...p.pts.map(([x, y]) => Math.abs(x * p.nx + y * p.ny - p.n0)));
  // Segments : départ, direction, inverse du carré de la longueur.
  p.seg = new Float64Array(fin * 5);
  for (let k = 0; k < fin; k++) {
    const [dx, dy] = [p.pts[k + 1][0] - p.pts[k][0], p.pts[k + 1][1] - p.pts[k][1]];
    p.seg.set([p.pts[k][0], p.pts[k][1], dx, dy, 1 / (dx * dx + dy * dy || 1e-12)], k * 5);
  }
}
function hauteurPli(p, u, v, large = 0) {
  if (p.seg === undefined) preparerPli(p);
  const w = p.w > large ? p.w : large;
  // Trop loin de la corde du pli : rien à calculer.
  if (Math.abs(u * p.nx + v * p.ny - p.n0) > p.loin + LOIN * w) return 0;
  const g = p.seg;
  let meilleur = Infinity;
  let cote = 0;
  let t = 0;
  for (let k = 0; k < g.length; k += 5) {
    const x = u - g[k];
    const y = v - g[k + 1];
    const bx = g[k + 2];
    const by = g[k + 3];
    let f = (x * bx + y * by) * g[k + 4];
    f = f < 0 ? 0 : f > 1 ? 1 : f;
    const dx = x - bx * f;
    const dy = y - by * f;
    const d = dx * dx + dy * dy;
    if (d < meilleur) { meilleur = d; cote = bx * dy - by * dx; t = k / 5 + f; }
  }
  if (meilleur >= LOIN * LOIN * w * w) return 0;
  const d = (cote < 0 ? -1 : 1) * Math.sqrt(meilleur) / w;
  // Effilé aux deux bouts, plein d'un côté.
  t = (t * 5) / g.length;
  const e = t < p.plein ? t / p.plein : (1 - t) / (1 - p.plein);
  return p.a * EFFILE(Math.min(1, e)) * TRAVERS((p.biais < 0 ? -d : d) + LOIN);
}
// Relief des grands plis, pour le modeleur : adouci à la finesse du maillage.
// `finesse` : demi-largeur du plus petit pli que le maillage sait porter.
export function creuser(piece, cote, u, v, finesse = 0.0125) {
  let h = 0;
  const tour = piece === "tronc" ? 0 : Math.PI * 2 * rayon(piece, v + PIECES[piece].debut);
  for (const p of PLIS[`${piece}/${cote}`]) {
    if (!p.forme) continue;
    p.boite ??= [0, 1].flatMap((i) => [Math.min(...p.pts.map((q) => q[i])) - 0.05, Math.max(...p.pts.map((q) => q[i])) + 0.05]);
    for (const d of tour ? [-tour, 0, tour] : [0]) {
      const x = u + d;
      if (x < p.boite[0] || x > p.boite[1] || v < p.boite[2] || v > p.boite[3]) continue;
      h += p.forme * hauteurPli(p, x, v, finesse);
    }
  }
  // Là où plusieurs plis se rejoignent, la toile se tasse : rien ne s'empile.
  return 0.0065 * Math.tanh(h / 0.0065);
}

// --- Patron : empiècements, renforts et coutures, communs aux deux côtés.
const TOILE = "#323d49";
const SOMBRE = "#202832";
const VIF = "#ce5206";
const FIL = "#8a949c";
const marche = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

// Zones en relief : bords [angle, longueur] de chaque coin, rang par rang, et
// relief intérieur h(x, y) en mètres, x et y de 0 à 1.
const gaufre = (rangs, h) => (x, y) => h * (0.35 + 0.65 * Math.pow(Math.abs(Math.sin(y * rangs * Math.PI)), 0.55)) * marche(0, 0.05, x) * marche(0, 0.05, 1 - x);
const cotes = (rangs, h) => (x, y) => h * (0.5 - 0.5 * Math.cos(y * rangs * Math.PI * 2));
const ZONES = [
  // [pièce, angle bas, longueur bas, angle haut, longueur haut, teinte, relief]
  { piece: "jambe", a: [-50, 50], l: [0.366, 0.492], teinte: SOMBRE, rond: 0.022, relief: gaufre(6, 0.0022) },
  { piece: "bras", a: [52, 128], l: [0.262, 0.362], teinte: SOMBRE, rond: 0.018, relief: gaufre(5, 0.0018) },
  // Soufflets d'aisance : maille côtelée derrière l'épaule et au bas du dos.
  { piece: "bras", a: [34, 176], l: [0.012, 0.064], teinte: SOMBRE, rond: 0.008, relief: cotes(8, 0.0017) },
  { piece: "tronc", a: [136, 224], l: [0.165, 0.24], teinte: SOMBRE, rond: 0.008, relief: cotes(11, 0.0017) },
  // Flancs de couleur, du bassin à l'aisselle.
  { piece: "tronc", a: [72, 104], a1: [84, 112], l: [0.156, 0.335], teinte: VIF, rond: 0.012, relief: () => 0.0005 },
  { piece: "tronc", a: [-104, -72], a1: [-112, -84], l: [0.156, 0.335], teinte: VIF, rond: 0.012, relief: () => 0.0005 },
  // Passepoil de manche et de jambe.
  { piece: "bras", a: [-7, 7], l: [0.066, 0.5], teinte: VIF, rond: 0.003, relief: () => 0.0005 },
  { piece: "jambe", a: [86, 96], l: [0.02, 0.8], teinte: VIF, rond: 0.003, relief: () => 0.0005 },
];
// Bandes qui font tout le tour : ceinture, col, ourlets.
const TOURS = [
  { piece: "tronc", l: [0.112, 0.149], teinte: SOMBRE, e: 0.002 },
  { piece: "tronc", l: [0.584, 0.68], teinte: SOMBRE, e: 0.0022 },
  { piece: "jambe", l: [0.806, 0.84], teinte: SOMBRE, e: 0.0012 },
];
// Coutures : lignes brisées [angle, longueur], arrondies au dessin. Celles qui
// réunissent deux pièces (emmanchure, hanche) viennent du modeleur.
const COUTURES = [
  ["bras", [[176, -0.04], [172, 0.2], [176, 0.31], [172, 0.42], [176, 0.56]]],
  ["bras", [[-20, -0.06], [-30, 0.2], [-26, 0.33], [-24, 0.5]]],
  ["jambe", [[-120, -0.02], [-112, 0.2], [-100, 0.43], [-108, 0.62], [-104, 0.8]]],
  ["jambe", [[-50, 0.366], [-78, 0.35], [-104, 0.345]]],
  ["jambe", [[50, 0.366], [72, 0.35], [86, 0.345]]],
  ["jambe", [[-50, 0.492], [-76, 0.508], [-103, 0.512]]],
  ["jambe", [[50, 0.492], [70, 0.508], [86, 0.512]]],
  ["tronc", [[11, 0.405], [30, 0.398], [52, 0.386], [70, 0.372]]], // empiècement de poitrine
  ["tronc", [[-11, 0.405], [-30, 0.398], [-52, 0.386], [-70, 0.372]]],
  ["tronc", [[104, 0.49], [120, 0.509], [130, 0.518], [140, 0.524], [150, 0.524], [160, 0.522], [170, 0.52], [180, 0.519]]], // empiècement du dos
  ["tronc", [[-104, 0.49], [-120, 0.509], [-130, 0.518], [-140, 0.524], [-150, 0.524], [-160, 0.522], [-170, 0.52], [-180, 0.519]]],
  ["tronc", [[34, 0.11], [38, 0.06], [54, 0.0]]],
  ["tronc", [[-34, 0.11], [-38, 0.06], [-54, 0.0]]],
];

// Sergé : trame d'un centimètre, répétée sur toute la toile.
export function trameToile() {
  const N = 64;
  const n = new Uint8Array(N * N * 4);
  for (let j = 0; j < N; j++) {
    for (let i = 0; i < N; i++) {
      // Fils en biais, ronds, croisés par une chaîne plus discrète.
      const a = ((i + j) / N) * Math.PI * 2 * 8;
      const b = ((i - j) / N) * Math.PI * 2 * 4;
      const d = Math.cos(a) * 0.5;
      const e = Math.cos(b) * 0.22;
      const [x, y] = [d + e, d - e];
      const l = 127.5 / Math.sqrt(x * x + y * y + 1);
      n.set([x * l + 127.5, y * l + 127.5, l + 127.5, 255], (j * N + i) * 4);
    }
  }
  const t = new THREE.DataTexture(n, N, N);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}

// Usure : toile un peu passée là où elle frotte. [pièce, angle, longueur,
// demi-largeur, demi-longueur, force].
const USURE = [
  ["jambe", 0, 0.43, 0.05, 0.062, 0.29], ["jambe", -62, 0.4, 0.035, 0.07, 0.14],
  ["bras", 92, 0.315, 0.042, 0.05, 0.25], ["bras", 70, 0.42, 0.03, 0.06, 0.13],
  ["jambe", 176, 0.14, 0.11, 0.13, 0.17], ["tronc", 150, 0.03, 0.09, 0.09, 0.17], ["tronc", -150, 0.03, 0.09, 0.09, 0.17],
  ["tronc", 122, 0.42, 0.05, 0.05, 0.13], ["tronc", -122, 0.42, 0.05, 0.05, 0.13],
  // Omoplates contre le dossier, avant-bras et cuisses frottés en montant dans le kart.
  ["tronc", 146, 0.47, 0.06, 0.04, 0.1], ["tronc", -146, 0.47, 0.06, 0.04, 0.1],
  ["bras", 20, 0.44, 0.022, 0.07, 0.14], ["bras", 120, 0.24, 0.03, 0.05, 0.12], ["jambe", 40, 0.24, 0.04, 0.09, 0.13], ["jambe", -20, 0.62, 0.03, 0.08, 0.13],
];

// Planche complète : { teinte, relief } ; `allege` : trois fois moins fine, sans
// les menues froissures. `assemblages` : lignes [pièce, [u, v, ...]] où deux
// pièces sont cousues, en dixièmes de millimètre.
export function planche(allege = false, assemblages = []) {
  const L = allege ? 1024 : 3072;
  const px = L / LARGEUR; // points par mètre
  const FIN = allege ? 2 : 4;
  const H = Math.round(HAUTEUR * px);
  const h = new Float32Array(L * H);
  const c = document.createElement("canvas");
  c.width = L;
  c.height = H;
  const g = c.getContext("2d");
  const rnd = hasard(977);
  g.fillStyle = TOILE;
  g.fillRect(0, 0, L, H);
  const X = (place, u) => (place.centre + u) * px;

  // Les plis sont doux : ils sont calculés sur une grille plus lâche,
  // puis lissés (voir plus bas). Coutures et reliefs nets vont droit dans `h`.
  const M = Math.ceil(L / FIN) + 3;
  const souple = new Float32Array(M * (Math.ceil(H / FIN) + 3));
  const draper = (place, u0, u1, v0, v1, f) => {
    const i0 = Math.max(0, Math.floor(X(place, Math.max(u0, -place.demi)) / FIN));
    const i1 = Math.min(M - 1, Math.ceil(X(place, Math.min(u1, place.demi)) / FIN));
    const j1 = Math.min(souple.length / M - 1, Math.ceil((v1 * px) / FIN));
    for (let j = Math.max(0, Math.floor((v0 * px) / FIN)); j <= j1; j++) for (let i = i0; i <= i1; i++) souple[j * M + i] += f((i * FIN) / px - place.centre, (j * FIN) / px);
  };
  // Ajoute f(u, v) au relief, dans un rectangle à plat de la pièce `place`.
  const graver = (place, u0, u1, v0, v1, f) => {
    const gauche = Math.ceil((place.centre - place.demi) * px);
    const droite = Math.floor((place.centre + place.demi) * px) - 1;
    const i0 = Math.max(gauche, Math.floor(X(place, u0)));
    const i1 = Math.min(droite, Math.ceil(X(place, u1)));
    const j0 = Math.max(0, Math.floor(v0 * px));
    const j1 = Math.min(H - 1, Math.ceil(v1 * px));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) h[j * L + i] += f((i + 0.5) / px - place.centre, (j + 0.5) / px);
  };
  // Une marque qui déborde d'un côté de la pièce reprend de l'autre.
  const tours = (place, v) => (place.piece === "tronc" ? [0] : [0, 1, -1]).map((k) => k * Math.PI * 2 * rayon(place.piece, v + PIECES[place.piece].debut));
  const dans = (place, dessin) => {
    g.save();
    g.beginPath();
    g.rect((place.centre - place.demi) * px, 0, place.demi * 2 * px, H);
    g.clip();
    dessin();
    g.restore();
  };
  const ligne = (place, pts, d, decale = 0) => {
    g.beginPath();
    pts.forEach(([u, v], k) => {
      const [p, q] = [pts[Math.max(0, k - 1)], pts[Math.min(pts.length - 1, k + 1)]];
      const n = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
      const x = X(place, u + d - ((q[1] - p[1]) / n) * decale);
      const y = H - (v + ((q[0] - p[0]) / n) * decale) * px;
      if (k) g.lineTo(x, y); else g.moveTo(x, y);
    });
  };
  // Couture : sillon pincé entre deux toiles, et surpiqûre de chaque côté.
  const coudre = (place, pts, simple = false) => {
    for (const d of tours(place, pts[0][1])) {
      const us = pts.map((p) => p[0] + d);
      if (Math.max(...us) < -place.demi || Math.min(...us) > place.demi) continue;
      for (let k = 0; k < pts.length - 1; k++) {
        const [ax, ay] = [pts[k][0] + d, pts[k][1]];
        const [bx, by] = [pts[k + 1][0] - pts[k][0], pts[k + 1][1] - ay];
        const n2 = bx * bx + by * by || 1e-9;
        const n1 = Math.sqrt(n2);
        // Rang par rang, seulement les points du ruban : entre les deux bouts du
        // segment, et à moins de PIQURE du fil.
        const borne = (q) => Math.min(droite, Math.max(gauche, q));
        const [gauche, droite] = [Math.ceil((place.centre - place.demi) * px), Math.floor((place.centre + place.demi) * px) - 1];
        const j1 = Math.min(H - 1, Math.ceil((Math.max(ay, ay + by) + PIQURE) * px));
        for (let j = Math.max(0, Math.floor((Math.min(ay, ay + by) - PIQURE) * px)); j <= j1; j++) {
          const v = (j + 0.5) / px - ay;
          let [x0, x1] = [Math.min(0, bx) - PIQURE, Math.max(0, bx) + PIQURE];
          if (Math.abs(bx) > 1e-9) { const [p, q] = [(-v * by) / bx, (n2 - v * by) / bx]; x0 = Math.max(x0, Math.min(p, q)); x1 = Math.min(x1, Math.max(p, q)); }
          if (Math.abs(by) > 1e-9) { const [p, q] = [(v * bx - PIQURE * n1) / by, (v * bx + PIQURE * n1) / by]; x0 = Math.max(x0, Math.min(p, q)); x1 = Math.min(x1, Math.max(p, q)); }
          if (x0 > x1) continue;
          const i1 = borne(Math.ceil(X(place, ax + x1)));
          for (let i = borne(Math.floor(X(place, ax + x0))); i <= i1; i++) {
            const x = (i + 0.5) / px - place.centre - ax;
            const t = x * bx + v * by;
            if (t < 0 || t >= n2) continue;
            const e = Math.abs(x * by - v * bx) / n1;
            if (e < PIQURE) h[j * L + i] += SILLON(e);
          }
        }
      }
      dans(place, () => {
        g.lineJoin = "round";
        g.strokeStyle = "rgba(8,11,15,0.6)";
        g.lineWidth = 0.0018 * px;
        ligne(place, pts, d);
        g.stroke();
        g.strokeStyle = FIL;
        g.globalAlpha = 0.5;
        g.lineWidth = Math.max(0.8, 0.0009 * px);
        g.setLineDash([0.0036 * px, 0.0017 * px]);
        for (const e of simple ? [-0.0034] : [-0.0034, 0.0034]) {
          ligne(place, pts, d, e);
          g.stroke();
        }
        g.setLineDash([]);
        g.globalAlpha = 1;
      });
    }
  };
  const lisser = (piece, pts) => new THREE.CatmullRomCurve3(pts.map(([a, l]) => new THREE.Vector3(a, l * 1000, 0))).getPoints(pts.length * 9).map((p) => aPlat(piece, p.x, p.y / 1000));

  for (const place of PLACES) {
    const { piece, cote } = place;
    const debut = PIECES[piece].debut;
    for (const z of ZONES.filter((q) => q.piece === piece)) {
      const [l0, l1] = z.l;
      // Bords de la zone à la hauteur y (0 à 1), coins arrondis.
      const bords = (y) => {
        const l = l0 + (l1 - l0) * y;
        const fin = Math.min(y, 1 - y) * (l1 - l0);
        const rentre = fin < z.rond ? z.rond - Math.sqrt(Math.max(0, z.rond ** 2 - (z.rond - fin) ** 2)) : 0;
        const [a0, a1] = [0, 1].map((k) => z.a[k] + ((z.a1 ?? z.a)[k] - z.a[k]) * y);
        return [aPlat(piece, a0, l)[0] + rentre, aPlat(piece, a1, l)[0] - rentre, l - debut];
      };
      const contour = [];
      const N = 40;
      // Serré près des bouts, pour que les coins soient ronds.
      const ys = Array.from({ length: N + 1 }, (_, k) => 0.5 - 0.5 * Math.cos((k / N) * Math.PI));
      for (const y of ys) { const b = bords(y); contour.push([b[1], b[2]]); }
      for (const y of [...ys].reverse()) { const b = bords(y); contour.push([b[0], b[2]]); }
      contour.push(contour[0]);
      const v0 = l0 - debut;
      const v1 = l1 - debut;
      for (const d of tours(place, v0)) {
        const us = contour.map((p) => p[0] + d);
        const [u0, u1] = [Math.min(...us), Math.max(...us)];
        if (u1 < -place.demi || u0 > place.demi) continue;
        dans(place, () => {
          ligne(place, contour, d);
          g.fillStyle = z.teinte;
          g.fill();
        });
        let rang = -1;
        let [a, b] = [0, 0];
        graver(place, u0, u1, v0, v1, (u, v) => {
          const y = (v - v0) / (v1 - v0);
          if (y <= 0 || y >= 1) return 0;
          if (v !== rang) { rang = v; [a, b] = bords(y); }
          const m = Math.min(u - d - a, b - u + d, (v - v0), (v1 - v));
          return m <= 0 ? 0 : z.relief((u - d - a) / (b - a), y) * marche(0, 0.004, m);
        });
        // Rayures sombres entre les bourrelets : la poussière s'y loge.
      }
      coudre(place, contour, true);
    }
    for (const t of TOURS.filter((q) => q.piece === piece)) {
      const [v0, v1] = t.l.map((l) => l - debut);
      dans(place, () => {
        g.fillStyle = t.teinte;
        g.fillRect(X(place, -place.demi), H - v1 * px, place.demi * 2 * px, (v1 - v0) * px);
      });
      graver(place, -place.demi, place.demi, v0, v1, (u, v) => t.e * marche(0, 0.0025, v - v0) * marche(0, 0.0025, v1 - v));
      for (const l of [t.l[0] + 0.004, t.l[1] - 0.004]) coudre(place, [[-place.demi, l - debut], [0, l - debut], [place.demi, l - debut]], true);
    }
    for (const [p, pts] of COUTURES) if (p === piece) coudre(place, lisser(piece, pts));
    // Le tronc porte les deux côtés : ses lignes y sont en miroir.
    const jointes = assemblages.filter(([p]) => p === piece).flatMap(([, t]) => (cote ? [1] : [1, -1]).map((s) => Array.from({ length: t.length / 2 }, (_, k) => [t[k * 2] * 1e-4 * s, t[k * 2 + 1] * 1e-4])));
    for (const pts of jointes) coudre(place, pts);
    if (piece === "tronc") fermeture(place);
    for (const pli of PLIS[`${piece}/${cote}`]) {
      const m = pli.w * 3.6;
      const [us, vs] = [0, 1].map((i) => pli.pts.map((q) => q[i]));
      for (const d of tours(place, pli.pts[4][1])) {
        // Le corps porte déjà la forme du pli : la planche ajoute son arête.
        draper(place, Math.min(...us) + d - m, Math.max(...us) + d + m, Math.min(...vs) - m, Math.max(...vs) + m, (u, v) => (pli.forme < 1 ? 0.8 : 0.55) * hauteurPli(pli, u - d, v));
      }
    }
    // Petites froissures sans direction, et toile un peu passée par endroits.
    const aire = place.demi * 2 * (PIECES[piece].fin - debut);
    for (let k = 0; k < (allege ? 0 : aire * 170); k++) {
      const [u, v, a] = [(rnd() * 2 - 1) * place.demi, rnd() * (PIECES[piece].fin - debut), rnd() * Math.PI];
      const long = 0.008 + rnd() * 0.022;
      const pts = [-1, 0, 1].map((t) => [u + Math.cos(a) * long * t, v + Math.sin(a) * long * t + (1 - t * t) * 0.006 * (rnd() - 0.5)]);
      const pli = { pts, a: (0.25 + rnd() * 0.5) * 1e-3, w: 0.0048 + rnd() * 0.005, biais: rnd() - 0.5, plein: 0.5 };
      draper(place, u - long - 0.015, u + long + 0.015, v - long - 0.015, v + long + 0.015, (x, y) => hauteurPli(pli, x, y));
    }
    // Aucun pli ne passe d'une pièce à l'autre : il meurt sur la couture.
    for (const pts of jointes) for (const d of tours(place, pts[0][1])) for (let k = 1; k < pts.length; k++) {
      const [[ax, ay], [bx, by]] = [pts[k - 1], pts[k]];
      const [cx, cy] = [((ax + bx) / 2 + d + place.centre) * px / FIN, ((ay + by) / 2) * px / FIN];
      const r = (0.011 * px) / FIN;
      if (cx < (place.centre - place.demi) * px / FIN || cx > (place.centre + place.demi) * px / FIN) continue;
      for (let j = Math.max(0, Math.ceil(cy - r)); j <= Math.min(souple.length / M - 1, cy + r); j++) for (let i = Math.max(0, Math.ceil(cx - r)); i <= Math.min(M - 1, cx + r); i++) souple[j * M + i] *= marche(0.15, 1, Math.hypot(i - cx, j - cy) / r);
    }
    dans(place, () => {
      for (const [p, a, l, du, dv, force] of USURE) {
        if (p !== piece) continue;
        for (const d of tours(place, l - debut)) {
          const [x, y] = [X(place, aPlat(piece, a, l)[0] + d), H - (l - debut) * px];
          const r = du * px;
          const v = g.createRadialGradient(0, 0, 0, 0, 0, r);
          v.addColorStop(0, `rgba(168,172,172,${force})`);
          v.addColorStop(0.5, `rgba(168,172,172,${force * 0.55})`);
          v.addColorStop(1, "rgba(168,172,172,0)");
          g.save();
          g.translate(x, y);
          g.scale(1, dv / du);
          g.fillStyle = v;
          g.fillRect(-r, -r, r * 2, r * 2);
          g.restore();
        }
      }
      for (let k = 0; k < aire * 120; k++) {
        const [x, y, r] = [X(place, (rnd() * 2 - 1) * place.demi), rnd() * H, (0.02 + rnd() * 0.06) * px];
        const d = g.createRadialGradient(x, y, 0, x, y, r);
        const t = rnd() < 0.6 ? "150,160,168" : "10,13,17";
        d.addColorStop(0, `rgba(${t},${0.02 + rnd() * 0.035})`);
        d.addColorStop(1, `rgba(${t},0)`);
        g.fillStyle = d;
        g.fillRect(x - r, y - r, r * 2, r * 2);
      }
    });
  }

  // Fermeture sous patte, tirette au col, boucle de ceinture, poches de col.
  function fermeture(place) {
    const debut = PIECES.tronc.debut;
    const [v0, v1] = [-0.05 - debut, 0.64 - debut];
    const [g0, d0] = [-0.015, 0.019];
    dans(place, () => {
      g.fillStyle = "#262f39";
      g.fillRect(X(place, g0), H - (0.588 - debut) * px, (d0 - g0) * px, (0.588 - 0.149) * px);
    });
    // Patte rabattue : bord libre franc à droite, cousu à gauche.
    graver(place, g0 - 0.002, d0 + 0.004, v0, v1, (u) => 0.0021 * marche(g0 - 0.001, g0 + 0.002, u) * (1 - marche(d0, d0 + 0.0016, u)) - 0.0008 * Math.exp(-(((u - d0 - 0.002) / 0.0012) ** 2)));
    coudre(place, [[g0 + 0.003, 0.149 - debut], [g0 + 0.003, 0.35 - debut], [g0 + 0.003, 0.588 - debut]], true);
    coudre(place, [[d0 - 0.004, 0.149 - debut], [d0 - 0.004, 0.35 - debut], [d0 - 0.004, 0.588 - debut]], true);
    dans(place, () => {
      const rect = (u0, l0, u1, l1, teinte) => {
        g.fillStyle = teinte;
        g.beginPath();
        g.roundRect(X(place, u0), H - (l1 - debut) * px, (u1 - u0) * px, (l1 - l0) * px, 0.002 * px);
        g.fill();
      };
      rect(0.0195, 0.565, 0.0245, 0.5835, "#a9afb4"); // tirette
      rect(-0.03, 0.594, 0.032, 0.62, "#2b333c"); // patte du col
      rect(-0.036, 0.1145, 0.022, 0.1465, "#2b333c"); // patte de ceinture
      rect(0.022, 0.116, 0.026, 0.145, VIF);
    });
    const plaque = (u0, l0, u1, l1, e) => graver(place, u0, u1, l0 - debut, l1 - debut, (u, v) => e * marche(0, 0.0018, Math.min(u - u0, u1 - u, v - l0 + debut, l1 - debut - v)));
    plaque(0.0195, 0.565, 0.0245, 0.5835, 0.0016);
    plaque(-0.03, 0.594, 0.032, 0.62, 0.0015);
    plaque(-0.036, 0.1145, 0.026, 0.1465, 0.0018);
  }

  // Plis remis à la finesse de la planche, sans facettes (spline cubique).
  {
    const poids = Array.from({ length: FIN }, (_, k) => {
      const t = k / FIN;
      return [(1 - t) ** 3 / 6, (3 * t ** 3 - 6 * t * t + 4) / 6, (-3 * t ** 3 + 3 * t * t + 3 * t + 1) / 6, t ** 3 / 6];
    });
    const plat = Float64Array.from(poids.flat());
    const ligne4 = new Float32Array(M);
    const haut = souple.length / M;
    for (let j = 0; j < H; j++) {
      const q = Math.floor(j / FIN);
      const [a, b, c2, d] = poids[j % FIN];
      const [r0, r1, r2, r3] = [q - 1, q, q + 1, q + 2].map((v) => Math.min(haut - 1, Math.max(0, v)) * M);
      for (let i = 0; i < M; i++) ligne4[i] = a * souple[r0 + i] + b * souple[r1 + i] + c2 * souple[r2 + i] + d * souple[r3 + i];
      for (let o = 0, i = j * L; o < L / FIN; o++) {
        const p0 = ligne4[o > 0 ? o - 1 : 0];
        const p1 = ligne4[o];
        const p2 = ligne4[o + 1];
        const p3 = ligne4[o + 2];
        if (p0 === 0 && p1 === 0 && p2 === 0 && p3 === 0) { i += FIN; continue; }
        for (let k = 0; k < FIN * 4; k += 4, i++) h[i] += plat[k] * p0 + plat[k + 1] * p1 + plat[k + 2] * p2 + plat[k + 3] * p3;
      }
    }
  }
  const n = new Uint8Array(L * H * 4);
  const n32 = new Uint32Array(n.buffer).fill(0x80ff7f7f); // toile plate ; un point par entier, rouge en premier
  const k = px / 2;
  for (let j = 0; j < H; j++) {
    const ici = j * L;
    const bas = j ? -L : 0;
    const haut = j < H - 1 ? L : 0;
    let ga = h[ici];
    let h0 = ga;
    for (let q = ici, fin = ici + L; q < fin; q++) {
      const dr = q + 1 < fin ? h[q + 1] : h0;
      const dx = (ga - dr) * k;
      const dy = (h[q + bas] - h[q + haut]) * k;
      ga = h0;
      const hq = h0;
      h0 = dr;
      if (dx === 0 && dy === 0 && hq === 0) continue;
      const l = 127.5 / Math.sqrt(dx * dx + dy * dy + 1);
      const c3 = (128 + hq * 24000) | 0; // creux et crêtes
      n32[q] = ((c3 < 0 ? 0 : c3 > 255 ? 255 : c3) << 24) | ((l + 127.5) << 16) | ((dy * l + 127.5) << 8) | (dx * l + 127.5);
    }
  }
  const teinte = new THREE.CanvasTexture(c);
  teinte.colorSpace = THREE.SRGBColorSpace;
  const relief = new THREE.DataTexture(n, L, H);
  relief.magFilter = THREE.LinearFilter;
  relief.minFilter = THREE.LinearMipmapLinearFilter;
  relief.generateMipmaps = true;
  relief.needsUpdate = true;
  for (const t of [teinte, relief]) t.anisotropy = allege ? 2 : 8;
  return { teinte, relief };
}
