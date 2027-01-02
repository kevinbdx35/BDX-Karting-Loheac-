// Groupe motopropulseur du kart : petit 4 temps de location, échappement, chaîne et
// frein hydraulique. Formes génériques, sans reproduire un modèle précis.
//
// Disposition d'après les photos de karts de location : vilebrequin en travers,
// pignon côté siège et lanceur côté extérieur ; cylindre incliné vers l'avant ; capot
// noir qui coiffe le bloc ; filtre à air en boîte, à l'arrière et à l'extérieur ;
// silencieux derrière. Le carburant est dans le réservoir central (voir chassis.js).
//
// Repère du kart : x vers l'avant, y vers le haut, z vers la droite. Les pièces
// fixes sont rendues à plat dans une liste : le modèle les réunit par matériau.
// Les pièces tournantes sont à part, centrées sur leur axe.

import * as THREE from "three";
import { toCreasedNormals } from "three/addons/utils/BufferGeometryUtils.js";
import { construireChaine } from "./chaine.js";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { ZONES } from "../render/grain.js";
import { ruban } from "./carrosserie.js";
import { V, boulon, cintrer, entre, profiler, rectangle, repere, soudure, souple, tole, tourner } from "./outils.js";

const T = Math.PI * 2;
const X_ = V(1, 0, 0);
const Y_ = V(0, 1, 0);
const Z_ = V(0, 0, 1);

// Transmission au pas de 9,525 mm (chaîne courante des karts de location) : les rayons
// découlent du pas et du nombre de dents.
const PAS = 0.009525;
const DENTS = [54, 20];
const [RC, RP] = DENTS.map((n) => PAS / (2 * Math.sin(Math.PI / n)));
const ZC = 0.235; // plan de la chaîne
const ZF = -0.235; // plan du disque de frein

