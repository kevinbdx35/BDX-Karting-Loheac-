// Modèle 3D du kart Découverte (kart de location à pare-chocs enveloppants),
// construit à partir de formes simples : aucun fichier à charger.
//
// Repère du modèle : x vers l'avant, y vers le haut, z vers la droite,
// origine au sol sous le centre de gravité.
//
// Contrat commun à tous les modèles de kart (voir construireModele) :
//   groupe          à placer dans la scène
//   volant          groupe à faire tourner autour de son axe z
//   pivotsAvant     deux groupes à orienter selon le braquage (rotation.y)
//   roues           quatre maillages à faire tourner (rotation.z)
//   ecran           { canvas, ctx, texture } : tableau de bord
//   vueExterieure   objets à masquer en vue cockpit (casque, buste)
//   mains, epaules  pour tendre les bras du pilote vers le volant

import * as THREE from "three";
import { mergeGeometries, mergeVertices } from "three/addons/utils/BufferGeometryUtils.js";
import { materiauxKart } from "../render/materiaux.js";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";

const boite = (l, h, p, mat) => new THREE.Mesh(new THREE.BoxGeometry(l, h, p), mat);
// Pièce moulée (carrosserie, pare-chocs, siège) : arêtes arrondies.
const moulee = (l, h, p, rayon, mat) => new THREE.Mesh(new RoundedBoxGeometry(l, h, p, 2, rayon), mat);

// Réunit en un seul maillage par matériau les pièces fixes posées directement
// dans `parent` : le kart est dessiné deux fois par image (rendu et ombres),
// chaque pièce séparée coûte donc deux appels de dessin. Les pièces animées
// ou masquables (`garder`) et les sous-groupes ne sont pas touchés.
function fusionner(parent, garder = []) {
  const parMateriau = new Map();
  for (const o of [...parent.children]) {
    if (!o.isMesh || garder.includes(o) || Array.isArray(o.material)) continue;
    o.updateMatrix();
    const g = (o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone()).applyMatrix4(o.matrix);
    // Sans texture, les coordonnées de texture ne servent pas ; les retirer
    // rend toutes les pièces compatibles entre elles.
    if (!o.material.map && !o.material.normalMap) g.deleteAttribute("uv");
    if (!parMateriau.has(o.material)) parMateriau.set(o.material, []);
    parMateriau.get(o.material).push(g);
    parent.remove(o);
    o.geometry.dispose();
  }
  for (const [materiau, geometries] of parMateriau) {
    const bloc = new THREE.Mesh(mergeGeometries(geometries), materiau);
    geometries.forEach((g) => g.dispose());
    parent.add(bloc);
  }
}

// Pièce moulée profilée : `profil(t, x, y, z)` déplace chaque sommet, t allant
// de 0 (arrière) à 1 (avant) le long de la pièce.
function profilee(l, h, p, rayon, mat, profil) {
  // Sommets soudés avant le calcul des normales : surface lisse, sans facettes.
  const brut = new RoundedBoxGeometry(l, h, p, 3, rayon);
  brut.deleteAttribute("normal");
  brut.deleteAttribute("uv");
  const g = mergeVertices(brut, 1e-5);
  const pos = g.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    profil(v.x / l + 0.5, v);
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  return new THREE.Mesh(g, mat);
}

// Membre galbé entre deux points : rayon différent à chaque bout.
function fuseau(a, b, rayonA, rayonB, mat) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rayonB, rayonA, 1, 12), mat);
  tendre(m, a, b);
  return m;
}

