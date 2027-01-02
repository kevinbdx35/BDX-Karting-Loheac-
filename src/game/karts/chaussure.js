// Bottine de karting : semelle fine, avant-pied large, cou-de-pied et tige
// montante serrée par une bride. Un seul maillage, teinté par sommet.
//
// Repère : x du talon vers la pointe, y de la semelle vers le tibia, z vers la
// droite du kart. L'origine est l'appui du talon.

import * as THREE from "three";

// Teintes, multipliées par la couleur du matériau `chaussure`.
const CUIR = [1, 1, 1];
const GOMME = [0.5, 0.5, 0.52];
const CHANT = [3.2, 3.2, 3.3];
const BRIDE = [2.6, 2.7, 2.9];
const LACET = [9, 9, 9.2];
const VIF = [34, 4.2, 0.1]; // orange de la carrosserie

// Lecture lissée d'une table [abscisse, valeur].
const lire = (table) => {
  const c = new THREE.CatmullRomCurve3(table.map(([a, b]) => new THREE.Vector3(a, b, 0)), false, "centripetal").getPoints(160);
  return (x) => {
    const k = c.findIndex((p) => p.x >= x);
    if (k < 0) return c.at(-1).y;
    if (k === 0) return c[0].y;
    return THREE.MathUtils.mapLinear(x, c[k - 1].x, c[k].x, c[k - 1].y, c[k].y);
  };
};
// Selon la hauteur : pointe et arrière du pied.
const pointe = lire([[0, 0.262], [0.012, 0.268], [0.026, 0.266], [0.04, 0.252], [0.052, 0.228], [0.064, 0.192], [0.078, 0.158], [0.094, 0.13], [0.112, 0.114], [0.14, 0.106], [0.172, 0.104]]);
const arriere = lire([[0, 0.006], [0.012, -0.001], [0.03, -0.004], [0.05, -0.002], [0.075, 0.006], [0.1, 0.013], [0.13, 0.013], [0.172, 0.01]]);
// Selon la longueur : demi-largeur, et décalage vers le gros orteil.
const largeur = lire([[-0.01, 0.031], [0.03, 0.034], [0.09, 0.034], [0.13, 0.037], [0.185, 0.048], [0.225, 0.045], [0.27, 0.036]]);
const galbe = lire([[-0.01, 0], [0.11, 0], [0.19, 0.003], [0.27, 0.011]]);

const TOUR = 32;

// `cote` : 1 à droite, -1 à gauche.
export function construireChaussure(cote) {
  const pos = [];
  const teintes = [];
  const idx = [];
  // Point de la peau : hauteur `y`, angle `a` (0 à la pointe), décalé de `d`.
  const point = (y, a, d = 0) => {
    const x0 = arriere(y) - d;
    const x1 = pointe(y) + d;
    const x = (x0 + x1) / 2 + ((x1 - x0) / 2) * Math.cos(a);
    const s = Math.sin(a);
    const z = Math.sign(s) * Math.abs(s) ** 0.72 * (largeur(x) + d);
    return [x, y, z - cote * galbe(x)];
  };
  const bande = (hauteurs, angles, teinte) => {
    const base = pos.length / 3;
    const m = angles.length;
    // `serre` : 0 ramène la rangée sur l'axe du pied, pour fermer le dessous.
    for (const [y, d, serre = 1] of hauteurs) {
      for (const a of angles) {
        const [px, py, pz] = point(y, a, d);
        pos.push(px, py, pz * serre);
        teintes.push(...teinte);
      }
    }
    for (let i = 1; i < hauteurs.length; i++) {
      for (let j = 1; j < m; j++) {
        const c = base + i * m + j;
        idx.push(c - m - 1, c - 1, c - m, c - m, c - 1, c);
      }
    }
  };
  const tour = Array.from({ length: TOUR + 1 }, (_, k) => (k / TOUR) * Math.PI * 2);
  const plage = (a0, a1, n) => Array.from({ length: n + 1 }, (_, k) => a0 + ((a1 - a0) * k) / n);

  // Semelle : dessous, chant, rebord rentré sous le cuir.
  bande([[0, -0.003, 0], [0, -0.003]], tour, GOMME);
  bande([[0, -0.003], [0.0015, 0.0012], [0.004, 0.0018]], tour, GOMME);
  bande([[0.004, 0.0018], [0.009, 0.0022], [0.011, 0.001], [0.011, -0.002]], tour, CHANT);
  // La tige se resserre sous l'ourlet du pantalon : elle suit le pied, le
  // pantalon suit le tibia, et l'une ne doit pas percer l'autre.
  // Dessus : hauteurs resserrées là où le cou-de-pied est presque à plat.
  const ys = [0.01, 0.018, 0.026, 0.033, 0.039, 0.044, 0.049, 0.054, 0.059, 0.065, 0.071, 0.078, 0.086, 0.094, 0.103, 0.113, 0.122];
  bande([...ys.map((y) => [y, 0]), [0.13, -0.004], [0.138, -0.009], [0.144, -0.014]], tour, CUIR);
  // Bride de cheville, renfort du talon, languette des lacets.
  bande([[0.096, 0], [0.0965, 0.0024], [0.1115, 0.0024], [0.112, 0]], tour, BRIDE);
  bande([[0.012, 0.0004], [0.013, 0.002], [0.04, 0.002], [0.056, 0.0018], [0.057, 0]], plage(Math.PI * 0.72, Math.PI * 1.28, 14), BRIDE);
  bande([[0.052, 0], [0.053, 0.0022], [0.066, 0.0024], [0.08, 0.0024], [0.094, 0.0022], [0.095, 0]], plage(-0.5, 0.5, 8), BRIDE);
  for (const y of [0.057, 0.065, 0.075, 0.087]) bande([[y, 0.0024], [y + 0.0004, 0.0042], [y + 0.0026, 0.0042], [y + 0.003, 0.0024]], plage(-0.42, 0.42, 6), LACET);
  // Flamme de couleur sur les deux flancs.
  for (const s of [-1, 1]) {
    const a = s > 0 ? plage(1.05, 1.95, 10) : plage(-1.95, -1.05, 10);
    bande([[0.021, 0.0008], [0.028, 0.0008], [0.035, 0.0008]], a, VIF);
  }

  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(teintes, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
