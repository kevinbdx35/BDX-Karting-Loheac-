// Corps du pilote : une seule peau, du col aux ourlets, pliée par un petit
// squelette aux épaules, aux coudes, aux hanches et aux genoux. Forme modelée à
// l'avance (tools/pilote-corps.mjs) ; plis, coutures et couleurs viennent du
// patron de la combinaison (tenue.js).

import * as THREE from "three";
import { longueurTibia, orienter, placerJambe } from "./bras.js";
import { lireIndices, octets } from "./peau.js";
import { CORPS } from "./pilote-donnees.js";
import { HAUTEUR, LARGEUR, PLACES, planche, trameToile } from "./tenue.js";

// Os d'un côté, dans l'ordre des poids du modeleur ; l'os 0 est le châssis.
const [EPAULE, BRAS, AVANT, CUISSE, TIBIA] = [1, 2, 3, 4, 5];
const PAR_COTE = 5;
const BUSTE = 1 + PAR_COTE * 2;
const PIECES = ["tronc", "bras", "jambe"];

// Part du buste, qui pivote : rien au bassin ni au col, tout aux épaules.
const partBuste = (x, y) => {
  const s = (x + 0.18) * -0.5505 + (y - 0.18) * 0.8348;
  return THREE.MathUtils.smoothstep(s, 0.08, 0.36) * (1 - THREE.MathUtils.smoothstep(y, 0.63, 0.72));
};

// Géométrie des deux côtés : mêmes sommets en miroir, plis différents.
function geometrie() {
  const { n, m, lo, pas, pasPli } = CORPS;
  const P = new Uint16Array(octets(CORPS.p));
  const D = new Int8Array(octets(CORPS.d));
  const N = new Int8Array(octets(CORPS.no));
  const O = new Uint8Array(octets(CORPS.o));
  const K = new Uint8Array(octets(CORPS.w));
  const S = new Uint16Array(octets(CORPS.s));
  const UV = new Int16Array(octets(CORPS.uv));
  const Z = new Uint8Array(octets(CORPS.z));
  const I = lireIndices(CORPS.i, CORPS.ni);
  const base = new Float32Array(n * 3);
  for (let i = 0; i < n * 3; i++) base[i] = lo[i % 3] + P[i] * pas;
  // Normales de la forme sans plis : chaque pli pousse la toile le long d'elles.
  const nues = new Float32Array(n * 3);
  const [a, b, c] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  for (let k = 0; k < I.length; k += 3) {
    const t = [S[I[k]], S[I[k + 1]], S[I[k + 2]]];
    a.fromArray(base, t[0] * 3);
    b.fromArray(base, t[1] * 3).sub(a);
    c.fromArray(base, t[2] * 3).sub(a);
    b.cross(c);
    for (const i of t) for (let j = 0; j < 3; j++) nues[i * 3 + j] += b.getComponent(j);
  }
  const pos = new Float32Array(m * 6);
  const nor = new Int8Array(m * 8);
  const uv = new Float32Array(m * 4);
  const col = new Uint8Array(m * 8);
  const os = new Uint8Array(m * 8);
  const poids = new Float32Array(m * 8);
  for (let q = 0; q < m * 2; q++) {
    const k = q % m;
    const i = S[k];
    const j = q < m ? 0 : 1; // droite, puis gauche
    const cote = j ? -1 : 1;
    const milieu = P[i * 3 + 2] === 0;
    a.fromArray(nues, i * 3);
    if (milieu) a.z = 0;
    a.normalize().multiplyScalar(D[i * 2 + j] * pasPli);
    pos[q * 3] = base[i * 3] + a.x;
    pos[q * 3 + 1] = base[i * 3 + 1] + a.y;
    pos[q * 3 + 2] = milieu ? 0 : (base[i * 3 + 2] + a.z) * cote;
    for (let l = 0; l < 3; l++) nor[q * 4 + l] = N[i * 6 + j * 3 + l];
    const piece = PIECES[Z[k]];
    const place = PLACES.find((p) => p.piece === piece && (p.cote === 0 || p.cote === cote));
    uv[q * 2] = (place.centre + (UV[k * 2] / 20000) * (place.cote === 0 ? cote : 1)) / LARGEUR;
    uv[q * 2 + 1] = UV[k * 2 + 1] / 20000 / HAUTEUR;
    col.fill(O[i * 2 + j], q * 4, q * 4 + 3);
    // Quatre os au plus, les plus forts.
    const w = K.subarray(i * 5, i * 5 + 5);
    // Un sommet suit le bras ou la jambe, jamais les deux.
    const d = j * PAR_COTE;
    const haut = w[0] + w[1] + w[2] >= w[3] + w[4];
    const membres = haut ? [[EPAULE + d, w[0]], [BRAS + d, w[1]], [AVANT + d, w[2]]] : [[CUISSE + d, w[3]], [TIBIA + d, w[4]]];
    const reste = Math.max(0, 1 - membres.reduce((t, l) => t + l[1], 0) / 255);
    const b = reste * partBuste(base[i * 3], base[i * 3 + 1]);
    const liens = [[0, reste - b], [BUSTE, b], ...membres.map(([o, v]) => [o, v / 255])].sort((p, r) => r[1] - p[1]).slice(0, 4);
    const total = liens.reduce((t, l) => t + l[1], 0);
    liens.forEach(([o, v], l) => { os[q * 4 + l] = o; poids[q * 4 + l] = v / total; });
  }
  // Les membres d'abord, des deux côtés : la vue cockpit ne dessine qu'eux.
  const nb = CORPS.membres;
  const ix = new Uint16Array(I.length * 2);
  const retourner = (debut, fin, ou) => {
    for (let k = debut; k < fin; k += 3) ix.set([I[k] + m, I[k + 2] + m, I[k + 1] + m], ou + k - debut);
  };
  ix.set(I.subarray(0, nb));
  retourner(0, nb, nb);
  ix.set(I.subarray(nb), nb * 2);
  retourner(nb, I.length, nb + I.length);
  etirer(pos, uv, ix, col);
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  g.setAttribute("normal", new THREE.BufferAttribute(nor, 4, true));
  g.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  g.setAttribute("color", new THREE.BufferAttribute(col, 4, true));
  g.setAttribute("skinIndex", new THREE.BufferAttribute(os, 4));
  g.setAttribute("skinWeight", new THREE.BufferAttribute(poids, 4));
  g.setIndex(new THREE.BufferAttribute(ix, 1));
  return g;
}

