// Pilote vu de l'extérieur : casque intégral et haut du corps, construits par
// le code. Décor d'origine, sans marque. Rien de tout cela n'est dessiné en vue
// cockpit.
//
// Repère du kart : x vers l'avant, y vers le haut, z vers la droite.

import * as THREE from "three";

const doux = (a, b, v) => THREE.MathUtils.smoothstep(v, Math.min(a, b), Math.max(a, b)) * (a < b ? 1 : -1) + (a < b ? 0 : 1);

// Maillage d'une surface paramétrée `point(u, v, cible)`, u et v de 0 à 1. Les
// normales viennent de la surface `lisse` : pas de couture visible.
export function nappe(point, nu, nv, mat, uv = [1, 1], lisse = point) {
  const pos = [];
  const nor = [];
  const uvs = [];
  const idx = [];
  const p = new THREE.Vector3();
  const du = new THREE.Vector3();
  const dv = new THREE.Vector3();
  const q = new THREE.Vector3();
  const h = 1e-3;
  for (let j = 0; j <= nv; j++) {
    for (let i = 0; i <= nu; i++) {
      const u = i / nu;
      const v = j / nv;
      // Aux deux bouts, la dérivée se prend juste à côté : un pôle n'en a pas.
      const vn = THREE.MathUtils.clamp(v, 0.004, 0.996);
      du.copy(lisse(u + h, vn, p)).sub(lisse(u - h, vn, q));
      dv.copy(lisse(u, vn + h, p)).sub(lisse(u, vn - h, q));
      du.cross(dv).normalize();
      point(u, v, p);
      pos.push(p.x, p.y, p.z);
      nor.push(du.x, du.y, du.z);
      uvs.push(u * uv[0], v * uv[1]);
      if (i < nu && j < nv) {
        const a = j * (nu + 1) + i;
        idx.push(a, a + 1, a + nu + 2, a, a + nu + 2, a + nu + 1);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  g.setIndex(idx);
  return new THREE.Mesh(g, mat);
}

// Coque du casque : `az` tourne de l'avant (0) vers la droite, `el` va du
// dessous (-pi/2) au sommet (pi/2), `e` écarte de la coque, en mètres.
function coque(az, el, e, cible) {
  const s = Math.sin(el);
  const bas = Math.max(0, -s);
  // La moitié basse reste large, comme un vrai intégral.
  const c = Math.pow(Math.max(0, Math.cos(el)), s < 0 ? 0.62 : 0.95);
  const avant = Math.max(0, Math.cos(az));
  const arriere = Math.max(0, -Math.cos(az));
  let x = Math.cos(az) * c * (0.14 + e);
  let y = s * (0.137 + e);
  const z = Math.sin(az) * c * (0.12 + e) * (1 - 0.1 * doux(0.3, 0.9, bas));
  // Mentonnière avancée, nuque rentrée, calotte un peu reculée.
  x += 0.03 * Math.pow(avant, 1.6) * doux(-0.15, 0.5, bas - Math.max(0, s)) * c;
  x += 0.022 * arriere * doux(0.25, 0.9, bas) * c;
  x -= 0.008 * Math.max(0, s);
  if (y < -0.108) y = -0.108 + (y + 0.108) * 0.2;
  return cible.set(x, y, z);
}

// Pièce posée sur la coque. `trace(a, b)` donne [az, el] pour a et b de -1 à 1.
// La dernière maille plonge dans la coque : la pièce a une épaisseur nette.
function poser(trace, e, mat, nu, nv) {
  const serrer = (t, n) => {
    const interieur = 1 - 2 / n;
    const m = Math.abs(t);
    return Math.sign(t) * (m <= interieur ? (m / interieur) * 0.985 : 0.985 + ((m - interieur) / (1 - interieur)) * 0.015);
  };
  const point = (bord) => (u, v, c) => {
    const a = serrer(1 - u * 2, nu);
    const b = serrer(v * 2 - 1, nv);
    const [az, el] = trace(a, b);
    return coque(az, el, bord && Math.max(Math.abs(a), Math.abs(b)) > 0.999 ? -0.002 : e, c);
  };
  return nappe(point(true), nu, nv, mat, [1, 1], point(false));
}
// Fenêtre centrée sur (az, el), coins arrondis, bouts resserrés par `creux`.
const fenetre = (az, el, da, de, coins = 0.25, creux = 0) => (a, b) => [az + da * a * (1 - coins * Math.pow(Math.abs(b), 5)), el + de * b * (1 - creux * a * a)];
// Bande qui passe par le sommet, du front (angle 0) à la nuque (pi), de
// demi-largeur angulaire `l` à son milieu.
const sommet = (debut, fin, l) => (a, b) => {
  const t = debut + ((fin - debut) * (1 - b)) / 2;
  const cote = -l * a * (1 - 0.35 * Math.abs(b));
  const x = Math.cos(t) * Math.cos(cote);
  const z = Math.sin(cote);
  return [Math.atan2(z, x), Math.asin(Math.sin(t) * Math.cos(cote))];
};

export function construireCasque(M) {
  const g = new THREE.Group();
  const H = Math.PI / 2;
  g.add(nappe((u, v, c) => coque(-u * Math.PI * 2, -H + v * Math.PI, 0, c), 40, 26, M.casque));
  // Joint noir, puis visière fumée par-dessus.
  g.add(poser(fenetre(0, 0.13, 1.36, 0.36, 0.12, 0.18), 0.0025, M.plastique, 30, 10));
  g.add(poser(fenetre(0, 0.14, 1.28, 0.31, 0.12, 0.18), 0.006, M.visiere, 30, 10));
  // Aérations du menton et du front, pivots de la visière.
  g.add(poser(fenetre(0, -0.5, 0.3, 0.07, 0.3), 0.002, M.plastique, 12, 6));
  for (const cote of [-1, 1]) {
    g.add(poser(fenetre(cote * 0.5, 0.8, 0.16, 0.045, 0.3), 0.004, M.plastique, 8, 6));
    g.add(poser(fenetre(cote * 1.4, 0.13, 0.12, 0.12, 0.45), 0.009, M.plastique, 10, 10));
  }
  // Décor : large bande du front à la nuque, bordée de noir, et base colorée
  // qui fait le tour par l'arrière.
  g.add(poser(sommet(0.6, 2.95, 0.24), 0.0012, M.plastique, 12, 36));
  g.add(poser(sommet(0.64, 2.91, 0.19), 0.002, M.carrosserie, 12, 36));
  g.add(poser(fenetre(Math.PI, -0.62, 2.5, 0.17, 0.02, 0.5), 0.0015, M.carrosserie, 48, 8));
  return g;
}

// Coupes du buste, du bassin au col : [x, y, demi-profondeur, demi-largeur].
// Adulte sportif en combinaison : 48 cm de la hanche à l'épaule, 28 cm de
// profondeur de poitrine, dos incliné au fond du baquet, épaules avancées.
const COUPES = [
  [-0.168, 0.1, 0.128, 0.166],
  [-0.196, 0.19, 0.14, 0.177],
  [-0.25, 0.28, 0.136, 0.177],
  [-0.308, 0.37, 0.137, 0.184],
  [-0.368, 0.46, 0.143, 0.205],
  [-0.417, 0.53, 0.142, 0.227],
  [-0.447, 0.585, 0.13, 0.238],
  [-0.457, 0.63, 0.11, 0.22],
  [-0.458, 0.66, 0.092, 0.162],
  [-0.457, 0.69, 0.076, 0.1],
  [-0.456, 0.72, 0.064, 0.068],
  [-0.455, 0.755, 0.06, 0.062],
];
const interpole = (t, k) => {
  const f = THREE.MathUtils.clamp(t, 0, 1) * (COUPES.length - 1);
  const i = Math.min(COUPES.length - 2, Math.floor(f));
  const v = (j) => COUPES[THREE.MathUtils.clamp(j, 0, COUPES.length - 1)][k];
  const s = f - i;
  const m0 = (v(i + 1) - v(i - 1)) / 2;
  const m1 = (v(i + 2) - v(i)) / 2;
  return v(i) * (2 * s ** 3 - 3 * s * s + 1) + m0 * (s ** 3 - 2 * s * s + s) + v(i + 1) * (3 * s * s - 2 * s ** 3) + m1 * (s ** 3 - s * s);
};
// Point du buste : `a` tourne de l'avant (0) vers la droite, `t` monte du
// bassin (0) au col (1). Section légèrement carrée au niveau du torse.
function buste(a, t, e, cible) {
  const ca = Math.cos(a);
  const sa = Math.sin(a);
  const n = 2 / 2.35;
  return cible.set(
    interpole(t, 0) + Math.sign(ca) * Math.pow(Math.abs(ca), n) * (interpole(t, 2) + e),
    interpole(t, 1),
    Math.sign(sa) * Math.pow(Math.abs(sa), n) * (interpole(t, 3) + e),
  );
}

export function construireBuste(M) {
  const g = new THREE.Group();
  const bande = (a0, a1, t0, t1, e, mat, nu, nv, uv) => nappe((u, v, c) => buste(a1 + (a0 - a1) * u, t0 + (t1 - t0) * v, e, c), nu, nv, mat, uv);
  g.add(bande(0, Math.PI * 2, 0, 0.94, 0, M.combinaison, 32, 32, [2.2, 1.7]));
  // Empiècements de couleur sur les flancs, col noir, fermeture sur l'avant.
  for (const c of [-1, 1]) g.add(bande(c * (Math.PI / 2) - 0.42, c * (Math.PI / 2) + 0.42, 0.14, 0.5, 0.0025, M.combiVive, 8, 14, [0.5, 1.2]));
  g.add(bande(0, Math.PI * 2, 0.86, 1, 0.004, M.botte, 24, 4));
  g.add(bande(-0.022, 0.022, 0.12, 0.88, 0.003, M.botte, 2, 20));
  return g;
}

// Membre galbé de longueur 1, le long de y (-0.5 au départ, 0.5 à l'arrivée) :
// `tendre` le met en place et à longueur. Rayons en mètres, tissu compris.
function galbe(profil, plis) {
  const courbe = new THREE.CatmullRomCurve3(profil.map(([y, r]) => new THREE.Vector3(r, y, 0)));
  const g = new THREE.LatheGeometry(courbe.getPoints(16).map((p) => new THREE.Vector2(p.x, p.y)), 20);
  const uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 2, uv.getY(i) * plis);
  return g;
}
// De l'épaule au coude : deltoïde et biceps, puis le bras s'affine.
export const galbeBras = () => galbe([[-0.5, 0.066], [-0.3, 0.0675], [0, 0.063], [0.3, 0.056], [0.5, 0.053]], 1.3);
// Du coude au poignet : muscle près du coude, poignet serré dans le gant.
export const galbeAvantBras = () => galbe([[-0.5, 0.053], [-0.28, 0.055], [0, 0.049], [0.24, 0.04], [0.5, 0.028]], 1.2);
// Articulation : boule un peu plus petite que les membres qu'elle relie, aux
// plis larges, pour qu'aucun raccord ne se lise.
function boule(rayon) {
  const g = new THREE.SphereGeometry(rayon, 20, 14);
  const uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 0.5, uv.getY(i) * 0.3);
  return g;
}
export const bouleEpaule = () => boule(0.0655);
export const bouleCoude = () => boule(0.0518);
