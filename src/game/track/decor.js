// Décor du site : bâtiments (emprises OpenStreetMap), haies et arbres du
// bocage, portique de départ. Les hauteurs sont estimées.

import * as THREE from "three";
import { mergeVertices } from "three/addons/utils/BufferGeometryUtils.js";
import { DIMENSIONS as D } from "./dimensions.js";
import { reechantillonner, dansPolygone } from "./track.js";
import { hasard } from "../render/textures.js";
import { materiauFeuillage } from "../render/feuillage.js";
import { construireBatiments } from "./batiments.js";
import { construirePortique, pileDePneus, texturePile } from "./mobilier.js";

// Sphère cabossée : feuillage moins régulier qu'une boule. La déformation
// est la même pour deux sommets confondus, donc sans fissure.
function feuillage(detail, graine) {
  // Sommets soudés : l'éclairage est lissé d'une face à l'autre, le feuillage
  // n'a plus l'air taillé à facettes.
  const brut = new THREE.IcosahedronGeometry(1, detail);
  brut.deleteAttribute("normal");
  brut.deleteAttribute("uv");
  const g = mergeVertices(brut, 1e-4);
  brut.dispose();
  const p = g.attributes.position;
  const teinte = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const y = p.getY(i);
    const z = p.getZ(i);
    const bosse =
      1 +
      0.16 * Math.sin(x * 4.1 + graine) * Math.cos(z * 3.7 + graine * 1.3) +
      0.12 * Math.sin(y * 5.3 + x * 2.9 + graine * 0.7) +
      0.07 * Math.sin(x * 9.3 + y * 7.1 + graine * 2.1) * Math.cos(z * 8.7 + y * 6.3 + graine);
    // Dessous aplati : le houppier repose sur le tronc.
    p.setXYZ(i, x * bosse, (y < -0.45 ? -0.45 + (y + 0.45) * 0.35 : y) * bosse, z * bosse);
    // Dessous et creux plus sombres : le volume se lit sans calcul d'ombre.
    const c = Math.min(1.08, (0.6 + 0.4 * Math.min(1, Math.max(0, (y + 0.6) / 1.3))) * (0.86 + (bosse - 1) * 1.1 + 0.14));
    teinte.set([c, c, c], i * 3);
  }
  g.setAttribute("color", new THREE.BufferAttribute(teinte, 3));
  g.computeVertexNormals();
  return g;
}

