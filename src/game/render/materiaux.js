// Matériaux du kart, en rendu physique (PBR). Chaque matériau porte un nom :
// `reglerMateriaux` parcourt un modèle et applique les réglages selon ce nom,
// ce qui vaut aussi pour un futur modèle de kart.
//
// Un kart de location a une carrosserie en plastique teinté et brillant, pas
// une peinture métallisée : peu de métal, mais une couche de vernis.

import * as THREE from "three";
import { reliefCuir, reliefPlastique, reliefTissu, textureBande, textureCeinture, textureCoque, texturePneu } from "./grain.js";

export function materiauxKart() {
  const cuir = reliefCuir();
  const cuirGant = cuir.clone();
  cuirGant.repeat.set(2, 2);
  const tissu = reliefTissu();
  const coque = textureCoque();
  const pente = (v) => new THREE.Vector2(v, v);
  const m = {
    // Plastique orange teinté dans la masse : base plus foncée et plus jaune que
    // la couleur perçue, peu de vernis. Sinon il rosit sous le ciel et rougit à
    // l'ombre.
    carrosserie: new THREE.MeshPhysicalMaterial({ color: 0xce5206, roughness: 0.48, metalness: 0, specularIntensity: 0.55, clearcoat: 1, clearcoatRoughness: 0.06 }),
    // Nez, pontons et carénage : le même plastique, griffé. Les toiles portent la
    // teinte et la rugosité finales.
    coque: new THREE.MeshPhysicalMaterial({ color: 0xffffff, map: coque.teinte, roughnessMap: coque.rugosite, roughness: 1, metalness: 0, specularIntensity: 0.55, clearcoat: 1, clearcoatRoughness: 0.06 }),
    casque: new THREE.MeshPhysicalMaterial({ color: 0xeef2f4, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.06 }),
    visiere: new THREE.MeshStandardMaterial({ color: 0x0b0d10, roughness: 0.12, metalness: 0.7 }),
    plastique: new THREE.MeshStandardMaterial({ color: 0x17191c, roughness: 0.7 }),
    // Ceinture de protection : plastique rayé.
    ceinture: new THREE.MeshStandardMaterial({ color: 0xffffff, map: textureCeinture(), normalMap: reliefPlastique(), normalScale: pente(0.5), roughness: 0.66, vertexColors: true }),
    // Ses bandes de couleur : plastique de la carrosserie, rayé.
    bande: new THREE.MeshPhysicalMaterial({ color: 0xd65808, map: textureBande(), roughness: 0.52, metalness: 0, specularIntensity: 0.55, clearcoat: 1, clearcoatRoughness: 0.06 }),
    acier: new THREE.MeshStandardMaterial({ color: 0x8a9096, roughness: 0.35, metalness: 0.8 }),
    jante: new THREE.MeshStandardMaterial({ color: 0xc9ccd0, roughness: 0.4, metalness: 0.7 }),
    moteur: new THREE.MeshStandardMaterial({ color: 0x3a3d41, roughness: 0.55, metalness: 0.6 }),
    // Aluminium coulé du moteur : clair, mat.
    fonte: new THREE.MeshStandardMaterial({ color: 0x777b7f, roughness: 0.62, metalness: 0.45 }),
    echappement: new THREE.MeshStandardMaterial({ color: 0x6b5d50, roughness: 0.5, metalness: 0.75 }),
    // Gomme : gris très foncé, jamais noir pur, et très rugueuse. La texture
    // éclaircit la bande de roulement, usée et poussiéreuse.
    pneu: new THREE.MeshStandardMaterial({ color: 0x454546, map: texturePneu(), roughness: 0.88 }),
    combinaison: new THREE.MeshStandardMaterial({ color: 0x2d3742, normalMap: tissu, normalScale: pente(0.9), roughness: 0.9 }),
    // Empiècements de couleur de la combinaison.
    combiVive: new THREE.MeshStandardMaterial({ color: 0xce5206, normalMap: tissu, normalScale: pente(0.7), roughness: 0.88 }),
    // Revêtement noir de la jante du volant.
    cuir: new THREE.MeshStandardMaterial({ color: 0x1d1e21, normalMap: cuir, normalScale: pente(0.7), roughness: 0.58 }),
    // Revêtement rouge de la jante du volant.
    grip: new THREE.MeshStandardMaterial({ color: 0x9c1f16, normalMap: cuir, normalScale: pente(0.6), roughness: 0.66 }),
    botte: new THREE.MeshStandardMaterial({ color: 0x24272c, roughness: 0.78 }),
    chaussure: new THREE.MeshStandardMaterial({ color: 0x24272c, roughness: 0.62, vertexColors: true }),
    // Gants clairs : ils se détachent du volant noir et rouge.
    gant: new THREE.MeshStandardMaterial({ color: 0x9da0a3, normalMap: cuirGant, normalScale: pente(0.35), roughness: 0.78 }),
  };
  for (const [nom, materiau] of Object.entries(m)) materiau.name = nom;
  m.carrosserie.userData.partVernis = 0.3;
  m.coque.userData.partVernis = 0.3;
  m.bande.userData.partVernis = 0.25;
  // Matières noires et mates : pas de reflet du ciel, invisible sur elles et
  // coûteux à calculer sur de grandes surfaces.
  for (const mat of [m.plastique, m.ceinture, m.pneu, m.combinaison, m.combiVive, m.cuir, m.grip, m.gant, m.botte, m.chaussure]) mat.userData.mat = true;
  return m;
}

const VERNIS = new Set(["carrosserie", "coque", "bande", "casque"]);

// Applique les réglages aux matériaux d'un modèle, d'après leur nom.
export function reglerMateriaux(objet, reglages, reflet = null, tour = null) {
  const vus = new Set();
  objet.traverse((o) => {
    for (const m of o.material ? [].concat(o.material) : []) {
      if (vus.has(m) || !m.isMeshStandardMaterial) continue;
      vus.add(m);
      if (VERNIS.has(m.name)) {
        m.clearcoat = reglages.vernis * (m.userData.partVernis ?? 1);
        m.clearcoatRoughness = reglages.vernisRugosite;
      }
      if (!m.userData.mat) {
        if (reflet && m.envMap !== reflet) {
          m.envMap = reflet;
          m.needsUpdate = true;
        }
        if (tour) m.envMapRotation.copy(tour);
        m.envMapIntensity = reglages.reflets;
      }
    }
  });
}
