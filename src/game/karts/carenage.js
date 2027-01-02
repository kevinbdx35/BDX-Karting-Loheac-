// Carénage de direction : écran large derrière le volant, qui porte le numéro
// et se resserre en une langue vissée sur le nez. Coque mince à arêtes
// franches, comme le nez. Forme générique, sans modèle précis.
//
// Repère du kart : x vers l'avant, y vers le haut, z vers la droite.

import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { reunirCoques, surface } from "./carrosserie.js";

const V = (x, y, z) => new THREE.Vector3(x, y, z);

// Ligne médiane, du haut de l'écran au nez : x, y, demi-largeur, et retrait
// des bords derrière les deux plis.
const LIGNE = [
  [0.398, 0.541, 0.13, 0.02],
  [0.437, 0.47, 0.148, 0.03],
  [0.475, 0.4, 0.15, 0.034],
  [0.508, 0.345, 0.128, 0.034],
  [0.54, 0.31, 0.088, 0.028],
  [0.59, 0.288, 0.058, 0.02],
  [0.67, 0.279, 0.05, 0.015],
  [0.745, 0.2762, 0.05, 0.009],
  [0.785, 0.2745, 0.05, 0.0035],
  [0.838, 0.27, 0.05, 0.003],
];
const PLI = 0.68; // position des plis, en part de la demi-largeur
const EPAISSEUR = 0.0035;

