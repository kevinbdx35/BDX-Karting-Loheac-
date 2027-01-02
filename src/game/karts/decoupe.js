// Allègement du kart pour la carte graphique, une fois ses pièces réunies par
// matériau. Trois choses, sans toucher à une seule forme :
//   - les sommets communs à plusieurs triangles ne sont calculés qu'une fois ;
//   - ce qui est sous le champ de la caméra du pilote (moteur, essieu, bas du cadre)
//     est dans un maillage à part, écarté d'un bloc depuis le cockpit ;
//   - les petites pièces (boulons, soudures) sont rangées à la fin et ne sont pas
//     redessinées dans l'ombre, où elles font moins d'un pixel.

import * as THREE from "three";

const PETITE = 0.06; // plus grande dimension d'une pièce absente de l'ombre
const TRANCHE = 0.1; // longueur des tranches qui cernent un maillage
const MINIMUM = 500; // triangles hors champ en dessous desquels un maillage à part ne rapporte rien

// Numérote les sommets identiques d'un ensemble de tableaux [valeurs, taille]. Rend le
// numéro de chaque sommet et le premier sommet de chaque numéro.
function numeroter(tableaux, n) {
  const large = tableaux.reduce((s, [, taille]) => s + taille, 0);
  const valeurs = new Float32Array(n * large);
  let debut = 0;
  for (const [t, taille] of tableaux) {
    // Ajouter 0 ramène -0 à 0 : même sommet.
    for (let i = 0; i < n; i++) for (let k = 0; k < taille; k++) valeurs[i * large + debut + k] = t[i * taille + k] + 0;
    debut += taille;
  }
  const bits = new Uint32Array(valeurs.buffer);
  let places = 1024;
  while (places < n * 2) places *= 2;
  const table = new Int32Array(places).fill(-1);
  const numero = new Uint32Array(n);
  const premiers = [];
  for (let i = 0; i < n; i++) {
    const a = i * large;
    let h = 17;
    for (let k = 0; k < large; k++) h = Math.imul(h ^ bits[a + k], 0x9e3779b1) ^ (h >>> 15);
    let p = (h ^ (h >>> 13)) & (places - 1);
    for (; table[p] >= 0; p = (p + 1) & (places - 1)) {
      const b = premiers[table[p]] * large;
      let k = 0;
      while (k < large && bits[a + k] === bits[b + k]) k++;
      if (k === large) break;
    }
    if (table[p] < 0) table[p] = premiers.push(i) - 1;
    numero[i] = table[p];
  }
  return { numero, premiers };
}

// Pièces d'une géométrie : ensembles de triangles qui se touchent. Rend la pièce de
// chaque triangle et la boîte [xmin, ymin, zmin, xmax, ymax, zmax] de chacune.
function pieces(position, index) {
  const n = position.length / 3;
  const { numero, premiers } = numeroter([[position, 3]], n);
  const pere = Uint32Array.from(premiers, (_, i) => i);
  const racine = (i) => {
    while (pere[i] !== i) i = pere[i] = pere[pere[i]];
    return i;
  };
  for (let t = 0; t < index.length; t += 3) {
    const a = racine(numero[index[t]]);
    pere[racine(numero[index[t + 1]])] = a;
    pere[racine(numero[index[t + 2]])] = a;
  }
  const boites = new Map();
  const de = new Uint32Array(index.length / 3);
  for (let t = 0; t < index.length; t++) {
    const r = racine(numero[index[t]]);
    if (t % 3 === 0) de[t / 3] = r;
    let b = boites.get(r);
    if (!b) boites.set(r, (b = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity]));
    for (let k = 0; k < 3; k++) {
      const v = position[index[t] * 3 + k];
      if (v < b[k]) b[k] = v;
      if (v > b[k + 3]) b[k + 3] = v;
    }
  }
  return { de, boites };
}

// Coins de boîtes qui cernent le maillage, tranche par tranche : si tous sont du même
// mauvais côté d'un plan du champ, le maillage y est aussi. Une sphère, qui entoure
// toujours l'œil du pilote, ne permettrait jamais de l'écarter.
function cerner(position) {
  const tranches = new Map();
  for (let i = 0; i < position.length; i += 3) {
    const k = Math.floor(position[i] / TRANCHE);
    let b = tranches.get(k);
    if (!b) tranches.set(k, (b = new THREE.Box3()));
    b.min.set(Math.min(b.min.x, position[i]), Math.min(b.min.y, position[i + 1]), Math.min(b.min.z, position[i + 2]));
    b.max.set(Math.max(b.max.x, position[i]), Math.max(b.max.y, position[i + 1]), Math.max(b.max.z, position[i + 2]));
  }
  return [...tranches.values()].flatMap(({ min, max }) => [min.x, max.x].flatMap((x) => [min.y, max.y].flatMap((y) => [min.z, max.z].map((z) => new THREE.Vector3(x, y, z)))));
}
const p = new THREE.Vector3();
function dansLeChamp(champ) {
  const { coins } = this.userData;
  const m = this.matrixWorld;
  return champ.planes.every((plan) => coins.some((c) => plan.distanceToPoint(p.copy(c).applyMatrix4(m)) >= 0));
}

