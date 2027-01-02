// Carénage de direction : écran large derrière le volant, qui porte le numéro,
// descend entre les jambes et se resserre jusqu'au nez, où il est vissé. Coque mince à arêtes
// franches, comme le nez. Forme générique, sans modèle précis.
//
// Repère du kart : x vers l'avant, y vers le haut, z vers la droite.

import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { dansZone, habiller, reunirCoques, ruban, surface } from "./carrosserie.js";
import { profiler, reunir } from "./outils.js";

const V = (x, y, z) => new THREE.Vector3(x, y, z);

// Ligne médiane : une seule courbe, du haut de l'écran au nez, pour que les reflets
// filent sans vague.
const LIGNE = new THREE.CubicBezierCurve3(V(0.398, 0.541, 0), V(0.464, 0.376, 0), V(0.556, 0.287, 0), V(0.905, 0.2585, 0));
// [part de la longueur, demi-largeur, retrait des bords derrière les deux plis].
const LARGEURS = [[0, 0.148, 0.02], [0.13, 0.168, 0.032], [0.27, 0.171, 0.043], [0.42, 0.152, 0.047], [0.56, 0.129, 0.041], [0.7, 0.111, 0.024], [0.85, 0.098, 0.009], [1, 0.088, 0.0035]];
const PLI = 0.68; // position des plis, en part de la demi-largeur
const EPAISSEUR = 0.0035;

