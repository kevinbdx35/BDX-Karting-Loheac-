// Doublure du kart pour les vues où seule sa forme compte : ombre du soleil
// (lumiere-kart.js) et occlusion (occlusion.js).
//
// Le modèle compte une soixantaine de maillages, un par matière et par pièce
// mobile. Pour une silhouette, la matière ne sert à rien : tout ce qui bouge
// d'un bloc est réuni une fois au chargement, sommets proches confondus. Il
// reste un dessin par pièce mobile, et le pilote, déformé par son squelette.

import * as THREE from "three";

const cle = (p, pas) => (Math.round(p.x / pas) * 65536 + Math.round(p.y / pas)) * 65536 + Math.round(p.z / pas);
// Les sommets gardés restent sur la surface d'origine : une grande forme ronde
// supporte un pas bien plus large que l'écart qu'il laisse.
function souder(lots) {
  const sommets = [];
  const index = [];
  const p = new THREE.Vector3();
  const parPas = new Map();
  for (const { geometrie, matrice, fin, pas } of lots) {
    if (!parPas.has(pas)) parPas.set(pas, new Map());
    const numeros = parPas.get(pas);
    const position = geometrie.attributes.position;
    const locaux = new Int32Array(position.count).fill(-1);
    const numero = (s) => {
      if (locaux[s] >= 0) return locaux[s];
      p.fromBufferAttribute(position, s).applyMatrix4(matrice);
      const k = cle(p, pas);
      let n = numeros.get(k);
      if (n === undefined) {
        numeros.set(k, (n = sommets.length / 3));
        sommets.push(p.x, p.y, p.z);
      }
      return (locaux[s] = n);
    };
    for (let i = 0; i < fin; i += 3) {
      const [a, b, c] = [0, 1, 2].map((k) => numero(geometrie.index ? geometrie.index.getX(i + k) : i + k));
      if (a !== b && b !== c && c !== a) index.push(a, b, c); // les plus petits triangles disparaissent
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(sommets, 3));
  g.setIndex(index);
  return g;
}

// Même idée pour une peau : les sommets, leurs os et leurs poids sont partagés avec
// le modèle, seul l'index est allégé.
function alleger(geometrie, pas) {
  const { position } = geometrie.attributes;
  const premiers = new Map();
  const p = new THREE.Vector3();
  const numero = Uint32Array.from({ length: position.count }, (_, s) => {
    const k = cle(p.fromBufferAttribute(position, s), pas);
    if (!premiers.has(k)) premiers.set(k, s);
    return premiers.get(k);
  });
  const index = [];
  const n = (geometrie.index ?? position).count;
  for (let i = 0; i < n; i += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => numero[geometrie.index ? geometrie.index.getX(i + k) : i + k]);
    if (a !== b && b !== c && c !== a) index.push(a, b, c);
  }
  const g = new THREE.BufferGeometry();
  Object.assign(g.attributes, geometrie.attributes);
  g.setIndex(index);
  return g;
}

// `mobiles` : pièces qui bougent par rapport au reste. Ce qui n'y figure pas est
// figé avec la pièce qui le porte ; une roue, ronde, n'a pas besoin de tourner.
// `exclus` : pièces noyées dans l'ombre du châssis. `pas` : mètres en dessous desquels
// deux sommets sont confondus, à choisir selon la finesse de la carte. `larges` :
// grandes formes rondes (casque, roues), allégées bien davantage. `peaux` : pièces
// déformées, toujours dessinées en entier, dont l'index peut être allégé.
export function creerDoublure(groupe, { mobiles = [], exclus = [], larges = [], peaux = [], pas = 0.0015 } = {}) {
  groupe.updateMatrixWorld(true);
  const ancres = new Set([groupe, ...mobiles]);
  const parAncre = new Map();
  const matieres = [0, 1].map(() => new THREE.MeshDepthMaterial({ side: THREE.DoubleSide, blending: THREE.NoBlending }));
  const maillages = [];
  const ajouter = (m, source) => {
    m.matrixWorld = source.matrixWorld; // la même matrice, pas une copie
    m.matrixAutoUpdate = m.matrixWorldAutoUpdate = m.frustumCulled = false;
    maillages.push(m);
  };
  const visiter = (o, ancre, large) => {
    if (exclus.includes(o)) return;
    large ||= larges.includes(o);
    if (ancres.has(o)) ancre = o;
    // Ni films transparents ni petites pièces, rangées en fin d'index (decoupe.js).
    if (o.isMesh && !o.isInstancedMesh && !o.material.transparent && o.userData.ombre !== 0) {
      if (o.isSkinnedMesh) {
        const m = new THREE.SkinnedMesh(peaux.includes(o) ? alleger(o.geometry, pas) : o.geometry, matieres[1]);
        Object.assign(m, { skeleton: o.skeleton, bindMode: o.bindMode, bindMatrix: o.bindMatrix, bindMatrixInverse: o.bindMatrixInverse });
        ajouter(m, o);
      } else {
        if (!parAncre.has(ancre)) parAncre.set(ancre, []);
        const g = o.geometry;
        const matrice = ancre.matrixWorld.clone().invert().multiply(o.matrixWorld);
        parAncre.get(ancre).push({ geometrie: g, matrice, fin: o.userData.ombre ?? (g.index ?? g.attributes.position).count, pas: large ? 0.018 : pas });
      }
    }
    for (const enfant of o.children) visiter(enfant, ancre, large);
  };
  visiter(groupe, groupe, false);
  for (const [ancre, lots] of parAncre) ajouter(new THREE.Mesh(souder(lots), matieres[0]), ancre);
  return {
    maillages,
    liberer() {
      for (const m of maillages) m.geometry.dispose();
      for (const m of matieres) m.dispose();
    },
  };
}
