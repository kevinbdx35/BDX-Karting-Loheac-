// Casque intégral de karting : coque, visière, prises d'air, aileron et joints.
// Forme et décor d'origine, sans marque ni modèle précis.
//
// Repère du kart : x vers l'avant, y vers le haut, z vers la droite. L'origine
// est au milieu du casque.

import * as THREE from "three";
import { nappe } from "./pilote.js";

// Coupes de la coque, de l'ouverture du cou (0) au sommet (1) :
// [v, hauteur, avant, arrière, demi-largeur]. Gabarit estimé d'un casque adulte.
const COUPES = [
  [0, -0.117, 0.092, -0.1, 0.086],
  [0.035, -0.1265, 0.113, -0.111, 0.096],
  [0.08, -0.124, 0.139, -0.12, 0.104],
  [0.15, -0.104, 0.166, -0.13, 0.1115],
  [0.24, -0.074, 0.1765, -0.141, 0.118],
  [0.34, -0.042, 0.173, -0.15, 0.1225],
  [0.45, -0.006, 0.163, -0.1575, 0.1265],
  [0.56, 0.033, 0.1505, -0.161, 0.1265],
  [0.67, 0.071, 0.13, -0.157, 0.1195],
  [0.77, 0.101, 0.104, -0.141, 0.103],
  [0.86, 0.1225, 0.071, -0.112, 0.0775],
  [0.94, 0.1345, 0.031, -0.071, 0.045],
  [1, 0.1375, -0.019, -0.019, 0],
];
const X0 = -0.019; // axe vertical des coupes
const N = COUPES.length;
function couper(v, k) {
  const t = THREE.MathUtils.clamp(v, 0, 1);
  let i = 0;
  while (i < N - 2 && COUPES[i + 1][0] < t) i++;
  const c = (j) => COUPES[THREE.MathUtils.clamp(j, 0, N - 1)];
  const [a, b] = [c(i), c(i + 1)];
  const h = b[0] - a[0];
  const s = (t - a[0]) / h;
  const pente = (j) => (c(j + 1)[k] - c(j - 1)[k]) / (c(j + 1)[0] - c(j - 1)[0]);
  return a[k] * (2 * s ** 3 - 3 * s * s + 1) + pente(i) * h * (s ** 3 - 2 * s * s + s) + b[k] * (3 * s * s - 2 * s ** 3) + pente(i + 1) * h * (s ** 3 - s * s);
}
const { smoothstep, lerp } = THREE.MathUtils;
// Rang de la coupe qui passe à la hauteur `y`.
const rang = (y) => {
  let [a, b] = [0.05, 1];
  for (let i = 0; i < 22; i++) {
    const m = (a + b) / 2;
    if (couper(m, 1) < y) a = m;
    else b = m;
  }
  return a;
};

// Relief moulé : arête qui part de la mentonnière et remonte vers la nuque,
// creux de la joue sous elle, arcade au-dessus de la visière.
function relief(az, y) {
  const b = Math.abs(Math.atan2(Math.sin(az), Math.cos(az)));
  const arete = -0.066 + 0.05 * smoothstep(b, 0.35, 2.6);
  const joue = smoothstep(b, 0.3, 0.9) * (1 - smoothstep(b, 2.3, 3));
  let e = -0.0055 * joue * smoothstep(arete - y, -0.008, 0.016) * (1 - smoothstep(arete - y, 0.022, 0.055));
  const arcade = 0.0755 - 0.014 * smoothstep(b, 0.5, 1.5);
  e += 0.0032 * (1 - smoothstep(b, 1.1, 1.7)) * Math.exp(-(((y - arcade) / 0.008) ** 2));
  return e;
}