// `essieu` : position en x de l'arbre arrière ; il tourne à 14 cm du sol.
export function piecesMoteur(M, essieu) {
  const pieces = [];
  const arbre = new THREE.Group(); // arbre arrière, couronne, disque
  arbre.userData.teinte = [0.98, 0.9, 0.78]; // acier brut, un peu jauni
  const pignon = new THREE.Group();
  const creer = (geo, mat, x, y, z) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    return m;
  };
  const poser = (geo, mat, x = 0, y = 0, z = 0) => {
    const m = creer(geo, mat, x, y, z);
    pieces.push(m);
    return m;
  };
  const surArbre = (geo, mat, z = 0) => arbre.add(creer(geo, mat, 0, 0, z));
  const moulee = (l, h, p, r, n = 1) => new RoundedBoxGeometry(l, h, p, n, r);
  const visser = (x, y, z, n, r = 0.0055, options) => poser(boulon(V(x, y, z), n, r, options), M.zinc);
  const rond = (r, e, n = 20) => new THREE.CylinderGeometry(r, r, e, n).rotateX(Math.PI / 2);

  const X = -0.3;
  const Z = 0.375;

  // Platine : tôle épaisse posée sur le longeron et sur le tube du berceau (voir
  // chassis.js), serrée par quatre vis ; les lumières servent à tendre la chaîne. Elle
  // s'arrête avant le palier.
  {
    const ou = [-0.092, 0.092].flatMap((x) => [-0.058, 0.064].map((z) => [x, z]));
    poser(tole(rectangle(0.238, 0.194), 0.008, ou.map(([x, z]) => [x + 0.013, -z, 0.0052]), 0.014).rotateX(-Math.PI / 2), M.acier, -0.279, 0.092, 0.361);
    for (const [x, z] of ou) visser(-0.279 + x, 0.1125, Z + z, Y_, 0.0062, { rondelle: 0.0095, filet: 0.004 });
  }

  // Carter en aluminium coulé : semelle bridée, cuve nervurée, plan de joint boulonné.
  const crank = V(X + 0.01, 0.15, Z);
  poser(moulee(0.196, 0.014, 0.16, 0.005), M.alu, X, 0.1055, Z);
  poser(moulee(0.196, 0.118, 0.142, 0.024, 3), M.alu, X, 0.164, Z);
  poser(moulee(0.204, 0.126, 0.011, 0.005), M.alu, X, 0.163, Z - 0.056); // plan de joint
  for (let k = 0; k < 5; k++) {
    const dx = -0.072 + k * 0.036;
    poser(moulee(0.0055, 0.086, 0.15, 0.002, 1), M.alu, X + dx, 0.153, Z);
  }
  for (const dx of [-0.092, 0.092]) for (const y of [0.112, 0.16, 0.208]) if (dx > 0 || y < 0.2) visser(X + dx, y, Z - 0.0615, Z_.clone().negate(), 0.0048);
  // Couvercle côté chaîne, avec le nez de vilebrequin et sa couronne de vis.
  poser(tourner([[0.066, 0], [0.0655, 0.014], [0.06, 0.02], [0.034, 0.022], [0.029, 0.031], [0.0175, 0.031]], 36).rotateX(Math.PI), M.alu, crank.x, crank.y, Z - 0.061);
  for (let k = 0; k < 7; k++) visser(crank.x + 0.0575 * Math.cos((k / 7) * T + 0.2), crank.y + 0.0575 * Math.sin((k / 7) * T + 0.2), Z - 0.0795, Z_.clone().negate(), 0.0044);
  // Bouchon de remplissage d'huile incliné, et vis de vidange.
  poser(entre(V(X + 0.085, 0.125, Z + 0.045), V(X + 0.116, 0.142, Z + 0.045), 0.012, 16), M.alu);
  poser(entre(V(X + 0.114, 0.141, Z + 0.045), V(X + 0.126, 0.1475, Z + 0.045), 0.0155, 10), M.plastique);
  poser(moulee(0.006, 0.02, 0.005, 0.002), M.plastique, X + 0.128, 0.149, Z + 0.045).rotation.z = 0.5;
  visser(X + 0.098, 0.1195, Z - 0.03, X_, 0.0068);

  // Cylindre incliné vers l'avant : ailettes, culasse, cache-culbuteurs, bougie.
  const pente = -0.44;
  const base = V(X + 0.025, 0.17, Z); // bas : le coude du pilote passe au-dessus
  const axe = V(0, 1, 0).applyAxisAngle(Z_, pente);
  const avant = V(Math.cos(pente), Math.sin(pente), 0);
  const surAxe = (geo, mat, h, d = 0, z = 0) => {
    const m = poser(geo, mat);
    m.position.copy(base).addScaledVector(axe, h).addScaledVector(avant, d);
    m.position.z += z;
    m.rotation.z = pente;
    return m;
  };
  surAxe(new THREE.CylinderGeometry(0.041, 0.046, 0.108, 20), M.moteur, 0.049);
  for (let k = 0; k < 10; k++) surAxe(moulee(0.122 - 0.0035 * Math.abs(k - 6), 0.0034, 0.136 - 0.002 * Math.abs(k - 6), 0.0016, 1), M.alu, 0.022 + k * 0.0083);
  surAxe(moulee(0.1, 0.012, 0.118, 0.005), M.alu, 0.106);
  surAxe(moulee(0.094, 0.03, 0.108, 0.013, 3), M.moteur, 0.121);
  for (const [dx, dz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
    const v = surAxe(boulon(V(0, 0, 0), Y_, 0.005), M.acier, 0.1115, dx * 0.0455, dz * 0.0525);
    v.position.addScaledVector(axe, 0.0005);
  }
  // Bougie à l'avant de la culasse, son antiparasite et le fil qui va à la bobine.
  const bougie = base.clone().addScaledVector(axe, 0.096).addScaledVector(avant, 0.05).add(V(0, 0, -0.03));
  const nez = avant.clone().multiplyScalar(0.8).addScaledVector(axe, 0.6).normalize();
  poser(entre(bougie, bougie.clone().addScaledVector(nez, 0.016), 0.0085, 6), M.acier);
  poser(entre(bougie.clone().addScaledVector(nez, 0.012), bougie.clone().addScaledVector(nez, 0.034), 0.0088, 12, 0.007), M.plastique);
  const fil = bougie.clone().addScaledVector(nez, 0.028);
  // Bobine d'allumage vissée au bord de la volute : noyau de tôles, corps moulé et
  // cheminée où le fil est enfoncé. Il passe au-dessus de la pipe du carburateur.
  const bobine = V(-0.174, 0.195, Z + 0.071);
  poser(moulee(0.042, 0.011, 0.013, 0.0015), M.acier, bobine.x, bobine.y, bobine.z);
  poser(moulee(0.027, 0.032, 0.023, 0.005, 2), M.plastique, bobine.x + 0.002, bobine.y, bobine.z);
  for (const dx of [-0.017, 0.0178]) visser(bobine.x + dx, bobine.y, bobine.z + 0.0063, Z_, 0.0036, { rondelle: 0 });
  poser(tourner([[0.0075, 0], [0.0068, 0.012], [0.0048, 0.018], [0.0036, 0.018]], 12).rotateX(-Math.PI / 2), M.plastique, bobine.x + 0.003, bobine.y + 0.014, bobine.z);
  poser(profiler(souple([fil, fil.clone().add(V(0.002, 0.007, 0.018)), [-0.156, 0.246, Z + 0.038], [-0.167, 0.245, Z + 0.06], [bobine.x + 0.003, bobine.y + 0.04, bobine.z], [bobine.x + 0.003, bobine.y + 0.016, bobine.z]], 30), 0.0034, 7), M.plastique);

  // Ventilateur et lanceur, côté extérieur : volute qui guide l'air vers le cylindre,
  // cloche fendue du lanceur, poignée au bout de sa corde.
  const zl = Z + 0.068;
  const cl = [X + 0.004, 0.203];
  {
    const volute = new THREE.Shape();
    volute.absarc(0, 0, 0.1, Math.PI * 0.62, Math.PI * 1.97, false);
    volute.lineTo(0.114, 0.04);
    volute.quadraticCurveTo(0.118, 0.09, 0.086, 0.104);
    volute.lineTo(0.0, 0.104);
    poser(toCreasedNormals(new THREE.ExtrudeGeometry(volute, { depth: 0.026, bevelEnabled: true, bevelThickness: 0.007, bevelSize: 0.007, bevelOffset: -0.007, bevelSegments: 2, curveSegments: 20 }), 0.7), M.moteur, cl[0], cl[1], zl - 0.02);
    const surCloche = (geo, mat = M.carrosserie) => poser(geo, mat, cl[0], cl[1], zl + 0.012);
    surCloche(tourner([[0.08, 0], [0.08, 0.005], [0.0775, 0.0105], [0.0755, 0.0123], [0.073, 0.0115]], 44));
    surCloche(tourner([[0.058, 0.0205], [0.0562, 0.0232], [0.054, 0.0242], [0.046, 0.025], [0.0445, 0.0229], [0.0425, 0.0212]], 36));
    surCloche(tourner([[0.0205, 0.0212], [0.0185, 0.0231], [0.016, 0.0257], [0, 0.0264]], 24));
    // Couronne percée de `nb` fentes ; `z(r)` lui donne sa forme, plane ou conique.
    const couronne = (r0, r1, nb, f0, f1, large, a0, z, pente) => {
      const f = new THREE.Shape().absarc(0, 0, r1, 0, T, false);
      f.holes.push(new THREE.Path().absarc(0, 0, r0, 0, T, true));
      for (let k = 0; k < nb; k++) {
        const a = (k / nb) * T + a0;
        const w = large / 2;
        f.holes.push(new THREE.Path([[f0, -w], [f0, w], [f1 - w / 2, w], [f1, w / 2], [f1, -w / 2], [f1 - w / 2, -w]].map(([r, t]) => new THREE.Vector2(r * Math.cos(a) - t * Math.sin(a), r * Math.sin(a) + t * Math.cos(a)))));
      }
      const g = new THREE.ExtrudeGeometry(f, { depth: 0.0018, bevelEnabled: false, curveSegments: 22 });
      const [p, n] = [g.attributes.position, g.attributes.normal];
      for (let i = 0; i < p.count; i++) {
        const r = Math.hypot(p.getX(i), p.getY(i));
        if (n.getZ(i) > 0.9) n.setXYZ(i, (p.getX(i) / r) * Math.sin(pente), (p.getY(i) / r) * Math.sin(pente), Math.cos(pente));
        p.setZ(i, p.getZ(i) - 0.0018 + z(r));
      }
      return g;
    };
    surCloche(couronne(0.0555, 0.0755, 14, 0.0585, 0.0735, 0.0064, 0, (r) => 0.0228 - (r - 0.0555) * 0.54, 0.495));
    surCloche(couronne(0.018, 0.045, 8, 0.021, 0.042, 0.0076, 0.2, () => 0.0225, 0));
    // Derrière les fentes : fond sombre et pales du ventilateur.
    surCloche(new THREE.CircleGeometry(0.0765, 30).translate(0, 0, 0.0022), M.plastique);
    for (let k = 0; k < 15; k++) surCloche(new THREE.BoxGeometry(0.05, 0.0022, 0.006).translate(0.0465, 0, 0.0052).rotateZ((k / 15) * T + 0.1), M.alu);
    for (const a of [0.9, 3, 5.1]) visser(cl[0] + 0.0845 * Math.cos(a), cl[1] + 0.0845 * Math.sin(a), zl + 0.013, Z_, 0.0046);
    const corde = V(cl[0] + 0.071, cl[1] + 0.052, zl + 0.022);
    poser(entre(corde, corde.clone().add(V(0.016, 0.012, 0.001)), 0.0062, 12), M.plastique);
    const poignee = poser(new THREE.CapsuleGeometry(0.0072, 0.036, 4, 12), M.plastique, corde.x + 0.02, corde.y + 0.016, zl + 0.0235);
    poignee.rotation.set(0, 0, 0.64);
  }

  // Admission : carburateur devant le cylindre, côté extérieur, avec sa cuve, sa pipe
  // et le levier que tire le câble de gaz.
  const carbu = V(-0.168, 0.225, Z + 0.034);
  poser(entre(V(-0.21, 0.235, Z + 0.034), V(-0.126, 0.219, Z + 0.034), 0.0165, 18), M.alu);
  poser(moulee(0.036, 0.034, 0.04, 0.007), M.alu, carbu.x, carbu.y, carbu.z);
  poser(tourner([[0.0165, 0], [0.0165, 0.02], [0.013, 0.027], [0, 0.027]], 20).rotateX(Math.PI / 2), M.acier, carbu.x, carbu.y - 0.014, carbu.z);
  visser(carbu.x, carbu.y - 0.041, carbu.z, Y_.clone().negate(), 0.0045);
  poser(tole([[-0.006, -0.006], [0.006, -0.006], [0.0045, 0.028], [-0.0045, 0.028]], 0.0022, [[0, 0.022, 0.0016]], 0.003).rotateY(-Math.PI / 2), M.acier, carbu.x + 0.004, carbu.y + 0.016, carbu.z - 0.014);
  // Conduit d'air souple, annelé : il contourne la volute, passe le bord du capot et
  // s'emmanche sur l'embase de la boîte à air.
  const boite = V(-0.404, 0.449, 0.436);
  const trajet = new THREE.CatmullRomCurve3([[-0.126, 0.219, Z + 0.034], [-0.103, 0.232, Z + 0.042], [-0.1, 0.268, Z + 0.078], [-0.134, 0.3, Z + 0.126], [-0.198, 0.344, Z + 0.15], [-0.262, 0.406, Z + 0.126], [boite.x + 0.082, boite.y - 0.01, boite.z], [boite.x + 0.05, boite.y - 0.01, boite.z]].map((q) => V(...q)), false, "centripetal");
  const air = trajet.getSpacedPoints(52); // anneaux à pas égal, même dans le coude
  poser(profiler(air, 0.0165, 12), M.plastique);
  const entree = air.findIndex((q, k) => k > 30 && q.x < boite.x + 0.083); // bout du conduit sur l'embase
  for (let k = 3; k < entree - 2; k += 2.5) {
    const t = air[Math.floor(k) + 1].clone().sub(air[Math.floor(k) - 1]);
    const anneau = poser(new THREE.TorusGeometry(0.0168, 0.0019, 4, 12), M.plastique);
    anneau.position.copy(air[Math.floor(k)]);
    anneau.quaternion.setFromUnitVectors(Z_, t.normalize());
  }
  for (const k of [1, entree - 1]) {
    const collier = poser(rond(0.0187, 0.007, 20), M.acier);
    collier.position.copy(air[k]);
    collier.quaternion.setFromUnitVectors(Z_, air[k + 1].clone().sub(air[k - 1]).normalize());
  }
  // Embase moulée, à bride vissée sur la face avant de la boîte.
  {
    const face = V(boite.x + 0.0585, boite.y - 0.01, boite.z);
    poser(tourner([[0.0265, 0], [0.0265, 0.0035], [0.0215, 0.005], [0.0205, 0.02], [0.0192, 0.0215], [0.0165, 0.0215]], 22).applyMatrix4(repere(face, X_)), M.plastique);
    for (const a of [0.9, 2.24, 4.04, 5.38]) poser(boulon(face.clone().add(V(0.0032, Math.sin(a) * 0.0237, Math.cos(a) * 0.0237)), X_, 0.0024, { rondelle: 0 }), M.acier);
  }

  // Boîte à air : couvercle emboîté, clavettes et écrou à oreilles. Elle coiffe
  // l'arrière du capot, sur une patte pliée qui monte derrière lui depuis le carter.
  poser(moulee(0.118, 0.056, 0.104, 0.012, 2), M.plastique, boite.x, boite.y - 0.011, boite.z);
  {
    const [x0, x1, y0, y1, e, large] = [-0.395, -0.517, 0.2, boite.y - 0.0395, 0.0035, 0.052];
    const z = 0.412;
    for (const [xb, y] of [[x0, y0], [boite.x + 0.046, y1 - e]]) poser(tole([[xb, y], [xb, y + e], [x1, y + e], [x1, y]], large, [], 0.001).translate(0, 0, z), M.moteur);
    poser(tole(rectangle(large, y1 - y0), e, [0.25, 0.42, 0.59].map((h) => [0, (h - 0.5) * (y1 - y0), 0.0105]), 0.001).rotateY(-Math.PI / 2).translate(x1 + e, (y0 + y1) / 2, z + large / 2), M.moteur);
    poser(tole(rectangle(large, 0.03), e, [], 0.004).rotateY(-Math.PI / 2).translate(-0.3985, y0 - 0.0115, z + large / 2), M.moteur);
    for (const dz of [0.01, 0.036]) {
      visser(-0.402, y0 - 0.014, z + dz, X_.clone().negate(), 0.0054);
      visser(boite.x - 0.03, y1 - e, z + dz, Y_.clone().negate(), 0.0045, { filet: 0.002 });
    }
    // Bords tombés sur toute la hauteur, gousset dans le pli du haut et trous
    // d'allègement : une bande nue fléchirait sous la boîte.
    for (const s of [0, 1]) poser(tole([[x1 - 0.0005, y0], [x1 - 0.0005, y1 - 0.003], [x1 - 0.011, y1 - 0.016], [x1 - 0.011, y0 + 0.01]], 0.003, [], 0.003).translate(0, 0, z + s * (large - 0.003)), M.moteur);
    poser(tole([[x1 + e, y1 - e], [x1 + e, y1 - e - 0.03], [x1 + e + 0.03, y1 - e]], 0.003, [], 0.003).translate(0, 0, z + large / 2 - 0.0015), M.moteur);
  }
  poser(moulee(0.126, 0.036, 0.112, 0.014, 2), M.plastique, boite.x, boite.y + 0.027, boite.z);
  for (const dz of [-0.026, 0, 0.026]) poser(moulee(0.088, 0.005, 0.007, 0.0022), M.plastique, boite.x, boite.y + 0.0465, boite.z + dz);
  visser(boite.x, boite.y + 0.046, boite.z + 0.013, Y_, 0.007, { rondelle: 0.012, filet: 0.008 });
  for (const s of [-1, 1]) poser(moulee(0.016, 0.03, 0.004, 0.0015), M.acier, boite.x + s * 0.03, boite.y + 0.006, boite.z + 0.0555);

  // Capot : coque noire galbée qui coiffe le bloc, ouverte dessous, avec deux bossages
  // de fixation, un bandeau de couleur et des ouïes sur les flancs.
  const capot = { c: V(-0.3175, 0.294, 0.385), a: 0.1825, h: 0.098, b: 0.11, n: 4.2, pente: -0.075 };
  {
    const { c, a, h, b, n } = capot;
    const s = (v) => Math.sign(v) * Math.abs(v) ** (2 / n);
    // Le dessus plonge vers l'avant, sous le coude droit du pilote : part de la hauteur
    // gardée à l'abscisse `x`.
    const plongee = (x) => 1 - 0.48 * THREE.MathUtils.smoothstep(x / a, 0, 0.6);
    const affaisse = (x) => 0.05 * Math.max(0, x / a) ** 2;
    // Point de la coque : `az` fait le tour, `el` monte du bord au sommet.
    const place = (az, el, e = 0) => {
      const ce = s(Math.cos(el));
      const [x, y, z] = [(a + e) * ce * s(Math.cos(az)), (h + e) * s(Math.sin(el)), (b + e) * ce * s(Math.sin(az))];
      return V(x, y * plongee(x) - affaisse(x), z).applyAxisAngle(Z_, capot.pente).add(c);
    };
    // Bas de la jupe, mesuré depuis la naissance du galbe : elle descend bas du côté du
    // siège, se relève au-dessus du lanceur, du carburateur et de la roue, et s'échancre
    // derrière au passage du coude.
    const marche = THREE.MathUtils.smoothstep;
    const bas = (az) => {
      const [u, w] = [s(Math.cos(az)), s(Math.sin(az))];
      const siege = THREE.MathUtils.lerp(FOND, -0.022, marche(u, 0.4, 0.95));
      const roue = THREE.MathUtils.lerp(0.01, 0.022, marche(u, 0.2, 0.6));
      const coude = u < -0.7 ? marche(w, -0.74, -0.6) : 0;
      return THREE.MathUtils.lerp(siege, roue, Math.max(coude, u > 0 ? marche(w, -0.35, 0.02) : marche(w, -0.1, 0.35)));
    };
    // Hauteurs comptées avant la plongée.
    const bord = (az) => (bas(az) > 0 ? bas(az) / plongee(a * s(Math.cos(az))) : bas(az));
    const FOND = -0.057;
    const hauteur = (el) => (el < 0 ? el : h * s(Math.sin(el)));
    // Point de la coque à la hauteur `y`. Sous le galbe, la jupe descend tout droit.
    const jupe = (az, y, e = 0) => (y > 0 ? place(az, Math.asin(Math.min(1, y / h) ** (n / 2)), e) : place(az, 0, e).add(V(0, y, 0)));
    // Fenêtre du flanc extérieur, fermée par la grille d'aération : [angle], [hauteur].
    const fenetre = [[Math.PI / 2 - T / 44, Math.PI / 2 + T / 44], [hauteur(0.04), hauteur(0.25)]];
    const dansFenetre = (az, el) => az > fenetre[0][0] && az < fenetre[0][1] && el > 0.04 && el < 0.25;
    const nappe = (azs, els, e, dehors = 1, percee = true) => {
      const pos = [];
      const idx = [];
      const m = azs.length;
      els.forEach((el, j) => azs.forEach((az, i) => {
        const p = jupe(az, Math.max(hauteur(el), bord(az)), e);
        pos.push(p.x, p.y, p.z);
        if (i && j && !(percee && dansFenetre((az + azs[i - 1]) / 2, (el + els[j - 1]) / 2))) {
          const k = j * m + i;
          const [q, r] = dehors > 0 ? [k - m, k - 1] : [k - 1, k - m];
          idx.push(k - m - 1, r, q, q, r, k);
        }
      }));
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
      g.setIndex(idx);
      g.computeVertexNormals();
      return g;
    };
    // Angles pris à pas égal le long du contour : le bord du capot reste rond partout.
    const azs = [];
    {
      const fin = Array.from({ length: 2881 }, (_, i) => (i / 2880) * T);
      let long = 0;
      const cumul = fin.map((az, i) => (i ? (long += Math.hypot(a * (s(Math.cos(az)) - s(Math.cos(fin[i - 1]))), b * (s(Math.sin(az)) - s(Math.sin(fin[i - 1]))))) : 0));
      const N = 84;
      for (let k = 0, i = 0; k <= N; k++) {
        while (i < 2880 && cumul[i] < (long * k) / N - 1e-9) i++;
        azs.push(fin[i]);
      }
      // Les deux bords de la fenêtre remplacent l'angle le plus proche.
      for (const f of fenetre[0]) azs[azs.reduce((q, az, i) => (Math.abs(az - f) < Math.abs(azs[q] - f) ? i : q), 0)] = f;
    }
    const els = [FOND, -0.045, -0.022, 0, 0.02, 0.04, 0.12, 0.25, 0.42, 0.6, 0.78, 0.95, 1.12, 1.32, 1.5, Math.PI / 2];
    poser(nappe(azs, els, 0), M.capot);
    poser(nappe(azs, [FOND, -0.022, 0, 0.04, 0.25, 0.8], -0.004, -1), M.plastique);
    // Tôle de guidage d'air : elle prolonge la volute, en retrait derrière la grille.
    poser(nappe(azs.filter((az) => az > 1.38 && az < 2.75), [0.02, 0.12, 0.42, 0.8, 1.2], -0.012, 1, false), M.plastique);
    // Ourlet du bord.
    poser(profiler(azs.slice(0, -1).map((az) => jupe(az, bord(az))), 0.0032, 8, { boucle: true }), M.capot);
    // Hauteur du dessus à l'aplomb d'un point, pour y poser les détails.
    const dessus = (x, z) => {
      const [u, w] = [Math.abs(x / a), Math.abs(z / b)];
      const y = h * Math.max(0, 1 - u ** n - w ** n) ** (1 / n) * plongee(x) - affaisse(x);
      return V(x, y, z).applyAxisAngle(Z_, capot.pente).add(c);
    };
    // Embase de la boîte à air, posée sur le capot : une lèvre de caoutchouc en suit le
    // galbe, et le pied moulé monte jusqu'à la boîte.
    {
      const [ex, ez] = [boite.x + 0.008, 0.411];
      const tour = (l, p, r) => [[1, 1], [-1, 1], [-1, -1], [1, -1]].flatMap(([sx, sz], k) => Array.from({ length: 6 }, (_, i) => {
        const t = (k + i / 5) * (Math.PI / 2);
        return [ex + sx * (l / 2 - r) + Math.cos(t) * r, ez + sz * (p / 2 - r) + Math.sin(t) * r];
      }));
      const surCapot = (x, z, e) => {
        const o = V(x - c.x, 0, z - c.z);
        return dessus(THREE.MathUtils.clamp(o.x / Math.cos(capot.pente), -a * 0.97, a * 0.97), THREE.MathUtils.clamp(o.z, -b * 0.97, b * 0.97)).y + e;
      };
      const plafond = boite.y - 0.036;
      const rangs = [[0.114, 0.092, 0.02, -0.003], [0.114, 0.092, 0.02, 0.0025], [0.11, 0.088, 0.019, 0.0042], [0.099, 0.077, 0.015, 0.005], [0.094, 0.072, 0.013, null]].map(([l, p, r, e]) => tour(l, p, r).map(([x, z]) => V(x, e === null ? plafond : Math.min(plafond, surCapot(x, z, e)), z)));
      const pos = [];
      const idx = [];
      rangs.forEach((rang, j) => rang.concat(rang[0]).forEach((q, i) => {
        pos.push(q.x, q.y, q.z);
        if (i && j) {
          const k = j * 25 + i;
          idx.push(k - 26, k - 1, k - 25, k - 25, k - 1, k);
        }
      }));
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
      g.setIndex(idx);
      poser(toCreasedNormals(g, 0.6), M.plastique);
    }
    const normale = (x, z) => dessus(x, z + 0.004).sub(dessus(x, z)).cross(dessus(x + 0.004, z).sub(dessus(x, z))).normalize();
    for (const [x, z] of [[0.006, 0.078], [0.104, -0.055], [0.104, 0.055], [-0.125, -0.062]]) {
      const [p, k] = [dessus(x, z), normale(x, z)];
      poser(tourner([[0.0155, -0.006], [0.0145, 0.002], [0.0125, 0.0036], [0.0085, 0.0036], [0.008, 0.001]], 22).applyMatrix4(repere(p, k)), M.capot);
      poser(boulon(p.clone().addScaledVector(k, 0.001), k, 0.0052, { rondelle: 0.0078 }), M.acier);
    }
    // Nappe plaquée sur le dessus, entre deux abscisses et deux cotes.
    const plaquer = (x0, x1, z0, z1, e, nx, nz, biais = 0) => {
      const g = new THREE.PlaneGeometry(1, 1, nx, nz);
      const p = g.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const [u, w] = [p.getX(i) + 0.5, 0.5 - p.getY(i)];
        const z = THREE.MathUtils.lerp(z0, z1, w);
        const x = THREE.MathUtils.lerp(x0, x1, u) + biais * (w - 0.5);
        const q = dessus(x, z).addScaledVector(normale(x, z), e);
        p.setXYZ(i, q.x, q.y, q.z);
      }
      g.computeVertexNormals();
      return g;
    };
    poser(plaquer(0.03, 0.078, -0.092, 0.092, 0.0012, 5, 22, 0.02), M.carrosserie);
    poser(plaquer(0.086, 0.092, -0.091, 0.091, 0.0012, 1, 22, 0.02), M.carrosserie);
    const etiquette = plaquer(-0.006, 0.018, -0.07, 0.006, 0.0012, 2, 8, 0.02);
    const [zx, zy, zw, zh] = ZONES.etiquette;
    const uv = etiquette.attributes.uv;
    for (let i = 0; i < uv.count; i++) {
      const [u, w] = [uv.getX(i), uv.getY(i)];
      uv.setXY(i, (zx + (1 - w) * zw) / 1024, 1 - (zy + (1 - u) * zh) / 1024);
    }
    poser(etiquette, M.decor);
    // Usure aux coins du capot, là où l'on pose la main et le genou.
    for (const [a0, a1, depart] of [[0.35, 1.35, 0.1], [3.5, 4.4, 1.3]]) {
      const tour = Array.from({ length: 9 }, (_, i) => a0 + ((a1 - a0) * i) / 8);
      poser(ruban([0.36, 0.5, 0.64].map((el) => tour.map((az) => place(az, el, 0.0009).toArray())), { depart }), M.decor);
    }
    // Grille d'aération du flanc extérieur : six fentes ouvertes sur le moteur.
    {
      const [x1, [y0, y1]] = [a * s(Math.cos(fenetre[0][0])) + 0.004, [fenetre[1][0] - 0.003, fenetre[1][1] + 0.003]];
      const ym = (y0 + y1) / 2;
      // Rectangle arrondi, parcouru coin par coin ; `biais` couche les côtés.
      const arrondi = (cx, demi, haut, r, pas, biais = 0) => [[1, -1], [1, 1], [-1, 1], [-1, -1]].flatMap(([sx, sy], k) => Array.from({ length: pas + 1 }, (_, i) => {
        const t = (k - 1 + i / pas) * (Math.PI / 2);
        const y = sy * (haut - r) + Math.sin(t) * r;
        return new THREE.Vector2(cx + sx * (demi - r) + Math.cos(t) * r - y * biais, ym + y);
      }));
      const tour = arrondi(0, x1, (y1 - y0) / 2, 0.009, 5);
      // Points de plus sur les longs bords, qui suivent le galbe.
      const f = new THREE.Shape(tour.flatMap((p, i) => {
        const q = tour[(i + 1) % tour.length];
        return Math.abs(q.x - p.x) > 0.05 ? [0, 1, 2, 3].map((k) => p.clone().lerp(q, k / 4)) : [p];
      }));
      for (let k = 0; k < 6; k++) {
        f.holes.push(new THREE.Path(arrondi((k - 2.5) * 0.021, 0.005, 0.0125, 0.0049, 4, 0.3)));
      }
      const g = new THREE.ExtrudeGeometry(f, { depth: 0.004, bevelEnabled: false });
      const p = g.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const [x, y] = [p.getX(i), p.getY(i)];
        const q = V(x, y * plongee(x) - affaisse(x), b * (1 - Math.abs(x / a) ** n - (y / h) ** n) ** (1 / n) + p.getZ(i) - 0.0026).applyAxisAngle(Z_, capot.pente).add(c);
        p.setXYZ(i, q.x, q.y, q.z);
      }
      poser(toCreasedNormals(g, 0.5), M.capot);
    }
  }
  // Équerre qui porte l'arrière du capot depuis le carter.
  poser(profiler(cintrer([[-0.395, 0.2, 0.386], [-0.43, 0.207, 0.386], [-0.482, 0.265, 0.386], [-0.482, 0.342, 0.386]], 0.03), 0.0055, 9), M.acier);
  visser(-0.3985, 0.2, 0.386, X_.clone().negate(), 0.0056);

  // Échappement : bride deux vis, coude, silencieux cerclé sous son écran pare-chaleur.
  const zs = Z - 0.02;
  const XS = -0.518; // face avant du silencieux, derrière le capot
  const coude = souple([[-0.262, 0.243, Z - 0.056], [-0.3, 0.256, Z - 0.072], [-0.37, 0.265, Z - 0.066], [-0.45, 0.276, Z - 0.04], [-0.538, 0.289, zs]], 26);
  poser(profiler(coude, 0.0135, 16), M.echappement);
  const bride = poser(tole([[-0.028, -0.013], [0.028, -0.013], [0.028, 0.013], [-0.028, 0.013]], 0.007, [[-0.02, 0, 0.003], [0.02, 0, 0.003]], 0.012), M.acier);
  bride.position.copy(coude[3]);
  bride.quaternion.setFromUnitVectors(Z_, coude[4].clone().sub(coude[2]).normalize());
  const long = 0.2;
  const incl = 0.06;
  const surPot = (d, e = 0) => V(XS - d * Math.cos(incl), 0.29 - d * Math.sin(incl) + e, zs);
  const pot = [[0.001, 0], [0.022, 0.002], [0.04, 0.01], [0.0452, 0.014], [0.0462, 0.017], [0.0452, 0.02], [0.044, 0.022], [0.044, 0.096], [0.0448, 0.0985], [0.044, 0.101], [0.044, long - 0.022], [0.0452, long - 0.02], [0.0462, long - 0.017], [0.0452, long - 0.014], [0.04, long - 0.01], [0.022, long - 0.002], [0.001, long]];
  const corps = poser(new THREE.LatheGeometry(pot.map(([r, y]) => new THREE.Vector2(r, y)), 36), M.echappement);
  corps.position.copy(surPot(0));
  corps.rotation.z = Math.PI / 2 + incl;
  // Écran pare-chaleur : tôle cintrée au-dessus du pot, à cinq fentes, sur entretoises.
  {
    const r = 0.0535;
    const arc = (d, a, rr) => surPot(d).add(V(0, Math.cos(a) * rr, Math.sin(a) * rr));
    const grille = (rr, sens) => {
      const [nd, na] = [8, 14];
      const pos = [];
      const idx = [];
      for (let i = 0; i <= nd; i++) for (let j = 0; j <= na; j++) {
        const p = arc(0.03 + (i / nd) * 0.14, -1.15 + (j / na) * 2.3, rr);
        pos.push(p.x, p.y, p.z);
        if (i && j) {
          const k = i * (na + 1) + j;
          const [q, s] = sens > 0 ? [k - na - 1, k - 1] : [k - 1, k - na - 1];
          idx.push(k - na - 2, q, s, s, q, k);
        }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
      g.setIndex(idx);
      g.computeVertexNormals();
      return g;
    };
    poser(grille(r, -1), M.acier);
    poser(grille(r - 0.0012, 1), M.echappement);
    for (const d of [0.055, 0.0775, 0.1, 0.1225, 0.145]) for (const a of [-0.52, 0, 0.52]) {
      const f = poser(moulee(0.006, 0.0016, 0.017, 0.0007, 1), M.plastique);
      f.position.copy(arc(d, a, r));
      f.rotation.set(a, 0, incl);
    }
    for (const d of [0.04, 0.16]) for (const a of [-1, 1]) poser(boulon(arc(d, a, r), V(0, Math.cos(a), Math.sin(a)), 0.0042), M.acier);
  }
  for (const d of [0.045, 0.155]) {
    const collier = poser(new THREE.CylinderGeometry(0.0458, 0.0458, 0.011, 36), M.acier);
    collier.position.copy(surPot(d));
    collier.rotation.z = Math.PI / 2 + incl;
    poser(tole([[-0.01, -0.05], [0.01, -0.05], [0.013, 0.03], [-0.013, 0.03]], 0.0045, [], 0.004).rotateY(Math.PI / 2), M.acier, XS - d - 0.002, 0.2155, zs);
    visser(XS - d + 0.0025, 0.178, zs, X_, 0.0054, { filet: 0.003 });
  }
  // Berceau du silencieux : un rail sous les deux colliers, porté par le longeron.
  const rail = [V(-0.548, 0.17, zs), V(-0.69, 0.17, zs)];
  poser(entre(...rail, 0.008), M.cadre);
  for (const x of [-0.585, -0.648]) {
    const [p, q] = [V(x, 0.075, 0.27), V(x, 0.17, zs)];
    poser(entre(p, q, 0.008), M.cadre);
    poser(soudure(p, q, 0.008, p, X_, 0.017, 0.0022), M.cadre);
    poser(soudure(q, p, 0.008, q, X_, 0.008, 0.002), M.cadre);
  }
  const sortie = cintrer([surPot(long - 0.004), surPot(long + 0.026), V(-0.772, 0.2565, zs + 0.006)], 0.03, 7);
  poser(profiler(sortie, 0.0125, 16), M.echappement);
  const dir = sortie.at(-1).clone().sub(sortie.at(-2)).normalize();
  poser(new THREE.CircleGeometry(0.0108, 16), M.plastique).applyMatrix4(repere(sortie.at(-1).clone().addScaledVector(dir, 0.0004), dir));
  poser(new THREE.TorusGeometry(0.0118, 0.0013, 6, 20), M.echappement).applyMatrix4(repere(sortie.at(-1), dir));

  // Transmission : pignon, couronne dentée, chaîne, protège-chaîne, dans l'espace
  // entre le siège et le longeron droit.
  const roueDentee = (dents, r, { trous = 0, alesage = 0, e = 0.0052 }) => {
    const s = new THREE.Shape();
    const pas = T / dents;
    for (let k = 0; k < dents; k++) {
      // Fond rond où se loge le rouleau, dent en ogive.
      for (const [f, dr] of [[-0.5, -0.0026], [-0.3, -0.0012], [-0.14, 0.0022], [0, 0.0034], [0.14, 0.0022], [0.3, -0.0012]]) {
        const [x, y] = [Math.cos((k + f) * pas) * (r + dr), Math.sin((k + f) * pas) * (r + dr)];
        if (k || f > -0.5) s.lineTo(x, y);
        else s.moveTo(x, y);
      }
    }
    for (let k = 0; k < trous; k++) {
      const a = (k / trous) * T;
      s.holes.push(new THREE.Path().absarc(Math.cos(a) * r * 0.67, Math.sin(a) * r * 0.67, r * 0.17, 0, T, true));
    }
    if (alesage) s.holes.push(new THREE.Path().absarc(0, 0, alesage, 0, T, true));
    return new THREE.ExtrudeGeometry(s, { depth: e, bevelEnabled: false, curveSegments: 8 }).translate(0, 0, -e / 2);
  };
  const xp = crank.x;
  const yp = crank.y;
  arbre.position.set(essieu, 0.14, 0);
  surArbre(roueDentee(DENTS[0], RC, { trous: 6, alesage: 0.02 }), M.acier, ZC);
  // Porte-couronne fendu, serré sur l'arbre, et ses six vis.
  surArbre(tourner([[0.029, -0.016], [0.029, -0.0035], [0.043, -0.0035], [0.043, -0.0022]], 30), M.moteur, ZC);
  surArbre(tourner([[0.0395, 0.002], [0.0395, 0.0052], [0.0385, 0.006], [0.029, 0.006], [0.029, 0.018], [0.02, 0.018]], 30), M.moteur, ZC);
  for (let k = 0; k < 6; k++) surArbre(boulon(V(0.0345 * Math.cos((k / 6) * T + 0.5), 0.0345 * Math.sin((k / 6) * T + 0.5), 0.0055), Z_, 0.0042, { rondelle: 0 }), M.acier, ZC);
  pignon.position.set(xp, yp, ZC);
  pignon.add(creer(roueDentee(DENTS[1], RP, { alesage: 0.009 }), M.acier, 0, 0, 0));
  // Cloche de l'embrayage centrifuge, entre le pignon et le carter.
  pignon.add(creer(tourner([[0.0405, 0.008], [0.042, 0.0095], [0.042, 0.027], [0.0405, 0.0285], [0.02, 0.0285]], 36), M.acier, 0, 0, 0));
  pignon.add(creer(tourner([[0.018, 0.004], [0.018, 0.0085], [0.0405, 0.0085]].reverse(), 36), M.moteur, 0, 0, 0));
  pignon.add(creer(rond(0.0095, 0.06, 16), M.acier, 0, 0, 0.018), creer(boulon(V(0, 0, -0.0045), Z_.clone().negate(), 0.0085, { rondelle: 0.0145, filet: 0.004 }), M.acier, 0, 0, 0));

  // Arbre arrière plein : clavettes, bagues d'arrêt à vis, qui rendent la rotation
  // lisible, et gorges d'usure près des paliers.
  surArbre(rond(0.02, 1.2, 56), M.acier);
  for (const [z, bague] of [[-0.335, -0.392], [0.02, 0.095]]) {
    surArbre(moulee(0.008, 0.007, 0.08, 0.002).translate(0, 0.0195, 0), M.moteur, z);
    surArbre(tourner([[0.02, -0.008], [0.0285, -0.008], [0.0295, -0.007], [0.0295, 0.007], [0.0285, 0.008], [0.02, 0.008]], 28), M.moteur, bague);
    surArbre(boulon(V(0, 0.0292, 0), Y_, 0.0042, { rondelle: 0 }), M.acier, bague);
  }

  // Contour de la chaîne : deux brins et deux arcs.
  const d = Math.hypot(xp - essieu, yp - 0.14);
  const montee = Math.atan2(yp - 0.14, xp - essieu);
  const beta = Math.acos((RC - RP) / d);
  const arc = (cx, cy, r, a0, a1, n) => Array.from({ length: n + 1 }, (_, i) => {
    const a = a0 + ((a1 - a0) * i) / n;
    return V(cx + r * Math.cos(a), cy + r * Math.sin(a), ZC);
  });
  const tourChaine = [...arc(essieu, 0.14, RC, montee + beta, montee + T - beta, 30), ...arc(xp, yp, RP, montee - beta, montee + beta, 14)];
  const chaine = construireChaine(tourChaine, PAS, M.moteur, [0.0095, 0.0125]);
  // Protège-chaîne : bandeau qui suit le brin du haut et coiffe les deux pignons, joue
  // côté siège. Il laisse l'arrière ouvert pour le graissage.
  {
    const j = 0.0155;
    const [grand, petit] = [V(essieu, 0.14, ZC), V(xp, yp, ZC)];
    const dessus = [...arc(essieu, 0.14, RC + j, montee + beta + 0.95, montee + beta, 16), ...arc(xp, yp, RP + j + 0.004, montee + beta, montee - 0.75, 12)];
    const creux = dessus.map((p, i) => p.clone().add((i < 17 ? grand : petit).clone().sub(p).setLength(i < 17 ? 0.03 : 0.024))).reverse();
    const joue = new THREE.Shape([...dessus, ...creux].map((p) => new THREE.Vector2(p.x, p.y)));
    poser(new THREE.ExtrudeGeometry(joue, { depth: 0.002, bevelEnabled: false }), M.plastique, 0, 0, ZC - 0.0165);
    const pos = [];
    const idx = [];
    // Bandeau épais : dessus, dessous et chants.
    const section = [[0, -0.0165], [0, 0.0125], [-0.0022, 0.0125], [-0.0022, -0.0165], [0, -0.0165]];
    dessus.forEach((p, i) => {
      const a = dessus[Math.max(0, i - 1)];
      const b = dessus[Math.min(dessus.length - 1, i + 1)];
      const n = V(-(b.y - a.y), b.x - a.x, 0).normalize();
      for (const [h, z] of section) pos.push(p.x + n.x * h, p.y + n.y * h, ZC + z);
      if (i) for (let k = 1; k < 5; k++) {
        const q = i * 5 + k;
        idx.push(q - 6, q - 5, q - 1, q - 5, q, q - 1);
      }
    });
    const bandeau = new THREE.BufferGeometry();
    bandeau.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    bandeau.setIndex(idx);
    // Lisse dans la longueur, arêtes vives en travers.
    poser(toCreasedNormals(bandeau, 0.6), M.plastique);
    // Patte boulonnée sur le carter.
    // sous la vis arrière du plan de joint, qu'elle partage.
    const [xv, yv, face] = [X - 0.092, 0.208, Z - 0.0615];
    const [g, p] = [dessus[16], dessus[17]];
    const y = THREE.MathUtils.lerp(g.y, p.y, (xv - 0.01 - g.x) / (p.x - g.x)) + 0.0005; // le bandeau monte vers l'arrière
    poser(tole([[ZC - 0.0155, y], [face - 0.003, y], [face - 0.003, yv - 0.011], [face, yv - 0.011], [face, y + 0.003], [ZC - 0.0155, y + 0.003]], 0.02, [], 0.001).rotateY(-Math.PI / 2).translate(xv + 0.01, 0, 0), M.acier);
    poser(new THREE.CylinderGeometry(0.0078, 0.0078, 0.005, 12), M.plastique, xv, y - 0.0025, ZC - 0.002);
    visser(xv, y + 0.003, ZC - 0.002, Y_, 0.0046, { rondelle: 0.0078 });
    visser(xv, yv + 0.001, face - 0.003, Z_.clone().negate(), 0.0052);
  }

  // Frein à gauche du siège. Disque percé monté sur son porte-disque : il tourne avec
  // l'arbre. L'étrier à deux pistons est boulonné à une patte soudée au longeron.
  const cercle = (x, y, r, n, Forme) => new Forme().setFromPoints(Array.from({ length: n }, (_, k) => new THREE.Vector2(x + Math.cos((k / n) * T) * r, y + Math.sin((k / n) * T) * r)));
  const disque = cercle(0, 0, 0.082, 72, THREE.Shape);
  disque.holes.push(cercle(0, 0, 0.046, 36, THREE.Path));
  for (let k = 0; k < 30; k++) {
    const r = [0.056, 0.0645, 0.073][k % 3];
    disque.holes.push(cercle(Math.cos((k / 30) * T) * r, Math.sin((k / 30) * T) * r, 0.0036, 8, THREE.Path));
  }
  surArbre(new THREE.ExtrudeGeometry(disque, { depth: 0.0052, bevelEnabled: false }).translate(0, 0, -0.0026), M.acier, ZF);
  // Porte-disque à six bras, décolleté noir.
  const etoile = new THREE.Shape();
  for (let k = 0; k < 6; k++) {
    for (const [f, r] of [[-0.5, 0.031], [-0.24, 0.036], [-0.17, 0.0535], [0.17, 0.0535], [0.24, 0.036]]) {
      const a = ((k + f) / 6) * T;
      if (k || f > -0.5) etoile.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      else etoile.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    }
  }
  surArbre(new THREE.ExtrudeGeometry(etoile, { depth: 0.0045, bevelEnabled: true, bevelThickness: 0.0008, bevelSize: 0.0008, bevelSegments: 1 }).translate(0, 0, 0.0036), M.moteur, ZF);
  surArbre(tourner([[0.02, -0.014], [0.0285, -0.014], [0.0295, -0.013], [0.0295, 0.021], [0.0285, 0.022], [0.02, 0.022]], 30), M.moteur, ZF);
  for (let k = 0; k < 6; k++) surArbre(boulon(V(0.0495 * Math.cos((k / 6) * T), 0.0495 * Math.sin((k / 6) * T), 0.0088), Z_, 0.0036, { rondelle: 0 }), M.acier, ZF);

  // Étrier, dans un repère tourné vers l'arrière et le haut : x suit le rayon.
  const versEtrier = (Math.PI * 5) / 6;
  const place = new THREE.Matrix4().makeRotationZ(versEtrier).setPosition(essieu, 0.14, ZF);
  const surEtrier = (geo, mat, rayon, t, z) => poser(geo.translate(rayon, t, z).applyMatrix4(place), mat);
  for (const c of [-1, 1]) {
    // Demi-corps en fonderie : bloc, bossage du cylindre, bouchon et vis de purge.
    surEtrier(tole([[0.0565, -0.034], [0.086, -0.04], [0.102, -0.03], [0.102, 0.03], [0.086, 0.04], [0.0565, 0.034]], 0.0165, [], 0.007), M.fonte, 0, 0, c > 0 ? 0.0078 : -0.0243);
    for (const t of [-0.0155, 0.0155]) {
      surEtrier(tourner(c > 0 ? [[0.0142, 0], [0.0142, 0.005], [0.0125, 0.0068], [0.0095, 0.0068], [0.009, 0.0055], [0, 0.0055]] : [[0.0142, 0], [0.0142, 0.005], [0.0125, 0.0068], [0.0095, 0.0068], [0.009, 0.0055], [0, 0.0055]], 24).rotateX(c > 0 ? 0 : Math.PI), M.fonte, 0.0715, t, c * 0.0238);
    }
    surEtrier(tole(rectangle(0.026, 0.062), 0.0028, [], 0.004), M.acier, 0.0695, 0, c > 0 ? 0.005 : -0.0078); // support de plaquette
    surEtrier(new THREE.BoxGeometry(0.022, 0.056, 0.0016), M.plastique, 0.0685, 0, c * 0.0041); // garniture
    for (const t of [-0.026, 0.026]) surEtrier(boulon(V(0, 0, 0), V(0, 0, c), 0.0052, { rondelle: 0.0078, filet: c < 0 ? 0.003 : 0 }), M.acier, 0.0935, t, c * 0.0243);
  }
  for (const t of [-0.024, 0.024]) surEtrier(moulee(0.014, 0.022, 0.018, 0.003), M.fonte, 0.0955, t, 0); // ponts
  surEtrier(entre(V(0, 0, 0), V(0.013, 0.004, 0), 0.0031, 8), M.acier, 0.1, 0.012, 0.016); // purge
  // Raccord banjo de la durite : elle arrive du longeron (voir chassis.js).
  const banjo = V(0.1005, -0.008, -0.016).applyMatrix4(place);
  const versBanjo = V(1, 0, 0).applyAxisAngle(Z_, versEtrier);
  poser(boulon(banjo, versBanjo, 0.0058, { rondelle: 0.0082 }), M.acier);
  // Patte soudée au longeron : elle prend l'étrier par l'arrière.
  poser(tole([[-0.02, -0.04], [0.026, -0.04], [0.02, 0.006], [-0.002, 0.036], [-0.024, 0.036]], 0.006, [], 0.006), M.cadre, essieu - 0.069, 0.1115, ZF - 0.0315);
  surEtrier(moulee(0.05, 0.02, 0.0055, 0.002), M.acier, 0.064, 0.031, -0.0285);
  for (const rayon of [0.047, 0.081]) surEtrier(boulon(V(0, 0, 0), V(0, 0, -1), 0.005, { rondelle: 0.0076 }), M.acier, rayon, 0.031, -0.0312);

  // Paliers : corps en fonte à graisseur, roulement, chape soudée au longeron.
  for (const c of [-1, 1]) {
    const z = c * 0.44;
    poser(tourner([[0.0205, -0.018], [0.0255, -0.018], [0.0262, -0.0155], [0.0262, -0.0125], [0.033, -0.0125], [0.0355, -0.01], [0.0355, 0.01], [0.033, 0.0125], [0.0262, 0.0125], [0.0262, 0.0155], [0.0255, 0.018], [0.0205, 0.018]], 36), M.fonte, essieu, 0.14, z);
    for (const s of [-1, 1]) poser(tourner([[0.0255, 0.0181], [0.0215, 0.0178]], 30).rotateX(s > 0 ? 0 : Math.PI), M.moteur, essieu, 0.14, z);
    poser(tole([[-0.05, 0], [0.05, 0], [0.05, 0.034], [0.036, 0.05], [0.03, 0.034], [0, 0.018], [-0.03, 0.034], [-0.036, 0.05], [-0.05, 0.034]], 0.006, [], 0.004), M.cadre, essieu, 0.084, z - 0.021 * c - 0.003);
    poser(entre(V(0, 0.034, 0), V(0, 0.043, 0), 0.003, 8), M.acier, essieu, 0.14, z);
    for (const dx of [-0.036, 0.036]) visser(essieu + dx, 0.109, z + c * 0.006, V(0, 0, c), 0.0055, { filet: 0.004 });
    poser(moulee(0.1, 0.022, 0.024, 0.005), M.fonte, essieu, 0.109, z - c * 0.006);
    for (const x of [essieu - 0.036, essieu + 0.036]) {
      const [p, q] = [V(x, 0.075, c * 0.27), V(x, 0.092, c * 0.421)];
      poser(entre(p, q, 0.0115, 18), M.cadre);
      poser(soudure(p, q, 0.0115, p, X_, 0.017), M.cadre);
    }
  }
  return { pieces, arbre, pignon, chaine, rayonCouronne: RC, rapport: DENTS[0] / DENTS[1], banjo, carburateur: V(carbu.x + 0.004, carbu.y + 0.038, carbu.z - 0.014) };
}
