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
import { FIXATIONS, appuiSiege, construireSiege, usureSiege } from "./siege.js";
import { construireCentreVolant, construireJante } from "./volant.js";
import { construireRoue } from "./roues.js";
import { construireCarrosserie } from "./carrosserie.js";
import { construireCeinture } from "./ceinture.js";
import { construireChassis } from "./chassis.js";
import { alleger } from "./decoupe.js";
import { boulon, cintrer, entre as barre, profiler, projeter, rectangle, repere, reunir, salir, soudure, tole, tourner } from "./outils.js";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";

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
    // Sans texture, ou avec une salissure projetée plus tard, les coordonnées de
    // texture ne servent pas ; les retirer rend les pièces compatibles entre elles.
    if (o.material.userData.projete || (!o.material.map && !o.material.normalMap)) g.deleteAttribute("uv");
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

// Salissures, une fois toutes les pièces réunies : texture projetée et teinte par
// sommet. Seules les pièces fixes du châssis s'assombrissent selon leur hauteur.
function vieillir(groupe, chassis) {
  groupe.traverse((o) => {
    if (!o.isMesh || !o.material.userData.projete) return;
    if (!o.isInstancedMesh) o.geometry = projeter(o.geometry);
    if (o.material.vertexColors) salir(o.geometry, o.parent === chassis && !o.isInstancedMesh);
  });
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

// Pente du bas de la vue du pilote : regard horizontal, demi-champ de 36° et 6° de marge.
const BAS_DU_CHAMP = Math.tan((42 * Math.PI) / 180);

// Tend un maillage de longueur 1, d'axe y, entre deux points.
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
  const matNoir = M.plastique;
  const matAcier = M.acier;
  const matCombi = M.combinaison;
  const matGant = M.gant;
  matGant.vertexColors = true; // empiècements du gant (voir gant.js)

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
  const V = (x, y, z) => new THREE.Vector3(x, y, z);

  // Pédales : axe, patin contre la plante du pied, téton de commande. Le talon s'appuie
  // devant la traverse avant, semelle redressée de 68°.
  const PENTE = 1.187;
  const pedalier = (cote) => {
    const appuiTalon = V(0.656, 0.097, cote * 0.2);
    const surPied = (x, y) => V(x, y, 0).applyAxisAngle(V(0, 0, 1), PENTE).add(appuiTalon);
    const axePedale = V(0.76, 0.075, cote * 0.2);
    const plante = surPied(0.185, -0.0085).sub(axePedale).setZ(0);
    // Course en radians : le frein d'un kart est ferme, le gaz plus long.
    const repos = cote < 0 ? 0.05 : 0.08;
    const course = cote < 0 ? 0.13 : 0.2;
    const teton = plante.clone().multiplyScalar(0.27);
    // Place de l'embout à mi-course : la commande en part.
    const embout = teton.clone().applyAxisAngle(V(0, 0, 1), repos - course / 2).add(axePedale).setZ(cote * 0.27);
    return { appuiTalon, surPied, axePedale, plante, repos, course, teton, embout };
  };

  // Moteur à droite du siège, échappement, chaîne et frein (voir moteur.js).
  const transmission = piecesMoteur(M, -b);
  for (const piece of transmission.pieces) chassis.add(piece);
  // Cadre, plancher, train avant, réservoir et commandes (voir chassis.js).
  chassis.add(...construireChassis(M, { a, b, banjo: transmission.banjo, carburateur: transmission.carburateur, pedale: (cote) => pedalier(cote).embout }));

  // Haubans et pattes du siège, boulonnés à travers la coque sur de grandes rondelles.
  for (const cote of [-1, 1]) {
    const fixer = (geo, mat) => chassis.add(new THREE.Mesh(geo, mat));
    FIXATIONS.forEach((ou, i) => {
      const { point: appui, normale } = appuiSiege(ou, cote);
      const sur = (d) => appui.clone().addScaledVector(normale, d);
      const pose = (d, vers) => repere(sur(d), normale, vers);
      // Rondelle large en caoutchouc, platine, boulon ; dedans, la tête plate de la vis.
      if (i === 0) {
        // Dossier : le gauche rejoint le palier de l'arbre ; le droit descend au
        // longeron, entre la couronne et le silencieux.
        const bas = cote < 0 ? V(-b - 0.004, 0.171, cote * 0.44) : V(-0.535, 0.075, cote * 0.27);
        fixer(tourner([[0.021, 0], [0.021, 0.004], [0.019, 0.006], [0, 0.006]], 28).applyMatrix4(pose(0)), matNoir);
        fixer(tole(rectangle(0.044, 0.04), 0.0045, [], 0.01).applyMatrix4(pose(0.006, V(0, 1, 0))), matAcier);
        fixer(boulon(sur(0.0105), normale, 0.0072, { rondelle: 0.0135, filet: 0.004 }), matAcier);
        // Le hauban est aplati et rabattu sous la platine : il part de son bord bas.
        const depart = sur(0.0125).addScaledVector(V(0, -1, 0).addScaledVector(normale, normale.y).normalize(), 0.018);
        // Le droit est cintré vers l'extérieur pour contourner le protège-chaîne.
        fixer(profiler(cote < 0 ? [depart, bas] : cintrer([depart, V(-0.425, 0.285, 0.2625), bas], 0.05), 0.0095, 14), M.cadre);
        if (cote > 0) fixer(soudure(bas, V(-0.425, 0.285, 0.2625), 0.0095, V(bas.x, 0.075, 0.27), V(1, 0, 0), 0.017), M.cadre);
        else {
          fixer(tole([[-0.016, 0], [0.016, 0], [0.013, 0.03], [-0.013, 0.03]], 0.006, [], 0.005).translate(bas.x, 0.158, bas.z - 0.003), M.cadre);
        }
      } else {
        // Assise : patte soudée au longeron, rondelle épaisse contre la coque.
        fixer(tourner([[0.0185, 0], [0.0185, 0.003], [0.017, 0.0045], [0, 0.0045]], 26).applyMatrix4(pose(0)), matNoir);
        fixer(boulon(sur(0.0078), normale, 0.0068, { rondelle: 0.012 }), matAcier);
        const p = sur(0.006);
        const q = V(p.x, 0.083, cote * 0.256);
        fixer(tole([[-0.016, -0.014], [p.distanceTo(q), -0.014], [p.distanceTo(q), 0.014], [-0.016, 0.014]], 0.0035, [], 0.006).applyMatrix4(new THREE.Matrix4().makeBasis(q.clone().sub(p).normalize(), V(-cote, 0, 0).multiplyScalar(-1), q.clone().sub(p).normalize().cross(V(cote, 0, 0))).setPosition(p)), matAcier);
      }
    });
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
      chassis.add(new THREE.Mesh(ceinture.insert(milieu - demiL, milieu + demiL, biais), M.bande));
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
      for (const y of HAUTEURS_VIS) surCeinture(new THREE.CylinderGeometry(0.0065, 0.0065, 0.004, 6).rotateZ(Math.PI / 2), matAcier, s, y, e + 0.005);
      vis(s);
    }
  }
  // Nez et pontons (voir carrosserie.js).
  chassis.add(...construireCarrosserie(M, { limite: a + 0.396 }));
  // Carénage de direction et numéro (voir carenage.js), porté par la traverse.
  chassis.add(...construireCarenage(M, { appuis: V(a - 0.02, 0.1, 0) }));

  // Siège baquet, entièrement devant l'arbre arrière (voir siege.js).
  chassis.add(construireSiege(M.baquet), new THREE.Mesh(usureSiege(), M.decor));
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
    // Fusée : moyeu de pivot à graisseur, axe de la roue et sa bague d'appui, bras de
    // direction forgé, soudés ensemble ; rotule boulonnée au bout du bras.
    // La rotule est en dedans du pneu, et le bras passe au-dessus de la traverse.
    const rotule = V(-0.09, 0.004, -cote * 0.026);
    const pieceDe = (mat, ...geos) => pivot.add(new THREE.Mesh(reunir(geos), mat));
    const debut = V(0, 0, cote * 0.01);
    const bout = V(0, 0, cote * 0.075);
    const sousBras = V(-0.012, 0.004, -cote * 0.0035);
    pieceDe(
      matAcier,
      tourner([[0.0165, -0.0305], [0.0195, -0.0305], [0.0205, -0.029], [0.0205, 0.029], [0.0195, 0.0305], [0.0165, 0.0305]], 32).rotateX(-Math.PI / 2),
      barre(debut, bout, 0.0105, 22),
      barre(V(0, 0, cote * 0.0185), V(0, 0, cote * 0.0235), 0.0165, 26),
      soudure(debut, bout, 0.0105, V(0, 0, 0), V(0, 1, 0), 0.0205),
      // Bras : plat épais, pincé vers la rotule.
      barre(sousBras, rotule.clone().add(V(0.01, 0.0005, cote * 0.003)), 0.0088, 16, 0.0072),
      soudure(sousBras, rotule, 0.0088, V(0, 0, 0), V(0, 1, 0), 0.0205),
      tourner([[0.0118, -0.0045], [0.0122, -0.003], [0.0122, 0.003], [0.0118, 0.0045], [0, 0.0045]], 20).rotateX(-Math.PI / 2).translate(rotule.x, rotule.y - 0.0115, rotule.z),
      new THREE.SphereGeometry(0.0088, 14, 10).translate(rotule.x, rotule.y, rotule.z),
      boulon(rotule.clone().add(V(0, 0.0095, 0)), V(0, 1, 0), 0.0056, { rondelle: 0, filet: 0.0025 }),
      barre(V(rotule.x, rotule.y - 0.016, rotule.z), V(rotule.x, rotule.y + 0.012, rotule.z), 0.003, 10),
      boulon(V(rotule.x, rotule.y - 0.016, rotule.z), V(0, -1, 0), 0.0052, { rondelle: 0 }),
      barre(V(0.019, 0.014, -cote * 0.004), V(0.0265, 0.0155, -cote * 0.006), 0.0026, 8),
    );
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
    const r = roue({ rayon: 0.14, largeur: 0.165, moyeu: [0.029, -0.08, 0.0225], arbre: 0.0195 }, cote);
    r.position.set(-b, 0.14, (cote * cfg.chassis.voie) / 2);
    chassis.add(r);
    roues.push(r);
  }

  // Direction : volant et écran du tableau de bord. La colonne et ses paliers sont dans
  // chassis.js ; elle s'arrête dans le moyeu, derrière la platine.
  const centreVolant = new THREE.Vector3(0.2, 0.5, 0);
  const versPilote = new THREE.Vector3(-0.62, 0.78, 0).normalize();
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
  levier.add(
    new THREE.Mesh(tole([[-0.02, 0.014], [-0.021, -0.046], [-0.012, -0.054], [0.012, -0.054], [0.021, -0.046], [0.02, 0.014]], 0.006, [], 0.008).translate(0, 0, -0.003), matAcier),
    new THREE.Mesh(tourner([[0.0108, -0.011], [0.0185, -0.011], [0.0195, -0.01], [0.0195, 0.01], [0.0185, 0.011], [0.0108, 0.011]], 26), matAcier),
    new THREE.Mesh(soudure(V(0, 0, 0), V(0, 0, 1), 0.0195, V(0, 0, 0), V(0, 1, 0), 0.0035, 0.0022), matAcier),
  );
  const rotulesLevier = [-1, 1].map((cote) => {
    const bille = new THREE.Mesh(new THREE.SphereGeometry(0.0105, 10, 8), matAcier);
    bille.position.set(cote * 0.011, -0.042, 0.006);
    const ancre = new THREE.Object3D();
    ancre.position.copy(bille.position);
    levier.add(bille, new THREE.Mesh(boulon(bille.position.clone().add(V(0, 0, -0.011)), V(0, 0, -1), 0.0052, { rondelle: 0 }), matAcier), new THREE.Mesh(barre(bille.position.clone().add(V(0, 0, -0.012)), bille.position.clone().add(V(0, 0, 0.012)), 0.003, 10), matAcier), ancre);
    return ancre;
  });
  fusionner(levier);
  // Biellettes : barre à deux embouts à rotule, réglée par ses contre-écrous. Elles
  // sont tendues à chaque image entre le levier et la fusée, sur une longueur presque
  // constante : les embouts ne se déforment pas.
  const LB = 0.41;
  const biellettes = [-1, 1].map(() => {
    const geos = [barre(V(0, 0.034, 0), V(0, LB - 0.034, 0), 0.0072, 16)];
    for (const [y0, s] of [[0, 1], [LB, -1]]) {
      const e = (h, k, r1, n, r2) => barre(V(0, y0 + s * h, 0), V(0, y0 + s * k, 0), r1, n, r2);
      geos.push(e(0.008, 0.034, 0.0042, 12), e(0.01, 0.02, 0.0066, 12), e(0.0285, 0.0335, 0.0076, 6), e(0.036, 0.046, 0.0086, 6));
      geos.push(new THREE.SphereGeometry(0.0122, 16, 12).translate(0, y0, 0));
    }
    const t = new THREE.Mesh(reunir(geos).translate(0, -LB / 2, 0).scale(1, 1 / LB, 1), matAcier);
    chassis.add(t);
    return t;
  });
  // Jante gainée ; platine, moyeu et écran sont dans volant.js.
  construireJante(volant, M);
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
    const { appuiTalon, surPied, axePedale, plante, repos, course, teton } = pedalier(cote);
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
    // Pédale : tige cintrée et patin percé face à la plante du pied, sur un axe tenu par
    // le longeron. Un téton reçoit la commande.
    const pedale = new THREE.Group();
    pedale.position.copy(axePedale);
    const patinVers = new THREE.Matrix4().makeRotationZ(PENTE - Math.PI / 2).setPosition(plante);
    const surPatin = (g) => g.applyMatrix4(patinVers);
    const pan = tole([[-0.035, -0.045], [0.035, -0.045], [0.033, 0.045], [-0.033, 0.045]], 0.005, [[-0.018, -0.014, 0.0055], [0.018, -0.014, 0.0055], [-0.018, 0.014, 0.0055], [0.018, 0.014, 0.0055]], 0.01).rotateY(Math.PI / 2).translate(-0.006, 0, 0);
    const pieces = [
      surPatin(pan),
      // Bord rabattu et picots antidérapants.
      surPatin(moulee(0.014, 0.004, 0.066, 0.0015, matAcier).geometry.translate(0.001, 0.0445, 0)),
      ...[-0.031, 0, 0.031].map((h) => surPatin(moulee(0.0035, 0.0055, 0.058, 0.0015, matAcier).geometry.translate(-0.0068, h, 0))),
      barre(V(0, 0, 0), plante.clone().multiplyScalar(0.86), 0.0082, 18),
      surPatin(tole([[-0.004, -0.02], [0.016, -0.034], [0.016, -0.046], [-0.004, -0.046]].reverse(), 0.004, [], 0.002).translate(0, 0.012, -0.002)),
      barre(teton, teton.clone().setZ(cote * 0.074), 0.0045, 12),
      tourner([[0.0082, -0.017], [0.0142, -0.017], [0.015, -0.016], [0.015, 0.016], [0.0142, 0.017], [0.0082, 0.017]], 26),
      soudure(V(0, 0, 0), plante, 0.0082, V(0, 0, 0), V(0, 0, 1), 0.015),
      // Embout de la commande, tenu par le téton et sa goupille.
      new THREE.SphereGeometry(0.0082, 14, 10).translate(teton.x, teton.y, cote * 0.07),
      tourner([[0.0075, -0.0012], [0.0075, 0.0012], [0, 0.0012]], 14).translate(teton.x, teton.y, cote * 0.0605),
    ];
    pedale.add(new THREE.Mesh(reunir(pieces), matAcier));
    // Ressort de rappel, enroulé sur le moyeu.
    const spires = Array.from({ length: 61 }, (_, k) => V(0.0172 * Math.cos(k * 0.5236), 0.0172 * Math.sin(k * 0.5236), -cote * (0.014 - k * 0.00044)));
    pedale.add(new THREE.Mesh(profiler(spires, 0.0011, 5), M.moteur));
    fusionner(pedale);
    chassis.add(pedale);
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
  const animes = [...bras, ...avantBras, ...manchettes, ...coudes, ...deltoides, ...biellettes, ...pieds.map((p) => p.jambe), transmission.chaine.maillage];
  fusionner(chassis, animes);
  fusionner(volant, [...mains, dalle]);
  vieillir(groupe, chassis);

  // Pièces du kart rangées pour la carte graphique (voir decoupe.js). Une pièce est hors
  // champ si elle est sous le bord bas de la vue du pilote, marge comprise.
  const [xOeil, yOeil] = cfg.camera.oeil;
  const sousLeChamp = ([, , , x, y]) => y < yOeil - 0.06 - BAS_DU_CHAMP * (x - xOeil);
  const entiers = new Set([...mains, ...manchettes, dalle, transmission.chaine.maillage]);
  const aRanger = [];
  chassis.traverse((o) => o.isMesh && !entiers.has(o) && aRanger.push(o));
  for (const o of aRanger) alleger(o, o.parent === chassis && !animes.includes(o) ? sousLeChamp : null);

  chassis.traverse((o) => {
    if (o.isMesh) o.castShadow = ombres && o.userData.ombre !== 0 && o.material !== M.decor;
    // Dessiné avant le décor : ce que le kart cache n'est alors pas calculé.
    if (o.isMesh && !o.material.transparent) o.renderOrder = -2;
  });
  // Le plus près de l'œil d'abord : volant, mains, bras et jambes cachent le reste.
  for (const pres of [volant, ...animes]) pres.traverse((o) => o.renderOrder === -2 && (o.renderOrder = -3));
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