// Deux panneaux verticaux croisés, de côté 1, posés au sol. Chaque panneau
// montre une région [u0, u1, v0, v1] de l'image ; `axe` est la position du
// tronc dans cette région (0 à 1), placée sur l'axe vertical commun ; `e` est
// l'échelle du panneau, quand les deux vues ne sont pas cadrées pareil.
function panneauxCroises(...regions) {
  const pos = [];
  const uv = [];
  const idx = [];
  regions.forEach(([u0, u1, v0, v1, axe, e = 1], k) => {
    const c = Math.cos((k * Math.PI) / regions.length);
    const s = Math.sin((k * Math.PI) / regions.length);
    const g = -axe * e;
    const d = (1 - axe) * e;
    pos.push(g * c, 0, g * s, d * c, 0, d * s, d * c, e, d * s, g * c, e, g * s);
    uv.push(u0, v0, u1, v0, u1, v1, u0, v1);
    idx.push(k * 4, k * 4 + 1, k * 4 + 2, k * 4, k * 4 + 2, k * 4 + 3);
  });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

// Case de l'image des plantes : 4 colonnes, 2 rangées (0 en haut). Une petite
// marge évite que la case voisine ne bave au loin.
const casePlante = (colonne, rangee, axe, echelle) => [colonne / 4 + 0.001, (colonne + 1) / 4 - 0.001, (1 - rangee) / 2 + (rangee ? 0 : 0.003), (2 - rangee) / 2 - 0.006, axe, echelle];
// Silhouettes d'arbres : part du peuplement, côté du panneau en mètres, vues.
const ESSENCES = [
  { part: 0.45, cote: 8.8, vues: [casePlante(0, 0, 0.498), casePlante(1, 0, 0.49)] }, // large, tronc épais
  { part: 0.35, cote: 9.6, vues: [casePlante(2, 0, 0.492), casePlante(2, 1, 0.648, 1.246)] }, // élancé
  { part: 0.2, cote: 10.4, vues: [casePlante(0, 1, 0.537), casePlante(1, 1, 0.504)] }, // étalé, plusieurs troncs
];
const HAIE = [casePlante(3, 0, 0.48), casePlante(3, 1, 0.477, 0.755)];

export function construireDecor(piste, textures, { ombres = true, densite = 1 } = {}) {
  const groupe = new THREE.Group();
  groupe.name = "decor";
  const site = piste.donnees.site;
  const rnd = hasard(56220);

  // Un emplacement est libre s'il n'est ni sur la piste ni trop près d'elle.
  const libre = (x, z, marge) => {
    const proche = piste.plusProche(x, z);
    return Math.sqrt(proche.d2) > piste.demiLargeur[proche.i] + marge && !piste.presAutrePiste(x, z);
  };

  // Bâtiments : emprise réelle.
  groupe.add(construireBatiments(site.batiments, { ombres }));

  // Végétation : positions d'abord, puis deux maillages instanciés.
  const arbres = []; // [x, z, taille]
  const buissons = [];
  for (const rangee of site.rangeesArbres) {
    for (const p of reechantillonner(rangee, 7, false).points) {
      const x = p[0] + (rnd() - 0.5) * 3;
      const z = p[1] + (rnd() - 0.5) * 3;
      if (libre(x, z, 9)) arbres.push([x, z, 0.8 + rnd() * 0.6]);
    }
  }
  for (const bois of site.bois) {
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (const p of bois) {
      x0 = Math.min(x0, p[0]);
      x1 = Math.max(x1, p[0]);
      z0 = Math.min(z0, p[1]);
      z1 = Math.max(z1, p[1]);
    }
    const essais = Math.min(900, Math.round(((x1 - x0) * (z1 - z0)) / 45));
    for (let i = 0; i < essais; i++) {
      const x = x0 + rnd() * (x1 - x0);
      const z = z0 + rnd() * (z1 - z0);
      if (dansPolygone(x, z, bois) && libre(x, z, 9)) arbres.push([x, z, 0.75 + rnd() * 0.7]);
    }
  }
  // Haie bocagère sur le pourtour du site et le long des haies relevées.
  for (const ligne of [piste.donnees.emprise, ...site.haies]) {
    const pts = reechantillonner(ligne, 2.4, false).points;
    pts.forEach((p, i) => {
      const x = p[0] + (rnd() - 0.5) * 1.2;
      const z = p[1] + (rnd() - 0.5) * 1.2;
      if (!libre(x, z, 8)) return;
      buissons.push([x, z, 0.8 + rnd() * 0.5]);
      if (i % 6 === 0) arbres.push([x, z, 0.9 + rnd() * 0.7]);
    });
  }

  const garder = (liste) => (densite >= 1 ? liste : liste.filter((_, i) => i % Math.round(1 / densite) === 0));
  const matrice = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const axeY = new THREE.Vector3(0, 1, 0);
  const couleur = new THREE.Color();

  const listeArbres = garder(arbres);
  const photoArbre = textures.photos?.arbre ? textures.arbre : null;
  // Arbres et haies photographiés : deux panneaux croisés par plante, portant
  // les deux vues d'un vrai arbre. Le bord des feuilles est découpé par la
  // transparence de l'image ; le soleil est ajouté par feuillage.js.
  const matArbre = photoArbre && materiauFeuillage(photoArbre, textures.bruit, { centre: 0.6, largeur: 0.5, hauteur: 0.42 });
  const matHaie = photoArbre && materiauFeuillage(photoArbre, textures.bruit, { centre: 0.35, largeur: 0.5, hauteur: 0.5 });
  const planter = (liste, geometrie, materiau, taille) => {
    const plantes = new THREE.InstancedMesh(geometrie, materiau, liste.length);
    plantes.name = "plantes";
    liste.forEach(([x, z, t], i) => {
      q.setFromAxisAngle(axeY, rnd() * Math.PI * 2);
      const [l, h] = taille(t);
      matrice.compose(new THREE.Vector3(x, 0, z), q, new THREE.Vector3(l, h, l));
      plantes.setMatrixAt(i, matrice);
      const clair = 0.82 + rnd() * 0.3;
      plantes.setColorAt(i, couleur.setRGB(clair * (0.94 + rnd() * 0.1), clair, clair * (0.9 + rnd() * 0.1)));
    });
    plantes.castShadow = ombres;
    groupe.add(plantes);
  };
  if (photoArbre && listeArbres.length) {
    // Essences mélangées par un tirage propre, sans toucher à la suite de `rnd`
    // dont dépend le reste du décor.
    const tirage = hasard(1789);
    const parts = listeArbres.map(() => tirage());
    let debut = 0;
    for (const { part, cote, vues } of ESSENCES) {
      const fin = debut + part;
      const liste = listeArbres.filter((_, i) => parts[i] >= debut && parts[i] < fin);
      if (liste.length) planter(liste, panneauxCroises(...vues), matArbre, (t) => [cote * t * (0.9 + rnd() * 0.25), cote * t * (0.9 + rnd() * 0.25)]);
      debut = fin;
    }
  } else if (listeArbres.length) {
    const troncs = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.16, 0.3, 1, 7), new THREE.MeshLambertMaterial({ color: 0x4f4133 }), listeArbres.length);
    const houppiers = new THREE.InstancedMesh(feuillage(2, 1.7), new THREE.MeshLambertMaterial({ color: 0xffffff, vertexColors: true }), listeArbres.length);
    // Second volume, décalé : la silhouette n'est plus une boule.
    const branches = new THREE.InstancedMesh(feuillage(2, 4.2), new THREE.MeshLambertMaterial({ color: 0xffffff, vertexColors: true }), listeArbres.length);
    const decale = new THREE.Vector3();
    listeArbres.forEach(([x, z, t], i) => {
      const hTronc = 2.6 * t;
      q.setFromAxisAngle(axeY, rnd() * Math.PI * 2);
      matrice.compose(new THREE.Vector3(x, hTronc / 2, z), q, new THREE.Vector3(t, hTronc, t));
      troncs.setMatrixAt(i, matrice);
      matrice.compose(new THREE.Vector3(x, hTronc + 2.2 * t, z), q, new THREE.Vector3(2.6 * t, 3.1 * t, 2.6 * t));
      houppiers.setMatrixAt(i, matrice);
      houppiers.setColorAt(i, couleur.setHSL(0.25 + rnd() * 0.07, 0.34 + rnd() * 0.14, 0.17 + rnd() * 0.09));
      const angle = rnd() * Math.PI * 2;
      decale.set(x + Math.cos(angle) * 1.3 * t, hTronc + (1.1 + rnd() * 1.6) * t, z + Math.sin(angle) * 1.3 * t);
      const e = (1.5 + rnd() * 0.7) * t;
      matrice.compose(decale, q, new THREE.Vector3(e, e * 0.9, e));
      branches.setMatrixAt(i, matrice);
      branches.setColorAt(i, couleur.offsetHSL(0, 0, (rnd() - 0.5) * 0.05));
    });
    houppiers.castShadow = ombres;
    troncs.castShadow = ombres;
    groupe.add(troncs, houppiers, branches);
  }

  const listeBuissons = garder(buissons);
  if (photoArbre && listeBuissons.length) {
    planter(listeBuissons, panneauxCroises(...HAIE), matHaie, (t) => [4 * t, 3.9 * t]);
  } else if (listeBuissons.length) {
    const haie = new THREE.InstancedMesh(feuillage(2, 2.9), new THREE.MeshLambertMaterial({ color: 0xffffff, vertexColors: true }), listeBuissons.length);
    listeBuissons.forEach(([x, z, t], i) => {
      q.setFromAxisAngle(axeY, rnd() * Math.PI * 2);
      matrice.compose(new THREE.Vector3(x, 0.9 * t, z), q, new THREE.Vector3(1.7 * t, 1.5 * t, 1.7 * t));
      haie.setMatrixAt(i, matrice);
      haie.setColorAt(i, couleur.setHSL(0.26 + rnd() * 0.05, 0.4 + rnd() * 0.1, 0.17 + rnd() * 0.07));
    });
    haie.castShadow = ombres;
    groupe.add(haie);
  }

  // Protections du pourtour. Leur implantation suit une règle (aucun relevé
  // du site) : piles de pneus devant les barrières à l'extérieur des virages,
  // grillage sur poteaux derrière toutes les barrières.
  const bord = (i, d) => [piste.x[i] - piste.tz[i] * d, piste.z[i] + piste.tx[i] * d];
  const piles = []; // [x, z, teinte]
  const poteaux = [];
  const panneaux = { pos: [], uv: [], idx: [] };
  const HAUT_GRILLE = 2.1;
  for (let c = 0; c < 2; c++) {
    const cote = c === 0 ? 1 : -1;
    const ecart = piste.barriere[c];
    let parcouru = 0;
    for (let i = 0; i < piste.n; i++) {
      const j = (i + 1) % piste.n;
      if (!(ecart[i] < Infinity)) continue;
      // Virage proche, et barrière du côté extérieur (celui où l'on sort).
      let serre = 0;
      for (let k = -12; k <= 6; k++) serre = Math.max(serre, -cote * piste.courbure[(i + k + piste.n) % piste.n]);
      if (serre > 0.022) {
        // Une pile tous les 60 cm environ : elles se touchent.
        for (const part of i % 3 === 0 ? [0, 0.6] : i % 3 === 1 ? [0.2, 0.8] : [0.4]) {
          const p0 = bord(i, cote * (ecart[i] - 0.36));
          const p1 = ecart[j] < Infinity ? bord(j, cote * (ecart[j] - 0.36)) : p0;
          piles.push([p0[0] + (p1[0] - p0[0]) * part, p0[1] + (p1[1] - p0[1]) * part, (i * 2 + (part > 0.45 ? 1 : 0)) % 7]);
        }
      }
      if (i % 3 === 0) poteaux.push(bord(i, cote * (ecart[i] + 0.75)));
      if (ecart[j] < Infinity) {
        const a = bord(i, cote * (ecart[i] + 0.75));
        const b = bord(j, cote * (ecart[j] + 0.75));
        const base = panneaux.pos.length / 3;
        panneaux.pos.push(a[0], 0, a[1], a[0], HAUT_GRILLE, a[1], b[0], 0, b[1], b[0], HAUT_GRILLE, b[1]);
        const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
        panneaux.uv.push(parcouru / 0.16, 0, parcouru / 0.16, HAUT_GRILLE / 0.16, (parcouru + l) / 0.16, 0, (parcouru + l) / 0.16, HAUT_GRILLE / 0.16);
        panneaux.idx.push(base, base + 1, base + 2, base + 1, base + 3, base + 2);
        parcouru += l;
      }
    }
  }
  const listePiles = garder(piles);
  if (listePiles.length) {
    const pneus = new THREE.InstancedMesh(pileDePneus(densite < 1 ? 8 : 12), new THREE.MeshStandardMaterial({ map: texturePile(), roughness: 0.88 }), listePiles.length);
    listePiles.forEach(([x, z, teinte], i) => {
      q.setFromAxisAngle(axeY, rnd() * Math.PI * 2);
      matrice.compose(new THREE.Vector3(x, 0, z), q, new THREE.Vector3(1, 0.98 + rnd() * 0.06, 1));
      pneus.setMatrixAt(i, matrice);
      // Quelques piles peintes en blanc ou en rouge, les autres en gomme noire.
      pneus.setColorAt(i, couleur.set(teinte === 0 ? 0xd9d7d0 : teinte === 3 ? 0xa83a32 : 0x37373a).offsetHSL(0, 0, (rnd() - 0.5) * 0.03));
    });
    // Pas d'ombre portée : elles sont au pied des barrières, qui en font déjà une.
    pneus.receiveShadow = ombres;
    pneus.name = "pneus-protection";
    groupe.add(pneus);
  }
  if (poteaux.length) {
    const fut = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.035, 0.035, HAUT_GRILLE + 0.1, 6), new THREE.MeshStandardMaterial({ color: 0x7d858b, roughness: 0.5, metalness: 0.7 }), poteaux.length);
    poteaux.forEach(([x, z], i) => {
      matrice.makeTranslation(x, (HAUT_GRILLE + 0.1) / 2, z);
      fut.setMatrixAt(i, matrice);
    });
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(panneaux.pos, 3));
    geo.setAttribute("uv", new THREE.Float32BufferAttribute(panneaux.uv, 2));
    geo.setIndex(panneaux.idx);
    geo.computeVertexNormals();
    const grille = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ map: textures.grillage, transparent: true, side: THREE.DoubleSide, forceSinglePass: true, depthWrite: false }));
    grille.name = "grillage";
    groupe.add(fut, grille);
  }

  // Horizon : ligne de bocage lointaine, au-delà du brouillard de distance.
  {
    const geo = new THREE.CylinderGeometry(820, 820, 60, 48, 1, true);
    textures.lointain.repeat.set(4, 1);
    const horizon = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: textures.lointain, transparent: true, side: THREE.BackSide, fog: false, depthWrite: false }));
    horizon.position.y = 24;
    horizon.renderOrder = -1;
    horizon.name = "horizon";
    groupe.add(horizon);
  }

  // Portique de départ, au-dessus de la ligne. Il portera les feux de course.
  const portique = construirePortique(piste.demiLargeur[0] + 1.2, ombres);
  portique.position.set(piste.x[0], 0, piste.z[0]);
  portique.rotation.y = -Math.atan2(piste.tz[0], piste.tx[0]);
  portique.name = "portique";
  groupe.add(portique);

  return { groupe, nombreArbres: listeArbres.length, nombreBuissons: listeBuissons.length, nombrePiles: listePiles.length, nombrePoteaux: poteaux.length };
}
