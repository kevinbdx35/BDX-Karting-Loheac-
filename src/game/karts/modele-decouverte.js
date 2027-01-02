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
//   transmission    arbre, pignon, chaine : tournent avec les roues arrière
//   levier, biellettes, rotules : suivent le volant et les pivots avant
//   pieds           pédale, chaussure et jambe de chaque côté (frein, gaz)
//   ecran           { canvas, ctx, texture } : tableau de bord
//   vueExterieure   objets à masquer en vue cockpit (casque, buste)
//   mains, epaules  pour tendre les bras du pilote vers le volant

import * as THREE from "three";
import { mergeGeometries, mergeVertices } from "three/addons/utils/BufferGeometryUtils.js";
import { materiauxKart } from "../render/materiaux.js";
import { piecesMoteur } from "./moteur.js";
import { construireBuste, construireCasque, bouleCoude, bouleEpaule, galbeAvantBras, galbeBras } from "./pilote.js";
import { POIGNET, construireMain, construireManchette } from "./gant.js";
import { construireCarenage } from "./carenage.js";
import { construireChaussure } from "./chaussure.js";
import { construireSiege } from "./siege.js";
import { construireCentreVolant } from "./volant.js";
import { construireRoue } from "./roues.js";
import { construireCarrosserie } from "./carrosserie.js";
import { construireCeinture } from "./ceinture.js";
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