// Là où le patron s'étire sur la forme (haut du dos, épaules), la trame répétée
// s'efface ; au creux de l'aisselle, que le bras ouvre et ferme, le relief du
// patron aussi. Quatrième valeur des couleurs : de 0 à 0,5 le relief apparaît, de
// 0,5 à 1 la trame.
function etirer(pos, uv, ix, col) {
  const pire = new Float32Array(uv.length / 2).fill(1);
  const [a, b] = [new THREE.Vector3(), new THREE.Vector3()];
  for (let k = 0; k < ix.length; k += 3) {
    const [i, j, l] = [ix[k], ix[k + 1], ix[k + 2]];
    a.set(pos[j * 3] - pos[i * 3], pos[j * 3 + 1] - pos[i * 3 + 1], pos[j * 3 + 2] - pos[i * 3 + 2]);
    b.set(pos[l * 3] - pos[i * 3], pos[l * 3 + 1] - pos[i * 3 + 1], pos[l * 3 + 2] - pos[i * 3 + 2]);
    const [u1, v1] = [(uv[j * 2] - uv[i * 2]) * LARGEUR, (uv[j * 2 + 1] - uv[i * 2 + 1]) * HAUTEUR];
    const [u2, v2] = [(uv[l * 2] - uv[i * 2]) * LARGEUR, (uv[l * 2 + 1] - uv[i * 2 + 1]) * HAUTEUR];
    const aire = Math.abs(u1 * v2 - u2 * v1) || 1e-9;
    // Longueur sur le corps d'un mètre de patron, dans ses deux directions.
    const [e, f, g] = [a.dot(a), a.dot(b), b.dot(b)];
    const su = Math.sqrt(Math.max(0, e * v2 * v2 - 2 * f * v1 * v2 + g * v1 * v1)) / aire;
    const sv = Math.sqrt(Math.max(0, e * u2 * u2 - 2 * f * u1 * u2 + g * u1 * u1)) / aire;
    const s = Math.max(su, sv, 1 / Math.max(su, 1e-3), 1 / Math.max(sv, 1e-3));
    for (const q of [i, j, l]) pire[q] = Math.max(pire[q], s);
  }
  const [x, y, z] = CORPS.aisselle;
  for (let q = 0; q < pire.length; q++) {
    const creux = Math.hypot(pos[q * 3] - x, pos[q * 3 + 1] - y, Math.abs(pos[q * 3 + 2]) - z);
    col[q * 4 + 3] = 255 * Math.min(1 - 0.5 * THREE.MathUtils.smoothstep(pire[q], 1.35, 2), THREE.MathUtils.smoothstep(creux, 0.035, 0.1));
  }
}

// La planche est longue à dessiner et ne dépend d'aucun fichier : le lancement
// la prépare pendant que les photos du décor se chargent. Elle ne sert qu'une fois.
let prete = null;
export function preparerToile(allege) {
  prete = { allege, ...planche(allege, CORPS.coutures) };
}