// Volume souple tendu sur une suite d'anneaux [centre, demi-hauteur,
// demi-épaisseur], aux deux bouts arrondis : doigts, pouce, dos de la main.
function balayage(anneaux, secteurs = 12) {
  const centres = new THREE.CatmullRomCurve3(anneaux.map(([c]) => c));
  const n = anneaux.length - 1;
  const pas = n * 3;
  const pos = [];
  const uv = [];
  const idx = [];
  const t3 = new THREE.Vector3();
  const u = new THREE.Vector3();
  const v = new THREE.Vector3();
  const c = new THREE.Vector3();
  const anneau = (t, retrait, avance, longueur) => {
    const k = Math.min(n - 1, Math.floor(t * n));
    const f = t * n - k;
    const ha = THREE.MathUtils.lerp(anneaux[k][1], anneaux[k + 1][1], f);
    const ep = THREE.MathUtils.lerp(anneaux[k][2], anneaux[k + 1][2], f);
    centres.getPoint(t, c);
    centres.getTangent(t, t3);
    // Le grand axe reste proche de la verticale du volant.
    u.set(0, 1, 0).addScaledVector(t3, -t3.y).normalize();
    v.crossVectors(t3, u);
    c.addScaledVector(t3, avance * ep);
    for (let s = 0; s <= secteurs; s++) {
      const a = (s / secteurs) * Math.PI * 2;
      pos.push(...["x", "y", "z"].map((e) => c[e] + (u[e] * Math.cos(a) * ha + v[e] * Math.sin(a) * ep) * retrait));
      uv.push((s / secteurs) * 2, longueur / 0.05);
    }
  };
  const total = centres.getLength();
  const tranches = [];
  for (const a of [0.02, 0.5, 0.85]) tranches.push([0, a, -Math.sqrt(1 - a * a)]);
  for (let i = 0; i <= pas; i++) tranches.push([i / pas, 1, 0]);
  for (const a of [0.85, 0.5, 0.02]) tranches.push([1, a, Math.sqrt(1 - a * a)]);
  tranches.forEach(([t, retrait, avance]) => anneau(t, retrait, avance, t * total + avance * 0.01));
  for (let i = 0; i < tranches.length - 1; i++) {
    for (let s = 0; s < secteurs; s++) {
      const a = i * (secteurs + 1) + s;
      const b = a + secteurs + 1;
      idx.push(a, a + 1, b, a + 1, b + 1, b);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

// Cylindre tendu entre deux points (tubes du châssis, membres du pilote).
function tube(a, b, rayon, mat) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rayon, rayon, 1, 10), mat);
  tendre(m, a, b);
  return m;
}
const AXE_Y = new THREE.Vector3(0, 1, 0);
const tmp = new THREE.Vector3();
export function tendre(maillage, a, b) {
  tmp.subVectors(b, a);
  const l = tmp.length();
  maillage.position.copy(a).addScaledVector(tmp, 0.5);
  maillage.scale.set(1, l, 1);
  maillage.quaternion.setFromUnitVectors(AXE_Y, tmp.normalize());
}