// Volume souple tendu sur une suite d'anneaux [centre, demi-hauteur,
// demi-épaisseur], aux deux bouts arrondis : les jambes. `fin` : part
// d'arrondi au dernier bout, 0 pour un ourlet coupé net.
function balayage(anneaux, secteurs = 12, fin = 1) {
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
  for (const a of [0.85, 0.5, 0.02]) tranches.push([1, a, Math.sqrt(1 - a * a) * fin]);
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
function tube(a, b, rayon, mat, pans = 10) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rayon, rayon, 1, pans), mat);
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
  matGant.vertexColors = true; // empiècements du gant (voir gant.js)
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
  // Train avant : traverse, axes de pivot, direction et pédales sont plus bas (pièces mobiles).
  chassis.add(tube(V(a - 0.02, 0.1, -0.435), V(a - 0.02, 0.1, 0.435), 0.016, matAcier));
  for (const cote of [-1, 1]) {
    chassis.add(tube(V(a, 0.06, cote * 0.445), V(a, 0.2, cote * 0.445), 0.014, matAcier, 22));
    // Haubans du siège, boulonnés au dossier par une platine. Le gauche rejoint
    // le palier de l'arbre ; le droit descend au longeron, entre la couronne et
    // le silencieux.
    // `appui` et `normale` : point et orientation de la coque du siège à cet endroit.
    const appui = V(-0.405, 0.383, cote * 0.198);
    const normale = V(-0.31, -0.26, cote * 0.915).normalize();
    const cotePlatine = V(0, 1, 0).cross(normale).normalize();
    const orientation = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(cotePlatine, normale.clone().cross(cotePlatine), normale));
    const sur = (d, dx = 0, dy = 0) => V(dx, dy, d).applyQuaternion(orientation).add(appui);
    const fixer = (geo, mat, ...ou) => {
      const m = new THREE.Mesh(geo, mat);
      m.quaternion.copy(orientation);
      m.position.copy(sur(...ou));
      chassis.add(m);
    };
    const rondelle = (r, e, n) => new THREE.CylinderGeometry(r, r, e, n).rotateX(Math.PI / 2);
    fixer(moulee(0.058, 0.044, 0.005, 0.002, matAcier).geometry, matAcier, 0.0115);
    // Entretoises en caoutchouc entre la coque et la platine, et leurs boulons.
    for (const dx of [-0.016, 0.016]) {
      fixer(rondelle(0.011, 0.014, 20), matNoir, 0.003, dx);
      fixer(rondelle(0.0055, 0.006, 6), matNoir, 0.0165, dx);
    }
    const bas = cote < 0 ? V(-b - 0.004, 0.171, cote * 0.44) : V(-0.56, 0.088, cote * 0.285);
    // Le tube gauche arrive presque de face, le droit de biais : chacun mord dans
    // sa platine sans atteindre la coque ni les boulons.
    chassis.add(tube(sur(cote < 0 ? 0.0098 : 0.02), bas, 0.009, matAcier, 14));
  }
  // Pare-chocs enveloppant d'un seul tenant, comme sur un kart de location,
  // et ses pattes de fixation au châssis.
  {
    const xAv = a + 0.42;
    const xAr = -b - 0.32;
    const demi = cfg.chassis.largeur / 2;
    const ceinture = construireCeinture({ avant: xAv + 0.046, arriere: xAr - 0.046, demi, rayon: 0.216, essieu: -b });
    chassis.add(new THREE.Mesh(ceinture.bande, M.ceinture));
    // Bandes de couleur, dans la gorge de la ceinture : avant et flancs.
    const { avant, droite, gauche } = ceinture.reperes;
    for (const [milieu, demiL, biais] of [[avant - 0.24, 0.17, -0.6], [avant + 0.24, 0.17, 0.6], ...[[droite, -0.6], [gauche, 0.6]].flatMap(([s, k]) => [-0.42, 0, 0.42].map((d) => [s + d, 0.13, k]))]) {
      chassis.add(new THREE.Mesh(ceinture.insert(milieu - demiL, milieu + demiL, biais), matCoque));
    }
    // Pièce posée sur la ceinture à la distance `s` du tour, axe vers l'extérieur,
    // à `retrait` de la face extérieure.
    const surCeinture = (geo, mat, s, y, retrait) => {
      const q = ceinture.situer(s);
      const m = new THREE.Mesh(geo, mat);
      m.position.set(q.x - q.nx * retrait, y, q.z - q.nz * retrait);
      m.rotation.y = -Math.atan2(q.nz, q.nx);
      chassis.add(m);
    };
    // Vis à rondelle cuvette, sur les deux méplats de la face.
    const HAUTEURS_VIS = [0.088, 0.199];
    const vis = (s) => {
      for (const y of HAUTEURS_VIS) {
        surCeinture(new THREE.CylinderGeometry(0.0085, 0.0115, 0.003, 16).rotateZ(-Math.PI / 2), matNoir, s, y, -0.001);
        surCeinture(new THREE.CylinderGeometry(0.005, 0.0062, 0.003, 12).rotateZ(-Math.PI / 2), matAcier, s, y, -0.0025);
      }
    };
    for (const j of ceinture.joints) for (const d of [-0.03, 0.03]) vis(j + d);
    // Appuis des six pattes, boulonnés à travers la ceinture : platine sur un
    // plot de caoutchouc à l'avant et à l'arrière ; platine mince sur les flancs,
    // où le ponton est tout près.
    const { arriere } = ceinture.reperes;
    for (const [s, plot] of [[avant - 0.3, 0.014], [avant + 0.3, 0.014], [arriere - 0.3, 0.014], [arriere + 0.3, 0.014], [ceinture.auFlanc(0.1, 1), 0], [ceinture.auFlanc(0.1, -1), 0]]) {
      const e = ceinture.epaisseur(ceinture.situer(s)) + plot;
      if (plot) surCeinture(new THREE.CylinderGeometry(0.024, 0.024, plot + 0.002, 20).rotateZ(Math.PI / 2), matNoir, s, 0.13, e - plot / 2);
      surCeinture(moulee(0.005, 0.138, 0.052, 0.002, matAcier).geometry, matAcier, s, 0.1435, e + 0.0015);
      // Écrous en face des vis extérieures.
      for (const y of HAUTEURS_VIS) surCeinture(new THREE.CylinderGeometry(0.0065, 0.0065, 0.004, 6).rotateZ(Math.PI / 2), matNoir, s, y, e + 0.005);
      vis(s);
    }
    for (const cote of [-1, 1]) {
      chassis.add(tube(V(0.83, 0.075, cote * 0.27), V(xAv, 0.13, cote * 0.3), 0.012, matAcier));
      chassis.add(tube(V(-0.67, 0.075, cote * 0.27), V(xAr, 0.135, cote * 0.3), 0.012, matAcier));
      chassis.add(tube(V(0.1, 0.075, cote * 0.27), V(0.1, 0.13, cote * (demi - 0.025)), 0.012, matAcier));
      // Passe-tube en caoutchouc là où cette patte sort du ponton.
      const passe = new THREE.Mesh(new THREE.TorusGeometry(0.0145, 0.004, 8, 24), matNoir);
      passe.rotation.x = -cote * Math.atan2(0.055, demi - 0.295);
      passe.position.set(0.1, 0.1255, cote * 0.642);
      chassis.add(passe);
      // Supports du ponton, sous ses deux vis.
      for (const x of [-0.092, 0.253]) chassis.add(tube(V(x, 0.075, cote * 0.27), V(x, 0.155, cote * 0.53), 0.009, matAcier));
    }
  }
  // Nez et pontons (voir carrosserie.js), et les deux pattes du nez.
  chassis.add(...construireCarrosserie(M, { limite: a + 0.396 }));
  for (const cote of [-1, 1]) chassis.add(tube(V(0.83, 0.08, cote * 0.265), V(0.83, 0.2, cote * 0.235), 0.008, matAcier));
  // Carénage de direction et numéro (voir carenage.js), porté par la traverse.
  chassis.add(...construireCarenage(M, { appuis: V(a - 0.02, 0.1, 0) }));
  // Réservoir blanc translucide des karts de location, entre les jambes, avec
  // son bouchon.
  // Il reste derrière la colonne de direction, qui descend juste devant.
  poser(moulee(0.22, 0.155, 0.17, 0.05, matCasque), 0.31, 0.1625, 0);
  poser(new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.03, 0.022, 20), matNoir), 0.275, 0.25, 0);

  // Siège baquet, entièrement devant l'arbre arrière (voir siege.js).
  chassis.add(construireSiege(matNoir));
  // Moteur à droite du siège, échappement, chaîne et frein (voir moteur.js).
  const transmission = piecesMoteur(M, -b);
  for (const piece of transmission.pieces) chassis.add(piece);
  fusionner(transmission.arbre);
  fusionner(transmission.pignon);
  chassis.add(transmission.arbre, transmission.pignon, transmission.chaine.maillage);

  // Roues. La géométrie est couchée : l'axe de rotation est z.
  const roues = [];
  const pivotsAvant = [];
  const rotulesRoue = [];
  const roue = (options, cote) => {
    const g = new THREE.Group();
    const interieur = construireRoue(M, options);
    // Le voile de la jante est du côté extérieur du kart.
    if (cote < 0) interieur.rotation.y = Math.PI;
    g.add(interieur);
    g.traverse((o) => (o.castShadow = ombres));
    return g;
  };
  const voieAv = cfg.chassis.voie * 0.88;
  for (const cote of [-1, 1]) {
    // La roue tourne autour de l'axe de pivot, porté par le châssis, et non
    // autour de son propre centre.
    const pivot = new THREE.Group();
    const zp = 0.445;
    pivot.position.set(a, 0.125, cote * zp);
    const r = roue({ rayon: 0.125, largeur: 0.13, moyeu: [0.022, -0.036, 0.034] }, cote);
    r.position.z = cote * (voieAv / 2 - zp);
    // Fusée : moyeu de pivot, axe de la roue, bras de direction.
    const rotule = V(-0.09, -0.022, 0);
    pivot.add(
      new THREE.Mesh(new THREE.CylinderGeometry(0.021, 0.021, 0.07, 28), matAcier),
      tube(V(0, 0, 0), V(0, 0, cote * 0.075), 0.011, matAcier, 20),
      tube(V(0, -0.005, 0), rotule, 0.008, matAcier),
    );
    const bille = new THREE.Mesh(new THREE.SphereGeometry(0.0115, 10, 8), matAcier);
    bille.position.copy(rotule);
    pivot.add(bille);
    fusionner(pivot);
    const ancre = new THREE.Object3D();
    ancre.position.copy(rotule);
    pivot.add(ancre);
    rotulesRoue.push(ancre);
    pivot.add(r);
    chassis.add(pivot);
    pivotsAvant.push(pivot);
    roues.push(r);
  }
  for (const cote of [-1, 1]) {
    // L'arbre arrière traverse le moyeu et dépasse du voile.
    const r = roue({ rayon: 0.14, largeur: 0.165, moyeu: [0.029, -0.08, 0.012], arbre: 0.0195 }, cote);
    r.position.set(-b, 0.14, (cote * cfg.chassis.voie) / 2);
    chassis.add(r);
    roues.push(r);
  }

  // Direction : colonne inclinée, volant, écran du tableau de bord.
  const centreVolant = new THREE.Vector3(0.2, 0.5, 0);
  const versPilote = new THREE.Vector3(-0.62, 0.78, 0).normalize();
  // La colonne s'arrête dans le moyeu, derrière la platine.
  chassis.add(tube(V(a - 0.05, 0.1, 0), V(a - 0.05, 0.1, 0).lerp(centreVolant, 0.95), 0.014, matAcier, 18));
  // Palier de la colonne, tenu par deux jambes de force sur la traverse
  // avant : leurs pieds sont les colliers du carénage.
  const palier = V(a - 0.05, 0.1, 0).lerp(centreVolant, 0.5);
  const versVolant = V(0, 0, 0).subVectors(centreVolant, palier).setLength(0.02);
  chassis.add(tube(palier.clone().sub(versVolant), palier.clone().add(versVolant), 0.021, matNoir, 24));
  for (const cote of [-1, 1]) chassis.add(tube(V(palier.x, palier.y, cote * 0.016), V(a - 0.02, 0.11, cote * 0.108), 0.008, matAcier));
  const supportVolant = new THREE.Group();
  supportVolant.position.copy(centreVolant);
  const haut = new THREE.Vector3(versPilote.y, -versPilote.x, 0); // vers le haut, dans le plan du volant
  supportVolant.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 0, 1), haut, versPilote));
  chassis.add(supportVolant);
  const volant = new THREE.Group();
  supportVolant.add(volant);
  // Levier au pied de la colonne : il tourne avec le volant et pousse les deux
  // biellettes. Sa longueur accorde le volant au braquage des roues.
  const piedColonne = new THREE.Group();
  piedColonne.position.copy(V(a - 0.05, 0.1, 0).lerp(centreVolant, 0.08));
  piedColonne.quaternion.copy(supportVolant.quaternion);
  chassis.add(piedColonne);
  const levier = new THREE.Group();
  piedColonne.add(levier);
  levier.add(moulee(0.036, 0.062, 0.006, 0.0025, matAcier), new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.022, 12).rotateX(Math.PI / 2), matAcier));
  levier.children[0].position.y = -0.02;
  const rotulesLevier = [-1, 1].map((cote) => {
    const bille = new THREE.Mesh(new THREE.SphereGeometry(0.0105, 10, 8), matAcier);
    bille.position.set(cote * 0.011, -0.042, 0.006);
    const ancre = new THREE.Object3D();
    ancre.position.copy(bille.position);
    levier.add(bille, ancre);
    return ancre;
  });
  fusionner(levier);
  const biellettes = [-1, 1].map(() => {
    const t = tube(V(0, 0, 0), V(0, 1, 0), 0.007, matAcier);
    chassis.add(t);
    return t;
  });
  // Volant de kart : jante épaisse à revêtement bicolore. Platine, moyeu et
  // écran sont dans volant.js.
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
  // Tableau de bord : écran fixé au centre du volant.
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 128;
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const dalle = construireCentreVolant(volant, M, texture);

  // Pilote. Les mains suivent le volant ; les bras sont retendus à chaque image.
  const mains = [];
  const poignets = []; // où s'arrête l'avant-bras
  for (const cote of [-1, 1]) {
    const main = new THREE.Mesh(construireMain(cote), matGant);
    const poignet = new THREE.Object3D();
    poignet.position.set(cote * POIGNET[0], POIGNET[1], POIGNET[2]);
    main.add(poignet);
    poignets.push(poignet);
    main.position.set(cote * 0.15, 0, 0);
    volant.add(main);
    mains.push(main);
  }
  // Bras en deux segments articulés au coude (épaule, coude, poignet) : vus
  // du siège, seuls les avant-bras entrent dans le champ, comme en vrai.
  const epaules = [new THREE.Vector3(-0.435, 0.585, -0.22), new THREE.Vector3(-0.435, 0.585, 0.22)];
  const membre = (geometrie) => {
    const m = new THREE.Mesh(geometrie, matCombi);
    chassis.add(m);
    return m;
  };
  const bras = mains.map(() => membre(galbeBras()));
  const avantBras = mains.map(() => membre(galbeAvantBras()));
  // Arrondi de l'épaule : il suit le bras quand elle avance vers le volant.
  const deltoides = mains.map(() => membre(bouleEpaule()));
  // Manchette du gant, par-dessus la manche : elle plie avec le poignet.
  const manchettes = mains.map(() => {
    const m = construireManchette(matGant);
    chassis.add(m);
    return m;
  });
  const coudes = mains.map(() => {
    const c = new THREE.Mesh(bouleCoude(), matCombi);
    chassis.add(c);
    return c;
  });
  const pieds = []; // gauche : frein ; droite : gaz
  // Jambes : 43 cm de la hanche au genou, autant du genou à la cheville, d'un
  // seul tenant pour que le tissu passe le genou sans raccord.
  for (const cote of [-1, 1]) {
    const hanche = V(-0.18, 0.18, cote * 0.1);
    const genou = V(0.2, 0.335, cote * 0.235);
    // Le talon s'appuie devant la traverse avant ; la cheville passe au-dessus.
    const appuiTalon = V(0.656, 0.097, cote * 0.2);
    const PENTE = 1.187; // semelle redressée de 68°
    const surPied = (x, y) => V(x, y, 0).applyAxisAngle(V(0, 0, 1), PENTE).add(appuiTalon);
    const cheville = surPied(0.059, 0.124); // ourlet du pantalon, sur la tige
    const entre = (p, q, t) => p.clone().lerp(q, t);
    const jambe = balayage(
      [
        [hanche, 0.088, 0.088],
        [entre(hanche, genou, 0.4), 0.083, 0.083],
        [entre(hanche, genou, 0.8), 0.069, 0.068],
        [genou, 0.066, 0.064],
        [entre(genou, cheville, 0.25), 0.062, 0.061],
        [entre(genou, cheville, 0.6), 0.054, 0.052],
        [entre(genou, cheville, 0.88), 0.053, 0.047],
        [cheville, 0.054, 0.046],
      ],
      20,
      0.05,
    );
    // Même échelle de tissu que les bras : un motif tous les 36 cm environ.
    const uv = jambe.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setY(i, (uv.getY(i) * 0.05) / 0.4);
    // Ramenée à une longueur de 1 entre hanche et cheville, pour que
    // `tendre` la fasse suivre le pied (voir affichage.js).
    const maillageJambe = new THREE.Mesh(jambe, matCombi);
    tendre(maillageJambe, hanche, cheville);
    maillageJambe.updateMatrix();
    jambe.applyMatrix4(maillageJambe.matrix.clone().invert());
    chassis.add(maillageJambe);
    // Le pied bascule autour du talon, posé sur la barre repose-talon.
    const talon = new THREE.Group();
    talon.position.copy(appuiTalon);
    const chaussure = new THREE.Mesh(construireChaussure(cote), M.chaussure);
    chaussure.rotation.z = PENTE;
    talon.add(chaussure);
    chassis.add(talon);
    chassis.add(tube(V(0.656, 0.0895, cote * 0.15), V(0.656, 0.0895, cote * 0.27), 0.0105, matAcier, 14));
    // Pédale : tige et patin face à la plante du pied, sur un axe tenu par le
    // longeron. Un téton reçoit la commande.
    const axePedale = V(0.76, 0.075, cote * 0.2);
    const plante = surPied(0.185, -0.0085).sub(axePedale).setZ(0);
    const pedale = new THREE.Group();
    pedale.position.copy(axePedale);
    const patin = moulee(0.012, 0.09, 0.07, 0.005, matAcier);
    patin.position.copy(plante);
    patin.rotation.z = PENTE - Math.PI / 2;
    const reliefs = [-0.028, 0, 0.028].map((h) => {
      const barre = moulee(0.004, 0.006, 0.062, 0.0015, matAcier);
      barre.position.copy(V(-0.006, h, 0).applyAxisAngle(V(0, 0, 1), PENTE - Math.PI / 2).add(plante));
      barre.rotation.z = patin.rotation.z;
      return barre;
    });
    const teton = plante.clone().multiplyScalar(0.27);
    pedale.add(
      tube(V(0, 0, 0), plante, 0.008, matAcier),
      patin,
      ...reliefs,
      tube(teton, teton.clone().setZ(cote * 0.04), 0.005, matAcier),
      new THREE.Mesh(new THREE.CylinderGeometry(0.0145, 0.0145, 0.036, 18).rotateX(Math.PI / 2), matAcier),
    );
    // Embout de la commande, tenu par le téton.
    const embout = new THREE.Mesh(new THREE.SphereGeometry(0.0085, 12, 8), matAcier);
    embout.position.copy(teton).setZ(cote * 0.038);
    pedale.add(embout);
    fusionner(pedale);
    // Course en radians : le frein d'un kart est ferme, le gaz plus long.
    const repos = cote < 0 ? 0.05 : 0.08;
    const course = cote < 0 ? 0.13 : 0.2;
    // Câble de gaz (à droite), commande de frein (à gauche). Il part du téton à
    // mi-course, longe le longeron par l'extérieur sous la traverse avant, puis
    // repasse par-dessus derrière la seconde traverse.
    const bout = teton.clone().applyAxisAngle(V(0, 0, 1), repos - course / 2).add(axePedale);
    const trajet = new THREE.CatmullRomCurve3([
      V(bout.x, bout.y, cote * 0.238),
      ...[[0.715, 0.114, 0.258], [0.68, 0.1, 0.283], [0.63, 0.075, 0.297], [0.58, 0.074, 0.297], [0.52, 0.074, 0.297], [0.46, 0.082, 0.295], [0.41, 0.104, 0.275], [0.36, 0.1, 0.25], [0.3, 0.0865, 0.243], [-0.05, 0.097, 0.25], [-0.3, 0.13, 0.27]].map(([x, y, z]) => V(x, y, cote * z)),
    ]);
    chassis.add(new THREE.Mesh(new THREE.TubeGeometry(trajet, 60, cote > 0 ? 0.0045 : 0.006, 6), cote > 0 ? matNoir : matAcier));
    chassis.add(pedale, tube(V(0.76, 0.075, cote * 0.17), V(0.76, 0.075, cote * 0.27), 0.0085, matAcier, 14));
    // `suivi` : la plante est plus loin du talon que le patin de son axe, mesurés
    // le long de la semelle ; le pied tourne donc un peu moins que la pédale.
    const suivi = (plante.x * Math.cos(PENTE) + plante.y * Math.sin(PENTE)) / 0.185;
    pieds.push({ pedale, talon, suivi, jambe: maillageJambe, hanche, cheville, repos, course });
  }
  const hautDuCorps = construireBuste(M);
  const casque = construireCasque(M);
  casque.position.set(-0.45, 0.83, 0);
  chassis.add(hautDuCorps, casque);

  fusionner(casque);
  fusionner(hautDuCorps);
  fusionner(chassis, [...bras, ...avantBras, ...manchettes, ...coudes, ...deltoides, ...biellettes, ...pieds.map((p) => p.jambe), transmission.chaine.maillage]);
  fusionner(volant, [...mains, dalle]);

  chassis.traverse((o) => {
    if (o.isMesh) o.castShadow = ombres;
    // Dessiné avant le décor : ce que le kart cache n'est alors pas calculé.
    if (o.isMesh && !o.material.transparent) o.renderOrder = -2;
  });
  // Petites pièces noyées dans l'ombre du châssis : inutile de les y dessiner.
  for (const piece of [transmission.pignon, transmission.chaine.maillage, levier, ...biellettes, ...pieds.map((p) => p.pedale)]) piece.traverse((o) => (o.castShadow = false));

  return {
    groupe,
    chassis,
    volant,
    pivotsAvant,
    roues,
    transmission,
    levier,
    biellettes,
    rotules: [-1, 1].map((_, i) => [rotulesLevier[i], rotulesRoue[i]]),
    pieds,
    rayons: [0.125, 0.125, 0.14, 0.14],
    ecran: { canvas, ctx: canvas.getContext("2d"), texture },
    vueExterieure: [casque, hautDuCorps, ...deltoides],
    mains,
    poignets,
    manchettes,
    bras,
    avantBras,
    coudes,
    epaules,
    deltoides,
    longueurBras: 0.58, // épaule au poignet, bras tendu
    avanceEpaule: 0.09, // ce que l'épaule gagne quand la main s'éloigne
    // Angle du volant pour un radian de braquage des roues.
    demultiplication: 2.6,
  };
}