// Point de la coque : `az` tourne de l'avant (0) vers la droite, `v` monte du cou
// au sommet, `e` écarte de la surface, en mètres.
function coque(az, v, e, cible) {
  const y = couper(v, 1);
  const ca = Math.cos(az);
  const sa = Math.sin(az);
  const A = Math.max(1e-5, ca >= 0 ? couper(v, 2) - X0 : X0 - couper(v, 3));
  const B = Math.max(1e-5, couper(v, 4));
  const p = 2.2;
  const r = (Math.pow(Math.abs(ca) / A, p) + Math.pow(Math.abs(sa) / B, p)) ** (-1 / p);
  const d = e + relief(az, y) * Math.min(1, r / 0.05);
  // L'écart suit la pente de la coque : vers le haut près du sommet.
  const haut = smoothstep(v, 0.6, 1);
  const bas = 1 - smoothstep(v, 0.03, 0.14);
  const n = Math.hypot(1 - 0.75 * haut, haut, bas * 0.7);
  return cible.set(X0 + ca * (r + (d * (1 - 0.75 * haut)) / n), y + (d * (haut - bas * 0.7)) / n, sa * (r + (d * (1 - 0.75 * haut)) / n));
}

// Pièce rapportée. `trace(a, b)` donne [az, hauteur] pour a et b de -1 à 1 ;
// `e(a, b)` son épaisseur. Le bord plonge dans la coque : tranche nette.
function piece(trace, e, mat, nu, nv, fond = -0.0015) {
  const serrer = (t, n) => {
    const interieur = 1 - 2 / n;
    const m = Math.abs(t);
    return Math.sign(t) * (m <= interieur ? (m / interieur) * 0.988 : 0.988 + ((m - interieur) / (1 - interieur)) * 0.012);
  };
  const point = (bord) => (u, v, c) => {
    const a = serrer(1 - u * 2, nu);
    const b = serrer(v * 2 - 1, nv);
    const [az, y] = trace(a, b);
    return coque(az, rang(y), bord && Math.max(Math.abs(a), Math.abs(b)) > 0.999 ? fond : typeof e === "number" ? e : e(a, b), c);
  };
  const m = nappe(point(true), nu, nv, mat, [1, 1], point(false));
  // Les pièces peintes reprennent le décor de la coque, à leur place.
  if (mat.map) {
    const { uv } = m.geometry.attributes;
    for (let i = 0; i < uv.count; i++) {
      const [az, y] = trace(serrer(1 - uv.getX(i) * 2, nu), serrer(uv.getY(i) * 2 - 1, nv));
      uv.setXY(i, 0.5 + az / (Math.PI * 2), rang(y));
    }
  }
  return m;
}
// Rectangle aux coins arrondis, dans un carré de -1 à 1.
const arrondi = (a, b, coins) => a * (1 - coins * Math.abs(b) ** 5);

// Ouverture de la visière : hauteurs du bas et du haut selon l'angle.
const BAS = (az) => -0.021 + 0.022 * smoothstep(Math.abs(az), 0.35, 1.5);
const HAUT = (az) => 0.0655 - 0.017 * smoothstep(Math.abs(az), 0.45, 1.5);
const AZ = 1.44;
const visiere = (marge, coins) => (a, b) => {
  const az = arrondi(a, b, coins) * (AZ + marge / 0.13);
  return [az, lerp(BAS(az) - marge, HAUT(az) + marge, (b + 1) / 2)];
};