// `appuis` : x, y de la traverse qui porte les pieds. C'est celle de l'avant :
// les biellettes de direction balaient l'espace derrière elle.
export function construireCarenage(M, { appuis }) {
  const axe = new THREE.CatmullRomCurve3(LIGNE.map(([x, y]) => V(x, y, 0)), false, "centripetal");
  axe.arcLengthDivisions = 400;
  const mesures = new THREE.CatmullRomCurve3(LIGNE.map(([, , l, r]) => V(l, r, 0)), false, "centripetal");
  const longueur = axe.getLength();

  // Repère local à la distance `s` du haut, en mètres.
  const repere = (s) => {
    const u = THREE.MathUtils.clamp(s / longueur, 0, 1);
    const t = axe.getTangentAt(u);
    // Les largeurs suivent le même paramètre que la ligne.
    const m = mesures.getPoint(axe.getUtoTmapping(u));
    // Coins arrondis aux deux bouts.
    const coin = (d, r) => (d < r ? r - Math.sqrt(r * r - (r - d) ** 2) : 0);
    return { c: axe.getPointAt(u), n: V(-t.y, t.x, 0), plein: m.x, l: m.x - coin(s, 0.034) - coin(longueur - s, 0.042), r: m.y };
  };
  // Point de la face avant : `q` de -1 à 1 en travers, `d` en avant de la face.
  const point = (s, q, d = 0) => {
    const { c, n, l, r, plein } = repere(s);
    // Le galbe suit la largeur pleine : il ne se resserre pas dans les coins.
    const pli = (Math.abs(q) * l) / (plein * PLI);
    const retrait = pli <= 1 ? 0.005 * pli * pli : 0.005 + r * ((pli - 1) / (1 / PLI - 1));
    return [c.x + n.x * (d - retrait), c.y + n.y * (d - retrait), q * l];
  };

  // Stations resserrées dans les coins et la zone qui se resserre.
  const S = [0, 0.001, 0.003, 0.006, 0.01, 0.015, 0.021, 0.028, 0.035];
  for (let s = 0.05; s < longueur - 0.046; s += 0.0085) S.push(s);
  for (const d of [0.041, 0.034, 0.027, 0.018, 0.012, 0.007, 0.003, 0.001, 0]) S.push(longueur - d);
  const Q = [-1, -0.9, -0.79, -PLI, -0.46, -0.23, 0, 0.23, 0.46, PLI, 0.79, 0.9, 1];
  const aretes = [0, 3, 9, 12];
  const dehors = S.map((s) => Q.map((q) => point(s, q)));
  const dedans = S.map((s) => Q.map((q) => point(s, q, -EPAISSEUR)));
  const bout = [0, Q.length - 1];
  const cote = (k) => [dehors.map((r) => r.at(k)), dedans.map((r) => r.at(k))];
  const longe = [0, S.length - 1];
  const orange = [
    surface(dehors, aretes, false),
    surface(dedans, aretes, true),
    surface([dehors[0], dedans[0]], bout, true),
    surface([dehors.at(-1), dedans.at(-1)], bout, false),
    surface(cote(0), longe, false),
    surface(cote(-1), longe, true),
  ];

  const acier = [];
  const noir = [];
  const entre = (a, b, r, n = 14) => {
    const d = V(0, 0, 0).subVectors(b, a);
    return new THREE.CylinderGeometry(r, r, d.length(), n).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.clone().normalize())).translate(...a.clone().addScaledVector(d, 0.5).toArray());
  };
  const P = (s, z, d) => {
    const p = point(s, z / repere(s).l, d);
    return V(...p);
  };
  const visser = (s, z) => {
    noir.push(entre(P(s, z, -0.001), P(s, z, 0.002), 0.0105, 20));
    acier.push(entre(P(s, z, 0.002), P(s, z, 0.0065), 0.0062, 16));
  };

  // Barre de tenue derrière l'écran, ses deux pattes et ses deux montants, qui
  // descendent à la traverse.
  const sBarre = 0.19;
  const zBarre = 0.068;
  acier.push(entre(P(sBarre, -0.085, -0.016), P(sBarre, 0.085, -0.016), 0.0075));
  for (const c of [-1, 1]) {
    visser(sBarre, c * zBarre);
    noir.push(entre(P(sBarre, c * zBarre, -0.003), P(sBarre, c * zBarre, -0.016), 0.009, 16)); // silentbloc
    // Montant cintré : il descend derrière la coque avant de filer vers l'avant.
    const montant = new THREE.QuadraticBezierCurve3(P(sBarre, c * 0.082, -0.016), V(0.455, 0.235, c * 0.11), V(appuis.x, appuis.y + 0.01, c * 0.13));
    acier.push(new THREE.TubeGeometry(montant, 16, 0.008, 12));
    acier.push(new THREE.SphereGeometry(0.0095, 14, 10).translate(...P(sBarre, c * 0.082, -0.016).toArray())); // soudure de la barre et du montant
    // Pied commun au montant et à la jambe de colonne : collier serré autour
    // de la traverse par deux vis.
    noir.push(entre(V(appuis.x, appuis.y, c * 0.094), V(appuis.x, appuis.y, c * 0.144), 0.0195, 24));
    for (const z of [0.1, 0.138]) acier.push(entre(V(appuis.x + 0.012, appuis.y + 0.012, c * z), V(appuis.x + 0.0175, appuis.y + 0.0175, c * z), 0.0045, 6));
  }
  visser(longueur - 0.028, 0); // sur le nez

  // Numéro de course : choisi pour le jeu, sans rapport avec un kart réel. Le
  // fond suit la forme de l'écran, le chiffre garde ses proportions.
  const toile = document.createElement("canvas");
  toile.width = 512;
  toile.height = 352;
  const dessin = toile.getContext("2d");
  dessin.fillStyle = "#1b1d21";
  dessin.fillRect(0, 0, 512, 352);
  dessin.fillStyle = "#f4f4f0";
  dessin.font = "bold 300px system-ui, sans-serif";
  dessin.textAlign = "center";
  dessin.textBaseline = "middle";
  dessin.fillText("35", 256, 190);
  const texture = new THREE.CanvasTexture(toile);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  const [s0, s1] = [0.026, 0.166];
  const fond = [];
  const uv = [];
  for (let i = 0; i <= 14; i++) {
    const s = s0 + ((s1 - s0) * i) / 14;
    fond.push(Array.from({ length: 9 }, (_, j) => point(s, ((j / 4 - 1) * PLI) * 0.94, 0.0011)));
    for (const [, , z] of fond[i]) uv.push(0.5 - z / ((s1 - s0) * (512 / 352)), 1 - i / 14);
  }
  const plaque = surface(fond, [0, 8], false);
  plaque.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));

  const reunir = (liste) => mergeGeometries(liste.map((g) => {
    const n = g.index ? g.toNonIndexed() : g;
    n.deleteAttribute("uv");
    return n;
  }));
  return [
    new THREE.Mesh(reunirCoques(orange, { pente: true }), M.coque),
    new THREE.Mesh(reunir(acier), M.acier),
    new THREE.Mesh(reunir(noir), M.plastique),
    new THREE.Mesh(plaque, new THREE.MeshStandardMaterial({ map: texture, roughness: 0.5 })),
  ];
}
