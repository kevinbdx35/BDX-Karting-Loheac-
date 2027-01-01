// Décor du site : bâtiments (emprises OpenStreetMap), haies et arbres du
// bocage, portique de départ. Les hauteurs sont estimées.

import * as THREE from "three";
import { DIMENSIONS as D } from "./dimensions.js";
import { reechantillonner, dansPolygone } from "./track.js";
import { hasard } from "../render/textures.js";

export function construireDecor(piste, { ombres = true, densite = 1 } = {}) {
  const groupe = new THREE.Group();
  groupe.name = "decor";
  const site = piste.donnees.site;
  const rnd = hasard(56220);

  // Un emplacement est libre s'il n'est ni sur la piste ni trop près d'elle.
  const libre = (x, z, marge) => {
    const proche = piste.plusProche(x, z);
    return Math.sqrt(proche.d2) > piste.demiLargeur[proche.i] + marge && !piste.presAutrePiste(x, z);
  };

  // Bâtiments : emprise réelle, murs clairs et toit sombre.
  const murs = [0xd8d4c8, 0xc9cdd0, 0xe2ddd0, 0xb9bec2];
  const matToit = new THREE.MeshStandardMaterial({ color: 0x4c5560, roughness: 0.8 });
  site.batiments.forEach((b, k) => {
    const pts = b.points.slice(0, -1);
    if (pts.length < 3) return;
    const forme = new THREE.Shape(pts.map((p) => new THREE.Vector2(p[0], -p[1])));
    const hauteur = D.hauteurBatiment * (0.8 + ((k * 37) % 10) / 20);
    const g = new THREE.ExtrudeGeometry(forme, { depth: hauteur, bevelEnabled: false });
    g.rotateX(-Math.PI / 2);
    const m = new THREE.Mesh(g, [matToit, new THREE.MeshStandardMaterial({ color: murs[k % murs.length], roughness: 0.9 })]);
    m.castShadow = ombres;
    m.receiveShadow = ombres;
    groupe.add(m);
  });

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
  if (listeArbres.length) {
    const troncs = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.18, 0.28, 1, 6), new THREE.MeshLambertMaterial({ color: 0x5b4a3a }), listeArbres.length);
    const houppiers = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), new THREE.MeshLambertMaterial({ color: 0xffffff, flatShading: true }), listeArbres.length);
    listeArbres.forEach(([x, z, t], i) => {
      const hTronc = 2.6 * t;
      q.setFromAxisAngle(axeY, rnd() * Math.PI * 2);
      matrice.compose(new THREE.Vector3(x, hTronc / 2, z), q, new THREE.Vector3(t, hTronc, t));
      troncs.setMatrixAt(i, matrice);
      matrice.compose(new THREE.Vector3(x, hTronc + 2.2 * t, z), q, new THREE.Vector3(2.6 * t, 3.1 * t, 2.6 * t));
      houppiers.setMatrixAt(i, matrice);
      houppiers.setColorAt(i, couleur.setHSL(0.27 + rnd() * 0.05, 0.42 + rnd() * 0.12, 0.2 + rnd() * 0.09));
    });
    houppiers.castShadow = ombres;
    troncs.castShadow = ombres;
    groupe.add(troncs, houppiers);
  }

  const listeBuissons = garder(buissons);
  if (listeBuissons.length) {
    const haie = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), new THREE.MeshLambertMaterial({ color: 0xffffff, flatShading: true }), listeBuissons.length);
    listeBuissons.forEach(([x, z, t], i) => {
      q.setFromAxisAngle(axeY, rnd() * Math.PI * 2);
      matrice.compose(new THREE.Vector3(x, 0.9 * t, z), q, new THREE.Vector3(1.7 * t, 1.5 * t, 1.7 * t));
      haie.setMatrixAt(i, matrice);
      haie.setColorAt(i, couleur.setHSL(0.26 + rnd() * 0.05, 0.4 + rnd() * 0.1, 0.17 + rnd() * 0.07));
    });
    haie.castShadow = ombres;
    groupe.add(haie);
  }

  // Portique de départ, au-dessus de la ligne. Il portera les feux de course.
  const portique = new THREE.Group();
  const demi = piste.demiLargeur[0] + 1.2;
  const matAcier = new THREE.MeshStandardMaterial({ color: 0x2a2f36, roughness: 0.5, metalness: 0.6 });
  for (const cote of [-1, 1]) {
    const poteau = new THREE.Mesh(new THREE.BoxGeometry(0.25, 4.6, 0.25), matAcier);
    poteau.position.set(0, 2.3, cote * demi);
    poteau.castShadow = ombres;
    portique.add(poteau);
  }
  const traverse = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.55, demi * 2 + 0.25), matAcier);
  traverse.position.y = 4.55;
  traverse.castShadow = ombres;
  portique.add(traverse);
  const bandeau = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.4, demi * 1.5), new THREE.MeshStandardMaterial({ color: 0xff5b2e, roughness: 0.6 }));
  bandeau.position.set(-0.17, 4.55, 0);
  portique.add(bandeau);
  portique.position.set(piste.x[0], 0, piste.z[0]);
  portique.rotation.y = -Math.atan2(piste.tz[0], piste.tx[0]);
  portique.name = "portique";
  groupe.add(portique);

  return { groupe, nombreArbres: listeArbres.length, nombreBuissons: listeBuissons.length };
}