export function construireCasque(M) {
  const g = new THREE.Group();
  const TAU = Math.PI * 2;
  // Le décor (voir textureCasque) se déplie autour du casque, avant au milieu.
  g.add(nappe((u, v, c) => coque(Math.PI - u * TAU, v, 0, c), 112, 72, M.casquePeint));

  // Joint de l'ouverture, écran fumé, bandeau pare-soleil.
  g.add(piece(visiere(0.0055, 0.05), 0.0022, M.plastique, 64, 14));
  g.add(piece(visiere(0, 0.06), 0.0062, M.visiere, 64, 18, 0.001));
  g.add(piece((a, b) => {
    const az = arrondi(a, b, 0.03) * 1.22;
    return [az, HAUT(az) - 0.0095 + 0.0078 * b];
  }, 0.0069, M.plastique, 48, 4, 0.005));
  for (const cote of [-1, 1]) {
    // Platine de pivot, sa vis, et plot de film jetable.
    const disque = (az0, y0, r, e, mat, n = 24) => piece((a, b) => {
      // Carré projeté sur un disque.
      const k = Math.max(Math.abs(a), Math.abs(b)) / (Math.hypot(a, b) || 1);
      return [az0 + (a * k * r) / 0.125, y0 + b * k * r];
    }, e, mat, n, n);
    g.add(disque(cote * 1.5, 0.0235, 0.0215, 0.0092, M.plastique));
    g.add(disque(cote * 1.5, 0.0235, 0.0095, 0.0112, M.acier, 14));
    g.add(disque(cote * 1.06, 0.031, 0.0042, 0.0092, M.plastique, 10));
    // Prise d'air du front : capot qui se soulève vers l'avant, bouche sombre.
    const prise = (a, b) => [cote * 0.47 + 0.2 * arrondi(a, b, 0.14) * (1 - 0.25 * b), 0.0945 + 0.0145 * b];
    g.add(piece(prise, (a, b) => 0.0018 + 0.0082 * (1 - smoothstep(b, -0.9, 0.9)) * (1 - 0.35 * a * a), M.casquePeint, 20, 12));
    g.add(piece((a, b) => [cote * 0.47 + 0.17 * a, 0.0792 + 0.0032 * b], 0.0052, M.plastique, 14, 4));
    // Évents de joue, en biais, et sortie d'air de la nuque.
    for (const k of [0, 1, 2]) g.add(piece((a, b) => [cote * (0.62 + k * 0.1 + 0.032 * b) + 0.018 * a, -0.0795 + 0.011 * b + k * 0.003], (a) => 0.0035 - 0.0029 * a * cote, M.plastique, 6, 8));
    g.add(piece((a, b) => [Math.PI + cote * 0.42 + 0.17 * arrondi(a, b, 0.25), -0.055 + 0.0075 * b + 0.005 * a * cote], 0.0016, M.plastique, 14, 6));
  }
  // Prise d'air du menton : cadre en bourrelet, fond en retrait, trois nervures.
  const menton = (l, h) => (a, b) => [l * arrondi(a, b, 0.2), -0.0655 + h * b + 0.004 * a * a];
  g.add(piece(menton(0.38, 0.018), (a, b) => 0.001 + 0.0052 * smoothstep(Math.max(Math.abs(a) ** 3, Math.abs(b)), 0.55, 0.8), M.casquePeint, 32, 16));
  g.add(piece(menton(0.335, 0.0115), 0.0032, M.plastique, 22, 8, 0.0005));
  for (const k of [-0.155, 0, 0.155]) g.add(piece((a, b) => [k + 0.009 * a, -0.0655 + 0.0102 * b], 0.0062, M.botte, 4, 6));
  // Languette pour soulever l'écran.
  g.add(piece((a, b) => [0.62 + 0.07 * arrondi(a, b, 0.2), BAS(0.62) + 0.0035 + 0.0035 * b], (a, b) => 0.008 + 0.005 * (1 - b) * 0.5, M.plastique, 10, 6));

  // Aileron arrière : il quitte la coque et finit par une arête franche.
  g.add(piece((a, b) => {
    const k = 1 - 0.3 * a * a;
    return [Math.PI + 0.98 * a, 0.079 - 0.02 * a * a + 0.026 * b * k];
  }, (a, b) => 0.001 + 0.021 * smoothstep(-b, -1, 0.72) * (1 - Math.abs(a) ** 3.5), M.casquePeint, 40, 18));
  // Mousse de nuque et jonc de caoutchouc au bord de la coque.
  const jonc = (v0, r, retrait, mat, n) => nappe((u, w, c) => {
    const az = -u * TAU;
    const t = -w * TAU;
    coque(az, v0, 0, c);
    const k = Math.hypot(c.x - X0, c.z);
    const f = (k - retrait + r * Math.cos(t)) / k;
    return c.set(X0 + (c.x - X0) * f, c.y + r * Math.sin(t), c.z * f);
  }, 72, n, mat);
  g.add(jonc(0.03, 0.0042, 0.0005, M.plastique, 10));
  g.add(jonc(0.005, 0.017, 0.017, M.botte, 14));
  return g;
}