// `appuis` : x, y de la traverse qui porte les pieds. C'est celle de l'avant :
// les biellettes de direction balaient l'espace derrière elle.
export function construireCarenage(M, { appuis }) {
  const axe = LIGNE;
  axe.arcLengthDivisions = 400;
  const mesures = (u) => {
    let k = 1;
    while (k < LARGEURS.length - 1 && LARGEURS[k][0] < u) k++;
    const [p0, p1, p2, p3] = [k - 2, k - 1, k, k + 1].map((i) => LARGEURS[THREE.MathUtils.clamp(i, 0, LARGEURS.length - 1)]);
    const d = p2[0] - p1[0];
    const t = (u - p1[0]) / d;
    // Hermite : pentes prises entre les deux voisins.
    return [1, 2].map((i) => {
      const m1 = ((p2[i] - p0[i]) / (p2[0] - p0[0] || 1)) * d;
      const m2 = ((p3[i] - p1[i]) / (p3[0] - p1[0] || 1)) * d;
      return (2 * t ** 3 - 3 * t * t + 1) * p1[i] + (t ** 3 - 2 * t * t + t) * m1 + (3 * t * t - 2 * t ** 3) * p2[i] + (t ** 3 - t * t) * m2;
    });
  };
  const longueur = axe.getLength();

  // Repère local à la distance `s` du haut, en mètres.
  const repere = (s) => {
    const u = THREE.MathUtils.clamp(s / longueur, 0, 1);
    const t = axe.getTangentAt(u);
    const [plein, r] = mesures(u);
    // Coins arrondis aux deux bouts.
    const coin = (d, r) => (d < r ? r - Math.sqrt(r * r - (r - d) ** 2) : 0);
    return { c: axe.getPointAt(u), n: V(-t.y, t.x, 0), plein, l: plein - coin(s, 0.034) - coin(longueur - s, 0.05), r };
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
  for (let s = 0.05; s < longueur - 0.056; s += 0.014) S.push(s);
  for (const d of [0.05, 0.042, 0.034, 0.027, 0.018, 0.012, 0.007, 0.003, 0.001, 0]) S.push(longueur - d);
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
  const cadre = [];
  const noir = [];
  const barre = (a, b, r, n = 14) => {
    const d = V(0, 0, 0).subVectors(b, a);
    return new THREE.CylinderGeometry(r, r, d.length(), n).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.clone().normalize())).translate(...a.clone().addScaledVector(d, 0.5).toArray());
  };
  const P = (s, z, d) => {
    const p = point(s, z / repere(s).l, d);
    return V(...p);
  };
  const visser = (s, z) => {
    noir.push(barre(P(s, z, -0.001), P(s, z, 0.002), 0.0105, 20));
    acier.push(barre(P(s, z, 0.002), P(s, z, 0.0065), 0.0062, 16));
  };

  // Barre de tenue derrière l'écran, ses deux pattes et ses deux montants, qui
  // descendent à la traverse.
  const sBarre = 0.2;
  const zBarre = 0.068;
  cadre.push(barre(P(sBarre, -0.085, -0.016), P(sBarre, 0.085, -0.016), 0.0075));
  for (const c of [-1, 1]) {
    visser(sBarre, c * zBarre);
    noir.push(barre(P(sBarre, c * zBarre, -0.003), P(sBarre, c * zBarre, -0.016), 0.009, 16)); // silentbloc
    // Montant cintré : il descend derrière la coque avant de filer vers l'avant.
    const montant = new THREE.QuadraticBezierCurve3(P(sBarre, c * 0.082, -0.016), V(0.455, 0.235, c * 0.11), V(appuis.x, appuis.y + 0.01, c * 0.13));
    cadre.push(profiler(montant.getPoints(16), 0.008, 14));
    cadre.push(new THREE.SphereGeometry(0.0095, 14, 10).translate(...P(sBarre, c * 0.082, -0.016).toArray())); // soudure de la barre et du montant
    // Pied commun au montant et à la jambe de colonne : collier serré autour
    // de la traverse par deux vis.
    noir.push(barre(V(appuis.x, appuis.y, c * 0.094), V(appuis.x, appuis.y, c * 0.144), 0.0195, 24));
    for (const z of [0.1, 0.138]) acier.push(barre(V(appuis.x + 0.012, appuis.y + 0.012, c * z), V(appuis.x + 0.0175, appuis.y + 0.0175, c * z), 0.0045, 6));
  }
  visser(longueur - 0.028, 0); // sur le nez

  // Film imprimé sur toute la face avant : numéro de course choisi pour le jeu, filets
  // et flancs noirs. Il suit les deux plis de la coque.
  const SF = [...S.filter((s) => s > 0.012 && s < longueur - 0.01)];
  const QF = [-0.985, -0.9, -0.79, -PLI, -0.46, -0.23, 0, 0.23, 0.46, PLI, 0.79, 0.9, 0.985];
  const film = SF.map((s) => QF.map((q) => point(s, q, 0.0008)));
  const decor = [habiller(film, (i, j) => dansZone("carenage", SF[i] / longueur, film[i][j][2] / 0.345 + 0.5))];
  // Usure : tout le tour de la tôle et les deux plis.
  const bords = S.slice(5, -4);
  for (const c of [-1, 1]) {
    const loin = (s, d) => c * (1 - d / repere(s).l);
    decor.push(ruban([bords.map((s) => point(s, c, 0.0012)), bords.map((s) => point(s, loin(s, 0.011), 0.0012))], { mi: true, depart: 2 + c * 0.3 }));
    const plis = S.filter((s) => s > 0.04 && s < longueur - 0.06);
    const auPli = (s, d) => c * (PLI * (repere(s).plein / repere(s).l) + d / repere(s).l);
    decor.push(ruban([-0.006, 0, 0.006].map((d) => plis.map((s) => point(s, auPli(s, d), 0.0012))), { depart: 1 + c * 0.2 }));
  }
  const haut = Array.from({ length: 11 }, (_, i) => -0.74 + i * 0.148);
  decor.push(ruban([haut.map((q) => point(0.0005, q, 0.0012)), haut.map((q) => point(0.014, q, 0.0012))], { mi: true }));

  return [
    new THREE.Mesh(reunirCoques(orange, { pente: true }), M.coque),
    new THREE.Mesh(reunir(cadre), M.cadre),
    new THREE.Mesh(reunir(acier), M.acier),
    new THREE.Mesh(reunir(noir), M.plastique),
    new THREE.Mesh(mergeGeometries(decor), M.decor),
  ];
}