export function construireModele(cfg, { ombres = true } = {}) {
  const groupe = new THREE.Group();
  groupe.name = `kart-${cfg.id}`;
  const a = cfg.chassis.avantCG;
  const b = cfg.chassis.empattement - a;

  const M = materiauxKart();
  const matCoque = M.carrosserie;
  const matNoir = M.plastique;
  const matAcier = M.acier;
  const matPneu = M.pneu;
  const matJante = M.jante;
  const matCombi = M.combinaison;
  const matMoteur = M.moteur;
  const matEchappement = M.echappement;
  const matGant = M.gant;
  const matCasque = M.casque;

  // Ombre de contact : tache sombre et floue sous le châssis, qui ancre le
  // kart au sol (l'ombre du soleil seule le laisse flotter). Le dégradé est
  // porté par les sommets d'un disque étiré : ni texture ni calcul par image.
  {
    const anneaux = [[0, 0.64], [0.6, 0.52], [0.8, 0.22], [1, 0]]; // [rayon, opacité]
    const secteurs = 28;
    const positions = [];
    const couleurs = [];
    const indices = [];
    const demiL = (cfg.chassis.longueur * 1.42) / 2;
    const demiP = (cfg.chassis.largeur * 1.5) / 2;
    anneaux.forEach(([rayon, opacite]) => {
      for (let k = 0; k < secteurs; k++) {
        const angle = (k / secteurs) * Math.PI * 2;
        positions.push(Math.cos(angle) * rayon * demiL, 0, Math.sin(angle) * rayon * demiP);
        couleurs.push(0, 0, 0, opacite);
      }
    });
    for (let r = 0; r < anneaux.length - 1; r++) {
      for (let k = 0; k < secteurs; k++) {
        const i0 = r * secteurs + k;
        const i1 = r * secteurs + ((k + 1) % secteurs);
        indices.push(i0, i0 + secteurs, i1, i1, i0 + secteurs, i1 + secteurs);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute("color", new THREE.Float32BufferAttribute(couleurs, 4));
    geo.setIndex(indices);
    const ombre = new THREE.Mesh(
      geo,
      new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, polygonOffset: true, polygonOffsetFactor: -8, polygonOffsetUnits: -8 }),
    );
    ombre.position.set((a - b) / 2 + 0.02, 0.012, 0);
    ombre.renderOrder = 2;
    ombre.name = "ombre-contact";
    groupe.add(ombre);
  }

  const chassis = new THREE.Group();
  groupe.add(chassis);
  const poser = (maillage, x, y, z) => {
    maillage.position.set(x, y, z);
    chassis.add(maillage);
    return maillage;
  };

  // Châssis tubulaire : longerons, traverses, plancher.
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  for (const cote of [-1, 1]) chassis.add(tube(V(-0.67, 0.075, cote * 0.27), V(0.83, 0.075, cote * 0.27), 0.017, matAcier));
  for (const x of [-0.12, 0.52, 0.83]) chassis.add(tube(V(x, 0.075, -0.27), V(x, 0.075, 0.27), 0.015, matAcier));
  poser(boite(0.95, 0.012, 0.5, matNoir), 0.22, 0.062, 0);
  // Train avant : traverse, axes de pivot, biellettes de direction, pédales.
  chassis.add(tube(V(a - 0.02, 0.1, -0.44), V(a - 0.02, 0.1, 0.44), 0.016, matAcier));
  for (const cote of [-1, 1]) {
    chassis.add(tube(V(a, 0.06, cote * 0.445), V(a, 0.2, cote * 0.445), 0.014, matAcier));
    chassis.add(tube(V(a - 0.06, 0.1, 0), V(a - 0.09, 0.125, cote * 0.43), 0.007, matAcier));
    chassis.add(tube(V(0.8, 0.075, cote * 0.2), V(0.755, 0.2, cote * 0.2), 0.008, matAcier));
    const pedale = poser(moulee(0.012, 0.09, 0.06, 0.005, matNoir), 0.75, 0.2, cote * 0.2);
    pedale.rotation.z = -0.35;
    // Haubans du siège, du haut du dossier aux paliers de l'arbre arrière.
    chassis.add(tube(V(-0.63, 0.44, cote * 0.18), V(-b, 0.16, cote * 0.3), 0.009, matAcier));
  }
  // Pare-chocs enveloppant d'un seul tenant, comme sur un kart de location,
  // et ses pattes de fixation au châssis.
  {
    const xAv = a + 0.42;
    const xAr = -b - 0.32;
    const demi = 0.68;
    const r = 0.17;
    const points = [];
    for (const [cx, cz, depart] of [[xAv - r, demi - r, 0], [xAr + r, demi - r, 1], [xAr + r, -demi + r, 2], [xAv - r, -demi + r, 3]]) {
      for (let k = 0; k <= 4; k++) {
        const angle = (depart + k / 4) * (Math.PI / 2);
        points.push(V(cx + r * Math.cos(angle), 0.135, cz + r * Math.sin(angle)));
      }
    }
    const courbe = new THREE.CatmullRomCurve3(points, true, "catmullrom", 0.1);
    // Ceinture de protection des karts de location : une large bande plate,
    // pas un tube rond. Le tube est étiré en hauteur.
    const ceinture = new THREE.TubeGeometry(courbe, 88, 0.046, 10, true);
    ceinture.translate(0, -0.135, 0).scale(1, 2.15, 1).translate(0, 0.142, 0);
    ceinture.computeVertexNormals();
    chassis.add(new THREE.Mesh(ceinture, M.ceinture));
    // Inserts de couleur dans la ceinture, à l'avant et sur les flancs.
    for (const z of [-0.4, -0.16, 0.16, 0.4]) {
      const insert = poser(moulee(0.014, 0.05, 0.15, 0.006, matCoque), xAv + 0.04, 0.125, z);
      insert.rotation.x = Math.sign(z) * 0.32;
    }
    for (const cote of [-1, 1]) for (const x of [0.55, -0.1, -0.62]) poser(moulee(0.26, 0.045, 0.014, 0.006, matCoque), x, 0.15, cote * (demi + 0.04));
    for (const cote of [-1, 1]) {
      chassis.add(tube(V(0.83, 0.075, cote * 0.27), V(xAv - 0.03, 0.13, cote * 0.3), 0.012, matAcier));
      chassis.add(tube(V(-0.67, 0.075, cote * 0.27), V(xAr + 0.03, 0.135, cote * 0.3), 0.012, matAcier));
      chassis.add(tube(V(0.1, 0.075, cote * 0.27), V(0.1, 0.13, cote * (demi - 0.03)), 0.012, matAcier));
      // Ponton latéral profilé : plus étroit et plus bas aux deux bouts.
      const ponton = profilee(0.82, 0.14, 0.23, 0.055, matCoque, (t, v) => {
        const bout = Math.pow(Math.abs(2 * t - 1), 2.4);
        v.z *= 1 - 0.45 * bout;
        v.y = v.y * (1 - 0.35 * bout) - 0.02 * bout;
      });
      poser(ponton, 0.05, 0.145, cote * 0.53);
      // Liseré blanc sur le dessus du ponton.
      poser(moulee(0.46, 0.012, 0.085, 0.005, matCasque), 0.05, 0.212, cote * 0.53);
    }
  }
  // Carénage avant profilé (il s'affine et plonge vers l'avant) et plaque de
  // direction, avec sa plaque de numéro.
  const nez = poser(
    profilee(0.31, 0.15, 0.64, 0.06, matCoque, (t, v) => {
      v.z *= 1 - 0.38 * t * t;
      v.y = v.y * (1 - 0.3 * t) - 0.035 * t * t;
    }),
    a + 0.285,
    0.16,
    0,
  );
  nez.rotation.z = 0.12;
  // Carénage de direction : coque galbée, plus étroite en haut, dont les
  // flancs reviennent vers le pilote.
  // `creux` donne le galbe : position en x d'un point (y, z) de la coque.
  const H = 0.3;
  const P = 0.33;
  const creux = (y, z) => -1.7 * z * z - 0.045 * Math.pow(Math.max(0, y / H + 0.5), 4);
  const ancrePlaque = V(0.475, 0.4, 0);
  const axeZ = V(0, 0, 1);
  const surPlaque = (maillage, x, y, z) => {
    maillage.position.set(creux(y, z) + x, y, z).applyAxisAngle(axeZ, 0.5).add(ancrePlaque);
    maillage.rotation.z += 0.5;
    chassis.add(maillage);
    return maillage;
  };
  {
    const brut = new THREE.BoxGeometry(0.016, H, P, 1, 14, 16);
    brut.deleteAttribute("normal");
    brut.deleteAttribute("uv");
    const g = mergeVertices(brut, 1e-5);
    const pos = g.attributes.position;
    for (let k = 0; k < pos.count; k++) {
      const ny = pos.getY(k) / (H / 2);
      const nz = pos.getZ(k) / (P / 2);
      // Coins arrondis, puis côtés resserrés vers le haut, puis galbe.
      const y = pos.getY(k) * (1 - 0.1 * Math.pow(Math.abs(nz), 6));
      const z = pos.getZ(k) * (1 - 0.1 * Math.pow(Math.abs(ny), 6)) * (0.94 - 0.14 * ny);
      pos.setXYZ(k, pos.getX(k) + creux(y, z), y, z);
    }
    g.computeVertexNormals();
    const coque = new THREE.Mesh(g, matCoque);
    coque.position.copy(ancrePlaque);
    coque.rotation.z = 0.5;
    chassis.add(coque);
  }
  // Côté pilote : raidisseur noir, vis et pattes qui tiennent le carénage.
  surPlaque(moulee(0.012, 0.022, 0.2, 0.005, matNoir), -0.018, -0.07, 0);
  for (const cote of [-1, 1]) {
    for (const [y, z] of [[0.06, 0.085], [-0.07, 0.085]]) {
      const vis = new THREE.Mesh(new THREE.CylinderGeometry(0.0075, 0.0075, 0.008, 6), matAcier);
      vis.rotation.z = Math.PI / 2;
      surPlaque(vis, -0.01, y, cote * z);
    }
    chassis.add(tube(V(0.485, 0.315, cote * 0.085), V(0.53, 0.08, cote * 0.16), 0.008, matAcier));
  }
  // Câble de gaz (à droite) et commande de frein (à gauche), le long du plancher.
  for (const [cote, rayon] of [[1, 0.0045], [-1, 0.006]]) {
    const trajet = new THREE.CatmullRomCurve3([V(0.74, 0.15, cote * 0.2), V(0.6, 0.09, cote * 0.235), V(0.3, 0.085, cote * 0.245), V(-0.05, 0.09, cote * 0.25), V(-0.3, 0.13, cote * 0.27)]);
    chassis.add(new THREE.Mesh(new THREE.TubeGeometry(trajet, 24, rayon, 6), cote > 0 ? matNoir : matAcier));
  }
  // Numéro de course : choisi pour le jeu, sans rapport avec un kart réel.
  const toileNumero = document.createElement("canvas");
  toileNumero.width = 128;
  toileNumero.height = 96;
  const dessin = toileNumero.getContext("2d");
  dessin.fillStyle = "#1b1d21";
  dessin.fillRect(0, 0, 128, 96);
  dessin.fillStyle = "#f4f4f0";
  dessin.font = "bold 76px system-ui, sans-serif";
  dessin.textAlign = "center";
  dessin.textBaseline = "middle";
  dessin.fillText("35", 64, 52);
  const textureNumero = new THREE.CanvasTexture(toileNumero);
  textureNumero.colorSpace = THREE.SRGBColorSpace;
  // La plaque épouse le galbe du carénage.
  const geoNumero = new THREE.PlaneGeometry(0.19, 0.143, 12, 6).rotateY(Math.PI / 2);
  const posNumero = geoNumero.attributes.position;
  for (let k = 0; k < posNumero.count; k++) posNumero.setX(k, creux(posNumero.getY(k) + 0.015, posNumero.getZ(k)) - creux(0.015, 0) + 0.011);
  geoNumero.computeVertexNormals();
  surPlaque(new THREE.Mesh(geoNumero, new THREE.MeshStandardMaterial({ map: textureNumero, roughness: 0.5 })), 0, 0.015, 0);

  // Réservoir blanc translucide des karts de location, entre les jambes, avec
  // son bouchon.
  poser(moulee(0.24, 0.17, 0.17, 0.05, matCasque), 0.33, 0.17, 0);
  poser(new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.02, 14), matNoir), 0.33, 0.265, 0);

  // Siège, moteur, réservoir.
  poser(moulee(0.42, 0.05, 0.4, 0.02, matNoir), -0.3, 0.11, 0);
  const dossier = poser(moulee(0.05, 0.48, 0.4, 0.022, matNoir), -0.56, 0.32, 0);
  dossier.rotation.z = 0.32;
  for (const cote of [-1, 1]) poser(moulee(0.42, 0.21, 0.035, 0.016, matNoir), -0.32, 0.2, cote * 0.2);
  // Moteur 4 temps de location, à droite du siège : carter, cylindre à
  // ailettes, culasse, filtre à air, réservoir, lanceur. Formes génériques,
  // sans reproduire un modèle précis.
  const cylindre = (rayon, longueur, mat, segments = 14) => new THREE.Mesh(new THREE.CylinderGeometry(rayon, rayon, longueur, segments), mat);
  poser(boite(0.26, 0.13, 0.17, matMoteur), -0.3, 0.155, 0.38);
  poser(boite(0.13, 0.11, 0.13, matMoteur), -0.27, 0.27, 0.38);
  for (let k = 0; k < 5; k++) poser(boite(0.17, 0.008, 0.17, matAcier), -0.27, 0.228 + k * 0.021, 0.38);
  poser(boite(0.15, 0.035, 0.15, matMoteur), -0.27, 0.338, 0.38);
  poser(boite(0.1, 0.09, 0.12, matNoir), -0.16, 0.29, 0.38); // filtre à air
  const reservoir = poser(cylindre(0.062, 0.2, matNoir), -0.34, 0.425, 0.38);
  reservoir.rotation.z = Math.PI / 2;
  poser(cylindre(0.014, 0.02, matCoque, 10), -0.34, 0.492, 0.38); // bouchon
  const lanceur = poser(cylindre(0.07, 0.035, matNoir, 16), -0.3, 0.165, 0.482);
  lanceur.rotation.x = Math.PI / 2;
  // Échappement : coude vers l'arrière, pot, sortie.
  chassis.add(tube(new THREE.Vector3(-0.34, 0.27, 0.38), new THREE.Vector3(-0.52, 0.3, 0.36), 0.014, matEchappement));
  const pot = poser(cylindre(0.042, 0.2, matEchappement), -0.6, 0.3, 0.36);
  pot.rotation.z = Math.PI / 2 - 0.08;
  chassis.add(tube(new THREE.Vector3(-0.69, 0.293, 0.36), new THREE.Vector3(-0.76, 0.287, 0.36), 0.013, matEchappement));
  // Transmission : carter de chaîne entre le moteur et l'arbre, couronne,
  // disque de frein et paliers sur l'arbre arrière.
  const carter = poser(boite(0.24, 0.1, 0.03, matNoir), -0.37, 0.15, 0.285);
  carter.rotation.z = 0.06;
  for (const [z, rayon, epaisseur, mat] of [[0.285, 0.085, 0.008, matAcier], [-0.2, 0.075, 0.006, matAcier], [0.45, 0.03, 0.04, matMoteur], [-0.45, 0.03, 0.04, matMoteur], [-0.2, 0.03, 0.03, matMoteur]]) {
    const disque = poser(cylindre(rayon, epaisseur, mat, 18), -b, 0.14, z);
    disque.rotation.x = Math.PI / 2;
  }
  poser(boite(0.06, 0.05, 0.035, matCoque), -b - 0.055, 0.17, -0.2); // étrier de frein
  poser(tube(new THREE.Vector3(-b, 0.14, -0.6), new THREE.Vector3(-b, 0.14, 0.6), 0.02, matAcier), 0, 0, 0).position.set(-b, 0.14, 0);

  // Roues. La géométrie est couchée : l'axe de rotation est z.
  const roues = [];
  const pivotsAvant = [];
  // Pneu à épaules arrondies, jante creuse avec moyeu, trois écrous qui
  // rendent la rotation lisible. Un maillage par matériau.
  const roue = (rayon, largeur, cote) => {
    const g = new THREE.Group();
    const R = rayon;
    const w = largeur;
    const tour = (profil, mat, segments) => {
      const geo = new THREE.LatheGeometry(profil.map(([r, y]) => new THREE.Vector2(r, y)), segments);
      geo.rotateX(Math.PI / 2);
      return new THREE.Mesh(geo, mat);
    };
    const pneu = tour([[0.6 * R, -0.5 * w], [0.86 * R, -0.5 * w], [0.96 * R, -0.43 * w], [R, -0.3 * w], [R, 0.3 * w], [0.96 * R, 0.43 * w], [0.86 * R, 0.5 * w], [0.6 * R, 0.5 * w]], matPneu, 22);
    const jante = tour([[0.6 * R, -0.5 * w], [0.62 * R, 0.52 * w], [0.54 * R, 0.5 * w], [0.5 * R, 0.2 * w], [0.2 * R, 0.16 * w], [0.2 * R, 0.3 * w], [0.001, 0.3 * w]], matJante, 18);
    const ecrous = [];
    for (let k = 0; k < 3; k++) {
      const angle = (k / 3) * Math.PI * 2;
      const e = new THREE.CylinderGeometry(0.07 * R, 0.07 * R, 0.05 * w, 6);
      e.rotateX(Math.PI / 2);
      e.translate(Math.cos(angle) * 0.36 * R, Math.sin(angle) * 0.36 * R, 0.19 * w);
      ecrous.push(e);
    }
    const interieur = new THREE.Group();
    interieur.add(pneu, jante, new THREE.Mesh(mergeGeometries(ecrous), matNoir));
    // La face creuse de la jante regarde vers l'extérieur du kart.
    if (cote < 0) interieur.rotation.y = Math.PI;
    g.add(interieur);
    g.traverse((o) => (o.castShadow = ombres));
    return g;
  };
  const voieAv = cfg.chassis.voie * 0.88;
  for (const cote of [-1, 1]) {
    const pivot = new THREE.Group();
    pivot.position.set(a, 0.125, (cote * voieAv) / 2);
    const r = roue(0.125, 0.13, cote);
    pivot.add(r);
    chassis.add(pivot);
    pivotsAvant.push(pivot);
    roues.push(r);
  }
  for (const cote of [-1, 1]) {
    const r = roue(0.14, 0.2, cote);
    r.position.set(-b, 0.14, (cote * cfg.chassis.voie) / 2);
    chassis.add(r);
    roues.push(r);
  }

  // Direction : colonne inclinée, volant, écran du tableau de bord.
  const centreVolant = new THREE.Vector3(0.2, 0.5, 0);
  const versPilote = new THREE.Vector3(-0.62, 0.78, 0).normalize();
  chassis.add(tube(new THREE.Vector3(a - 0.05, 0.1, 0), centreVolant, 0.014, matAcier));
  const supportVolant = new THREE.Group();
  supportVolant.position.copy(centreVolant);
  const haut = new THREE.Vector3(versPilote.y, -versPilote.x, 0); // vers le haut, dans le plan du volant
  supportVolant.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 0, 1), haut, versPilote));
  chassis.add(supportVolant);
  const volant = new THREE.Group();
  supportVolant.add(volant);
  // Volant de kart : jante épaisse à revêtement bicolore, platine métallique
  // en Y percée, écran au centre (il tourne avec le volant, comme en vrai).
  const arcJante = (debut, fin, mat) => {
    const arc = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.0215, 14, Math.max(6, Math.round((fin - debut) * 14)), fin - debut), mat);
    // Grain du cuir à la même échelle sur tous les arcs (motif de 3 cm).
    const uv = arc.geometry.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * (fin - debut) * 0.15) / 0.03, Math.round(uv.getY(i) * 14) * (5 / 14));
    arc.rotation.z = debut;
    volant.add(arc);
  };
  const T = Math.PI * 2;
  // Angles comptés depuis 3 h, dans le sens inverse des aiguilles.
  const rouges = [[0.105 * T, 0.165 * T], [0.335 * T, 0.395 * T], [0.58 * T, 0.92 * T]];
  let curseur = rouges[rouges.length - 1][1] - T;
  for (const [debut, fin] of rouges) {
    arcJante(curseur, debut, M.cuir);
    arcJante(debut, fin, M.grip);
    curseur = fin;
  }
  const contour = new THREE.Shape();
  [[-0.137, 0.03], [0.137, 0.03], [0.137, -0.012], [0.045, -0.05], [0.024, -0.137], [-0.024, -0.137], [-0.045, -0.05], [-0.137, -0.012]].forEach(([x, y], i) => (i ? contour.lineTo(x, y) : contour.moveTo(x, y)));
  for (const [x, y, r] of [[-0.09, 0.008, 0.013], [0.09, 0.008, 0.013], [0, -0.1, 0.011], [-0.05, -0.02, 0.007], [0.05, -0.02, 0.007]]) {
    const trou = new THREE.Path();
    trou.absarc(x, y, r, 0, T, true);
    contour.holes.push(trou);
  }
  const platine = new THREE.Mesh(new THREE.ExtrudeGeometry(contour, { depth: 0.005, bevelEnabled: false, curveSegments: 10 }), matAcier);
  platine.position.z = -0.006;
  volant.add(platine);
  const moyeu = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.04, 0.03, 20), matNoir);
  moyeu.rotation.x = Math.PI / 2;
  moyeu.position.z = -0.022;
  volant.add(moyeu);
  for (const x of [-0.022, 0.022]) {
    const bouton = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.006, 12), M.jante);
    bouton.rotation.x = Math.PI / 2;
    bouton.position.set(x, -0.03, 0.003);
    volant.add(bouton);
  }

  // Tableau de bord : écran fixé au centre du volant.
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 128;
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const boitier = moulee(0.156, 0.094, 0.03, 0.012, matNoir);
  boitier.position.set(0, 0.034, 0.012);
  volant.add(boitier);
  const dalle = new THREE.Mesh(new THREE.PlaneGeometry(0.132, 0.066), new THREE.MeshBasicMaterial({ map: texture, toneMapped: false }));
  dalle.position.set(0, 0.034, 0.0275);
  volant.add(dalle);

  // Pilote. Les mains suivent le volant ; les bras sont retendus à chaque image.
  const mains = [];
  const poignets = []; // où s'arrête l'avant-bras
  for (const cote of [-1, 1]) {
    // Gant refermé sur la jante. Repère : x vers l'extérieur du volant,
    // y vers le haut, z vers le pilote ; la jante passe à l'origine.
    const V3 = (x, y, z) => new THREE.Vector3(cote * x, y, z);
    const pieces = [];
    // Dos de la main : large et plat aux phalanges, rond au poignet.
    pieces.push(
      balayage([
        [V3(0.033, 0.002, 0.004), 0.038, 0.011],
        [V3(0.041, 0.001, 0.014), 0.044, 0.0165],
        [V3(0.046, -0.003, 0.03), 0.043, 0.0185],
        [V3(0.046, -0.011, 0.05), 0.038, 0.02],
        [V3(0.041, -0.021, 0.07), 0.031, 0.0225],
        [V3(0.035, -0.029, 0.088), 0.027, 0.024],
      ]),
    );
    // Quatre doigts enroulés par l'avant, du dos de la main au creux du
    // volant ; l'index et l'auriculaire sont plus courts et plus fins.
    for (const [y, r, portee] of [[0.0335, 0.0112, 222], [0.0115, 0.0118, 240], [-0.0105, 0.0115, 236], [-0.0315, 0.0101, 214]]) {
      const anneaux = [];
      for (let k = 0; k <= 9; k++) {
        const angle = THREE.MathUtils.degToRad(-38 + (portee + 38) * (k / 9));
        // Articulations légèrement marquées, bout affiné.
        const noeud = 1 + 0.07 * Math.cos((k / 9) * Math.PI * 6);
        const rayon = r * noeud * (1 - 0.14 * (k / 9));
        const d = 0.0215 + rayon * 0.92 + 0.006 * Math.pow(1 - k / 9, 2);
        anneaux.push([V3(Math.cos(angle) * d, y * (1 - 0.05 * (k / 9)) + 0.002, -Math.sin(angle) * d), rayon, rayon]);
      }
      pieces.push(balayage(anneaux));
    }
    // Pouce : il part de la paume et se pose sur la jante, côté pilote.
    pieces.push(
      balayage([
        [V3(0.036, -0.014, 0.05), 0.017, 0.016],
        [V3(0.025, 0.006, 0.045), 0.0165, 0.0155],
        [V3(0.013, 0.024, 0.0385), 0.0138, 0.013],
        [V3(0.002, 0.041, 0.035), 0.0136, 0.0125],
        [V3(-0.007, 0.055, 0.0325), 0.0118, 0.0105],
      ]),
    );
    const main = new THREE.Mesh(mergeGeometries(pieces), matGant);
    pieces.forEach((g) => g.dispose());
    const poignet = new THREE.Object3D();
    poignet.position.copy(V3(0.036, -0.028, 0.084));
    main.add(poignet);
    poignets.push(poignet);
    main.position.set(cote * 0.15, 0, 0);
    volant.add(main);
    mains.push(main);
  }
  // Bras en deux segments articulés au coude (épaule, coude, poignet) : vus
  // du siège, seuls les avant-bras entrent dans le champ, comme en vrai.
  const epaules = [new THREE.Vector3(-0.52, 0.57, -0.24), new THREE.Vector3(-0.52, 0.57, 0.24)];
  const membre = (rayonHaut, rayonBas) => {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(rayonHaut, rayonBas, 1, 12), matCombi);
    chassis.add(m);
    return m;
  };
  // CylinderGeometry(rayon du haut, rayon du bas) : le « haut » est du côté
  // du point d'arrivée (coude pour le bras, poignet pour l'avant-bras).
  const bras = mains.map(() => membre(0.034, 0.04));
  const avantBras = mains.map(() => membre(0.024, 0.033));
  // Manchette du gant, par-dessus la manche : évasée, avec un ourlet.
  const manchettes = mains.map(() => {
    const profil = [[0.03, -0.5], [0.0362, -0.5], [0.0372, -0.45], [0.0356, -0.38], [0.0345, 0], [0.0305, 0.22], [0.0288, 0.3], [0.0305, 0.38], [0.027, 0.5]];
    const m = new THREE.Mesh(new THREE.LatheGeometry(profil.map(([r, y]) => new THREE.Vector2(r, y)), 20), matGant);
    const grain = m.geometry.attributes.uv;
    for (let i = 0; i < grain.count; i++) grain.setXY(i, grain.getX(i) * 5, grain.getY(i) * 2);
    chassis.add(m);
    return m;
  });
  const coudes = mains.map(() => {
    const c = new THREE.Mesh(new THREE.SphereGeometry(0.037, 10, 8), matCombi);
    chassis.add(c);
    return c;
  });
  // Jambes : cuisses puis tibias jusqu'aux pédales.
  for (const cote of [-1, 1]) {
    const hanche = new THREE.Vector3(-0.32, 0.2, cote * 0.12);
    const genou = new THREE.Vector3(0.12, 0.34, cote * 0.23);
    const pied = new THREE.Vector3(0.62, 0.13, cote * 0.2);
    chassis.add(fuseau(hanche, genou, 0.075, 0.058, matCombi), fuseau(genou, pied, 0.055, 0.04, matCombi));
    const rotule = new THREE.Mesh(new THREE.SphereGeometry(0.058, 12, 8), matCombi);
    rotule.position.copy(genou);
    chassis.add(rotule);
    const chaussure = moulee(0.2, 0.075, 0.09, 0.03, M.botte);
    chaussure.position.set(0.665, 0.15, cote * 0.2);
    chaussure.rotation.z = 0.7;
    chassis.add(chaussure);
  }
  const buste = moulee(0.24, 0.5, 0.38, 0.1, matCombi);
  buste.position.set(-0.47, 0.44, 0);
  buste.rotation.z = 0.28;
  // Épaules et cou : le buste se raccorde aux bras et au casque.
  const hautDuCorps = new THREE.Group();
  for (const epaule of epaules) {
    const rond = new THREE.Mesh(new THREE.SphereGeometry(0.058, 12, 8), matCombi);
    rond.position.copy(epaule);
    hautDuCorps.add(rond);
  }
  const cou = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.07, 0.1, 12), matCombi);
  cou.position.set(-0.46, 0.7, 0);
  hautDuCorps.add(cou);
  // Casque intégral : calotte légèrement allongée, visière sombre, mentonnière.
  const casque = new THREE.Mesh(new THREE.SphereGeometry(0.135, 22, 16), matCasque);
  casque.scale.set(1.08, 1, 0.95);
  casque.position.set(-0.45, 0.83, 0);
  const matVisiere = M.visiere;
  // Bande de sphère tournée vers l'avant (+x correspond à phi = pi).
  const visiere = new THREE.Mesh(new THREE.SphereGeometry(0.138, 18, 6, Math.PI - 1.05, 2.1, 1.12, 0.5), matVisiere);
  visiere.scale.set(1.08, 1, 0.95);
  visiere.position.copy(casque.position);
  const menton = moulee(0.07, 0.06, 0.17, 0.028, matCasque);
  menton.position.set(-0.335, 0.755, 0);
  hautDuCorps.add(menton);
  chassis.add(buste, casque, visiere, hautDuCorps);

  fusionner(hautDuCorps);
  fusionner(chassis, [...bras, ...avantBras, ...manchettes, ...coudes, buste, casque, visiere]);
  fusionner(volant, [...mains, dalle]);

  chassis.traverse((o) => {
    if (o.isMesh) o.castShadow = ombres;
    // Dessiné avant le décor : ce que le kart cache n'est alors pas calculé.
    if (o.isMesh && !o.material.transparent) o.renderOrder = -2;
  });

  return {
    groupe,
    chassis,
    volant,
    pivotsAvant,
    roues,
    rayons: [0.125, 0.125, 0.14, 0.14],
    ecran: { canvas, ctx: canvas.getContext("2d"), texture },
    vueExterieure: [buste, casque, visiere, hautDuCorps],
    mains,
    poignets,
    manchettes,
    bras,
    avantBras,
    coudes,
    epaules,
    longueurBras: 0.76, // épaule au poignet, bras tendu
    // Angle du volant pour un radian de braquage des roues.
    demultiplication: 2.6,
  };
}
