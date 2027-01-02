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
//   pieds           pédale, chaussure et cheville de chaque côté (frein, gaz)
//   ecran           { canvas, ctx, texture } : tableau de bord
//   vueExterieure   objets à masquer en vue cockpit (casque)
//   corps, gants    peau du pilote et ses articulations (corps.js, gant.js)
//   mains, poignets repères fixés au volant, que suivent gants et bras

import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { materiauxKart } from "../render/materiaux.js";
import { piecesMoteur } from "./moteur.js";
import { construireCasque } from "./casque.js";
import { construireCorps } from "./corps.js";
import { POIGNET, construireGants } from "./gant.js";
import { longueurTibia } from "./bras.js";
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
    if (!o.isInstancedMesh) o.geometry = projeter(o.geometry, 0.25, Boolean(o.parent.userData.teinte));
    if (o.material.vertexColors) {
      salir(o.geometry, o.parent === chassis && !o.isInstancedMesh);
      // Nuance propre à un ensemble : tous les aciers n'ont pas le même aspect.
      const c = o.geometry.attributes.color;
      const t = o.parent.userData.teinte;
      if (t) for (let i = 0; i < c.count; i++) c.setXYZ(i, c.getX(i) * t[0], c.getY(i) * t[1], c.getZ(i) * t[2]);
    }
  });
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

  // Pare-chocs enveloppant d'un seul tenant, comme sur un kart de location.
  const ceinture = construireCeinture({ avant: a + 0.466, arriere: -b - 0.366, demi: cfg.chassis.largeur / 2, rayon: 0.216, essieu: -b });
  // Bout d'une patte avant : noyé dans le plot de caoutchouc, derrière la ceinture.
  const patteAvant = (cote) => {
    const q = ceinture.situer(ceinture.reperes.avant + cote * 0.3);
    const e = ceinture.epaisseur(q) + 0.006;
    return V(q.x - q.nx * e, 0.13, q.z - q.nz * e);
  };

  // Moteur à droite du siège, échappement, chaîne et frein (voir moteur.js).
  const transmission = piecesMoteur(M, -b);
  for (const piece of transmission.pieces) chassis.add(piece);
  // Cadre, plancher, train avant, réservoir et commandes (voir chassis.js).
  chassis.add(...construireChassis(M, { a, b, patteAvant, patteFlanc: ceinture.interieurFlanc(0.1) + 0.01, banjo: transmission.banjo, carburateur: transmission.carburateur, pedale: (cote) => pedalier(cote).embout }));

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
        fixer(boulon(sur(0.0105), normale, 0.0072, { rondelle: 0.0135, filet: 0.004 }), M.zinc);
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
        fixer(boulon(sur(0.0078), normale, 0.0068, { rondelle: 0.012 }), M.zinc);
        const p = sur(0.006);
        const q = V(p.x, 0.083, cote * 0.256);
        fixer(tole([[-0.016, -0.014], [p.distanceTo(q), -0.014], [p.distanceTo(q), 0.014], [-0.016, 0.014]], 0.0035, [], 0.006).applyMatrix4(new THREE.Matrix4().makeBasis(q.clone().sub(p).normalize(), V(-cote, 0, 0).multiplyScalar(-1), q.clone().sub(p).normalize().cross(V(cote, 0, 0))).setPosition(p)), matAcier);
      }
    });
  }

  // La ceinture, ses bandes et ses pattes de fixation au châssis.
  {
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
      m.position.set(q.x - q.nx * retrait, ceinture.hausse(q, y), q.z - q.nz * retrait);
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
      for (const y of HAUTEURS_VIS) surCeinture(boulon(V(0, 0, 0), V(-1, 0, 0), 0.0066, { rondelle: 0.0112, filet: 0.004 }), M.zinc, s, y, e + 0.004);
      vis(s);
    }
  }
  // Nez et pontons (voir carrosserie.js).
  chassis.add(...construireCarrosserie(M, { limite: ceinture.interieur, flanc: ceinture.interieurFlanc }));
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

  // Pilote. Les mains suivent le volant ; gants et bras s'y plient à chaque
  // image (voir affichage.js).
  const mains = [];
  const poignets = []; // où s'arrête l'avant-bras
  for (const cote of [-1, 1]) {
    const main = new THREE.Object3D();
    const poignet = new THREE.Object3D();
    poignet.position.set(cote * POIGNET[0], POIGNET[1], POIGNET[2]);
    main.add(poignet);
    poignets.push(poignet);
    main.position.set(cote * 0.15, 0, 0);
    volant.add(main);
    mains.push(main);
  }
  // Sans ombres (profil Performance), la planche de la combinaison est deux
  // fois moins fine.
  const corps = construireCorps(M.combinaison, { allege: !ombres });
  const gants = construireGants(M.gant);
  chassis.add(corps.maillage, gants.maillage);
  const pieds = []; // gauche : frein ; droite : gaz
  for (const cote of [-1, 1]) {
    // Le talon s'appuie devant la traverse avant ; la cheville passe au-dessus.
    const { appuiTalon, surPied, axePedale, plante, repos, course, teton } = pedalier(cote);
    const cheville = surPied(0.059, 0.124); // ourlet du pantalon, sur la tige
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
    pieds.push({ pedale, talon, suivi, cheville, tibia: longueurTibia(cheville), repos, course });
  }
  const casque = construireCasque(M);
  casque.position.set(-0.45, 0.83, 0);
  chassis.add(casque);

  fusionner(casque);
  const animes = [corps.maillage, gants.maillage, ...biellettes, transmission.chaine.maillage];
  fusionner(chassis, animes);
  fusionner(volant, [dalle]);
  vieillir(groupe, chassis);

  // Pièces du kart rangées pour la carte graphique (voir decoupe.js). Une pièce est hors
  // champ si elle est sous le bord bas de la vue du pilote, marge comprise.
  const [xOeil, yOeil] = cfg.camera.oeil;
  const sousLeChamp = ([, , , x, y]) => y < yOeil - 0.06 - BAS_DU_CHAMP * (x - xOeil);
  const entiers = new Set([corps.maillage, gants.maillage, dalle, transmission.chaine.maillage]);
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
    vueExterieure: [casque],
    corps,
    gants,
    mains,
    poignets,
    // Angle du volant pour un radian de braquage des roues.
    demultiplication: 2.6,
  };
}