// Toile de la combinaison : le patron donne teinte et plis, une trame fine
// répétée donne le grain ; le duvet de la toile s'éclaire en lumière rasante.
function habiller(mat, allege) {
  if (prete?.allege !== allege) preparerToile(allege);
  const { teinte, relief } = prete;
  prete = null;
  const trame = trameToile();
  mat.color.set(0xffffff);
  mat.map = teinte;
  mat.normalMap = relief;
  // La planche est plus large que haute : même pente dans les deux sens.
  mat.normalScale.set(LARGEUR / HAUTEUR, 1);
  mat.vertexColors = true;
  mat.onBeforeCompile = (s) => {
    s.uniforms.trame = { value: trame };
    s.fragmentShader = s.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform sampler2D trame;")
      .replace(
        "#include <normal_fragment_maps>",
        `vec4 plan = mix( vec4( 0.5, 0.5, 1.0, 0.5 ), texture2D( normalMap, vNormalMapUv ), 0.15 + 0.85 * min( 1.0, vColor.a * 2.0 ) );
        vec3 mapN = plan.xyz * 2.0 - 1.0;
        vec2 fil = vNormalMapUv * vec2( ${(LARGEUR / 0.011).toFixed(1)}, ${(HAUTEUR / 0.011).toFixed(1)} );
        // De loin ou en biais, la trame se fond avant de moirer.
        float net = 1.0 - smoothstep( 0.022, 0.065, max( length( dFdx( fil ) ), length( dFdy( fil ) ) ) );
        mapN.xy += ( texture2D( trame, fil ).xy * 2.0 - 1.0 ) * 0.3 * net * saturate( vColor.a * 2.0 - 1.0 );
        mapN.xy *= normalScale;
        normal = normalize( tbn * mapN );
        float rasant = 1.0 - saturate( dot( normal, normalize( vViewPosition ) ) );
        // Creux plus sombres, crêtes frottées.
        diffuseColor.rgb *= ( 0.45 + 1.1 * plan.a ) * ( 1.0 + 0.55 * rasant * rasant * rasant );`,
      );
  };
  mat.customProgramCacheKey = () => "combinaison";
}

const V = (a, cote) => new THREE.Vector3(a[0], a[1], a[2] * cote);

export function construireCorps(mat, { allege = false } = {}) {
  habiller(mat, allege);
  const g = geometrie();
  const maillage = new THREE.SkinnedMesh(g, mat);
  maillage.name = "corps";
  // Tout le pilote, bras tendus compris : la pose ne sort jamais de là.
  maillage.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.42, 0), 0.72);
  const os = Array.from({ length: BUSTE + 1 }, () => new THREE.Bone());
  const { epaule, coude, poignet, pli, cheville } = CORPS.pose;
  const repos = V(epaule, 1);
  const bras = (d, cote, e, c, p, q) => {
    os[EPAULE + d].position.set(e.x - repos.x, e.y - repos.y, e.z - repos.z * cote);
    orienter(os[BRAS + d], e, c, q);
    orienter(os[AVANT + d], c, p, q);
  };
  const jambe = (d, h, n, c, q) => {
    orienter(os[CUISSE + d], h, n, q);
    orienter(os[TIBIA + d], n, c, q);
  };
  const decalage = (i) => (i === 0 ? PAR_COTE : 0); // 0 : gauche, 1 : droite
  for (const i of [0, 1]) {
    const cote = i === 0 ? -1 : 1;
    bras(decalage(i), cote, ...[epaule, coude, poignet, pli].map((a) => V(a, cote)));
    // Le même calcul qu'en jeu : pied à plat, le genou tombe sur sa place.
    const [h, n, q, c] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), V(cheville, cote)];
    placerJambe(c, cote, longueurTibia(c), h, n, q);
    jambe(decalage(i), h, n, c, q);
  }
  maillage.add(...os);
  maillage.updateMatrixWorld(true);
  maillage.bind(new THREE.Skeleton(os));
  return {
    maillage,
    // Plie un bras (0 : gauche, 1 : droit) : épaule, coude, poignet, et la
    // direction où pointe le coude.
    plierBras: (i, e, c, p, q) => bras(decalage(i), i === 0 ? -1 : 1, e, c, p, q),
    // Pivote le haut du buste : déplacement dans le repère du châssis.
    pivoter: (m) => m.decompose(os[BUSTE].position, os[BUSTE].quaternion, os[BUSTE].scale),
    // Plie une jambe : hanche, genou, cheville, et la direction du genou.
    plierJambe: (i, h, n, c, q) => jambe(decalage(i), h, n, c, q),
    // Vue cockpit : bras et jambes seuls, comme les voit le pilote.
    membresSeuls: (oui) => g.setDrawRange(0, oui ? CORPS.membres * 2 : Infinity),
  };
}
