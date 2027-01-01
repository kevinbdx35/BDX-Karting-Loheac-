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
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

const boite = (l, h, p, mat) => new THREE.Mesh(new THREE.BoxGeometry(l, h, p), mat);

// Réunit en un seul maillage par matériau les pièces fixes posées directement
// dans `parent` : le kart est dessiné deux fois par image (rendu et ombres),
// chaque pièce séparée coûte donc deux appels de dessin. Les pièces animées
// ou masquables (`garder`) et les sous-groupes ne sont pas touchés.
function fusionner(parent, garder = []) {
  const parMateriau = new Map();
  for (const o of [...parent.children]) {
    if (!o.isMesh || garder.includes(o) || Array.isArray(o.material)) continue;
    o.updateMatrix();
    const g = o.geometry.clone().applyMatrix4(o.matrix);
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

  const matCoque = new THREE.MeshStandardMaterial({ color: 0xff5b2e, roughness: 0.45, metalness: 0.05 });
  const matNoir = new THREE.MeshStandardMaterial({ color: 0x17191c, roughness: 0.7 });
  const matAcier = new THREE.MeshStandardMaterial({ color: 0x8a9096, roughness: 0.35, metalness: 0.8 });
  const matPneu = new THREE.MeshStandardMaterial({ color: 0x141414, roughness: 0.95 });
  const matJante = new THREE.MeshStandardMaterial({ color: 0xc9ccd0, roughness: 0.4, metalness: 0.7 });
  const matCombi = new THREE.MeshStandardMaterial({ color: 0x2d3742, roughness: 0.85 });
  const matGant = new THREE.MeshStandardMaterial({ color: 0x0e0f11, roughness: 0.8 });
  const matCasque = new THREE.MeshStandardMaterial({ color: 0xeef2f4, roughness: 0.3 });

  const chassis = new THREE.Group();
  groupe.add(chassis);
  const poser = (maillage, x, y, z) => {
    maillage.position.set(x, y, z);
    chassis.add(maillage);
    return maillage;
  };

  // Châssis : longerons, plancher, pare-chocs enveloppants.
  for (const cote of [-1, 1]) poser(boite(1.5, 0.035, 0.035, matAcier), 0.08, 0.075, cote * 0.27);
  poser(boite(0.95, 0.012, 0.5, matNoir), 0.22, 0.062, 0);
  poser(boite(0.1, 0.1, 1.24, matNoir), a + 0.42, 0.13, 0);
  poser(boite(0.1, 0.1, 1.3, matNoir), -b - 0.32, 0.14, 0);
  for (const cote of [-1, 1]) {
    poser(boite(0.86, 0.1, 0.09, matNoir), 0.05, 0.13, cote * 0.68);
    poser(boite(0.8, 0.13, 0.22, matCoque), 0.05, 0.14, cote * 0.53);
  }
  // Carénage avant et plaque de direction.
  const nez = poser(boite(0.34, 0.14, 0.62, matCoque), a + 0.2, 0.16, 0);
  nez.rotation.z = 0.12;
  const plaque = poser(boite(0.035, 0.26, 0.3, matCoque), 0.47, 0.4, 0);
  plaque.rotation.z = 0.5;

  // Siège, moteur, réservoir.
  poser(boite(0.4, 0.04, 0.4, matNoir), -0.3, 0.11, 0);
  const dossier = poser(boite(0.045, 0.46, 0.4, matNoir), -0.56, 0.32, 0);
  dossier.rotation.z = 0.32;
  for (const cote of [-1, 1]) poser(boite(0.4, 0.2, 0.03, matNoir), -0.32, 0.2, cote * 0.2);
  poser(boite(0.3, 0.26, 0.24, matAcier), -0.3, 0.22, 0.4);
  poser(boite(0.2, 0.1, 0.2, matNoir), -0.3, 0.4, 0.4);
  poser(tube(new THREE.Vector3(-b, 0.14, -0.6), new THREE.Vector3(-b, 0.14, 0.6), 0.02, matAcier), 0, 0, 0).position.set(-b, 0.14, 0);

  // Roues. La géométrie est couchée : l'axe de rotation est z.
  const roues = [];
  const pivotsAvant = [];
  const roue = (rayon, largeur) => {
    const g = new THREE.Group();
    const pneu = new THREE.Mesh(new THREE.CylinderGeometry(rayon, rayon, largeur, 20), matPneu);
    pneu.rotation.x = Math.PI / 2;
    const jante = new THREE.Mesh(new THREE.CylinderGeometry(rayon * 0.58, rayon * 0.58, largeur * 1.02, 12), matJante);
    jante.rotation.x = Math.PI / 2;
    // Un rayon visible, pour que la rotation se lise.
    const rayonVisible = boite(rayon * 1.05, rayon * 0.22, largeur * 1.04, matNoir);
    g.add(pneu, jante, rayonVisible);
    g.traverse((o) => (o.castShadow = ombres));
    return g;
  };
  const voieAv = cfg.chassis.voie * 0.88;
  for (const cote of [-1, 1]) {
    const pivot = new THREE.Group();
    pivot.position.set(a, 0.125, (cote * voieAv) / 2);
    const r = roue(0.125, 0.13);
    pivot.add(r);
    chassis.add(pivot);
    pivotsAvant.push(pivot);
    roues.push(r);
  }
  for (const cote of [-1, 1]) {
    const r = roue(0.14, 0.2);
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
  const jante = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.017, 10, 32), matNoir);
  volant.add(jante);
  for (const angle of [0, Math.PI, -Math.PI / 2]) {
    const branche = boite(0.14, 0.03, 0.008, matAcier);
    branche.position.set(Math.cos(angle) * 0.075, Math.sin(angle) * 0.075, -0.004);
    branche.rotation.z = angle;
    volant.add(branche);
  }
  const moyeu = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.02, 20), matNoir);
  moyeu.rotation.x = Math.PI / 2;
  volant.add(moyeu);

  // Tableau de bord : petit écran fixé sur la colonne, juste au-dessus de la
  // jante du volant pour rester lisible depuis le siège.
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 128;
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const boitier = boite(0.19, 0.1, 0.022, matNoir);
  boitier.position.set(0, 0.225, -0.03);
  supportVolant.add(boitier);
  const dalle = new THREE.Mesh(new THREE.PlaneGeometry(0.17, 0.085), new THREE.MeshBasicMaterial({ map: texture, toneMapped: false }));
  dalle.position.set(0, 0.225, -0.018);
  supportVolant.add(dalle);

  // Pilote. Les mains suivent le volant ; les bras sont retendus à chaque image.
  const mains = [];
  for (const cote of [-1, 1]) {
    const main = new THREE.Mesh(new THREE.SphereGeometry(0.034, 14, 10), matGant);
    main.scale.set(1, 1.3, 1.05);
    main.position.set(cote * 0.15, 0.01, 0.012);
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
    chassis.add(tube(hanche, genou, 0.062, matCombi), tube(genou, pied, 0.05, matCombi));
    const chaussure = boite(0.2, 0.07, 0.09, matGant);
    chaussure.position.set(0.68, 0.14, cote * 0.2);
    chaussure.rotation.z = 0.7;
    chassis.add(chaussure);
  }
  const buste = boite(0.24, 0.48, 0.36, matCombi);
  buste.position.set(-0.47, 0.44, 0);
  buste.rotation.z = 0.28;
  const casque = new THREE.Mesh(new THREE.SphereGeometry(0.135, 18, 14), matCasque);
  casque.position.set(-0.45, 0.83, 0);
  const visiere = boite(0.05, 0.07, 0.2, matNoir);
  visiere.position.set(-0.335, 0.84, 0);
  chassis.add(buste, casque, visiere);

  fusionner(chassis, [...bras, ...avantBras, ...coudes, buste, casque, visiere]);
  fusionner(volant, mains);

  chassis.traverse((o) => {
    if (o.isMesh) o.castShadow = ombres;
  });

  return {
    groupe,
    chassis,
    volant,
    pivotsAvant,
    roues,
    rayons: [0.125, 0.125, 0.14, 0.14],
    ecran: { canvas, ctx: canvas.getContext("2d"), texture },
    vueExterieure: [buste, casque, visiere],
    mains,
    bras,
    avantBras,
    coudes,
    epaules,
    longueurBras: 0.76, // épaule au poignet, bras tendu
    // Angle du volant pour un radian de braquage des roues.
    demultiplication: 2.6,
  };
}