// L'ombre ne dessine que le début de l'index, où sont les grosses pièces.
function avantOmbre() {
  this.geometry.setDrawRange(0, this.userData.ombre);
}
function apresOmbre() {
  this.geometry.setDrawRange(0, Infinity);
}

// Sommets partagés, dans l'ordre où les triangles de `choix` les demandent.
function extraire(g, index, choix) {
  const n = g.attributes.position.count;
  const nouveau = new Int32Array(n).fill(-1);
  const anciens = [];
  const sortie = new Uint32Array(choix.length * 3);
  choix.forEach((t, i) => {
    for (let k = 0; k < 3; k++) {
      const s = index[t * 3 + k];
      if (nouveau[s] < 0) nouveau[s] = anciens.push(s) - 1;
      sortie[i * 3 + k] = nouveau[s];
    }
  });
  const r = new THREE.BufferGeometry();
  for (const [nom, a] of Object.entries(g.attributes)) {
    const t = new Float32Array(anciens.length * a.itemSize);
    anciens.forEach((s, i) => { for (let k = 0; k < a.itemSize; k++) t[i * a.itemSize + k] = a.array[s * a.itemSize + k]; });
    r.setAttribute(nom, new THREE.BufferAttribute(t, a.itemSize));
  }
  r.setIndex(new THREE.BufferAttribute(anciens.length < 65536 ? new Uint16Array(sortie) : sortie, 1));
  return r;
}

// Écarte `maillage` du dessin dès que ces points, qui le cernent, sont hors du champ.
export function cernerMaillage(maillage, position) {
  maillage.userData.coins = cerner(position);
  maillage.intersectsFrustum = dansLeChamp;
}

// Range un maillage. `cache(boite)` dit si un triangle est hors du champ de la caméra du
// pilote : s'il y en a assez, ils forment un second maillage, ajouté au même parent.
export function alleger(maillage, cache = null) {
  const source = maillage.geometry;
  const noms = Object.keys(source.attributes);
  const attributs = Object.values(source.attributes);
  if (source.morphAttributes.position || !attributs.every((a) => a.array instanceof Float32Array)) return;
  const { numero, premiers } = numeroter(attributs.map((a) => [a.array, a.itemSize]), attributs[0].count);
  const index = source.index ? Uint32Array.from(source.index.array, (i) => numero[i]) : numero;
  // Seuls les sommets distincts sont gardés.
  const g = new THREE.BufferGeometry();
  attributs.forEach((a, j) => {
    const t = new Float32Array(premiers.length * a.itemSize);
    premiers.forEach((s, i) => { for (let k = 0; k < a.itemSize; k++) t[i * a.itemSize + k] = a.array[s * a.itemSize + k]; });
    g.setAttribute(noms[j], new THREE.BufferAttribute(t, a.itemSize));
  });
  const position = g.attributes.position.array;
  const { de, boites } = pieces(position, index);
  const petites = new Set();
  for (const [r, b] of boites) if (Math.max(b[3] - b[0], b[4] - b[1], b[5] - b[2]) < PETITE) petites.add(r);
  const zones = [[[], []], [[], []]]; // champ, hors champ : [grosses, petites]
  const boite = new Array(6);
  const sommet = (t, i, k) => position[index[t * 3 + i] * 3 + k];
  const confondus = (t, i, j) => sommet(t, i, 0) === sommet(t, j, 0) && sommet(t, i, 1) === sommet(t, j, 1) && sommet(t, i, 2) === sommet(t, j, 2);
  de.forEach((r, t) => {
    // Triangles sans surface : pôles des pièces tournées.
    if (confondus(t, 0, 1) || confondus(t, 1, 2) || confondus(t, 2, 0)) return;
    for (let k = 0; k < 3; k++) {
      const [a, b, c] = [sommet(t, 0, k), sommet(t, 1, k), sommet(t, 2, k)];
      boite[k] = Math.min(a, b, c);
      boite[k + 3] = Math.max(a, b, c);
    }
    zones[cache?.(boite) ? 1 : 0][petites.has(r) ? 1 : 0].push(t);
  });
  const [vus, caches] = zones;
  if (caches[0].length + caches[1].length < MINIMUM) caches.splice(0).forEach((t, i) => (vus[i] = vus[i].concat(t)));
  else if (!vus[0].length && !vus[1].length) vus.push(...caches.splice(0)), vus.splice(0, 2);
  for (const zone of zones) {
    if (!zone.length) continue;
    const m = zone === vus ? maillage : maillage.clone();
    m.geometry = extraire(g, index, zone[0].concat(zone[1]));
    cernerMaillage(m, m.geometry.attributes.position.array);
    m.userData.ombre = zone[0].length * 3;
    if (zone[1].length) {
      m.onBeforeShadow = avantOmbre;
      m.onAfterShadow = apresOmbre;
    }
    if (m !== maillage) maillage.parent.add(m);
  }
  source.dispose();
}
