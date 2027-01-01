// Matériaux du kart, en rendu physique (PBR). Chaque matériau porte un nom :
// `reglerMateriaux` parcourt un modèle et applique les réglages selon ce nom,
// ce qui vaut aussi pour un futur modèle de kart.
//
// Un kart de location a une carrosserie en plastique teinté et brillant, pas
// une peinture métallisée : peu de métal, mais une couche de vernis.

import * as THREE from "three";

export function materiauxKart() {
  const m = {
    carrosserie: new THREE.MeshPhysicalMaterial({ color: 0xff5b2e, roughness: 0.34, metalness: 0.05, clearcoat: 1, clearcoatRoughness: 0.06 }),
    casque: new THREE.MeshPhysicalMaterial({ color: 0xeef2f4, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.06 }),
    visiere: new THREE.MeshStandardMaterial({ color: 0x0b0d10, roughness: 0.12, metalness: 0.7 }),
    plastique: new THREE.MeshStandardMaterial({ color: 0x17191c, roughness: 0.7 }),
    acier: new THREE.MeshStandardMaterial({ color: 0x8a9096, roughness: 0.35, metalness: 0.8 }),
    jante: new THREE.MeshStandardMaterial({ color: 0xc9ccd0, roughness: 0.4, metalness: 0.7 }),
    moteur: new THREE.MeshStandardMaterial({ color: 0x3a3d41, roughness: 0.55, metalness: 0.6 }),
    echappement: new THREE.MeshStandardMaterial({ color: 0x6b5d50, roughness: 0.5, metalness: 0.75 }),
    // Gomme : gris très foncé, jamais noir pur, et très rugueuse.
    pneu: new THREE.MeshStandardMaterial({ color: 0x181818, roughness: 0.85 }),
    combinaison: new THREE.MeshStandardMaterial({ color: 0x2d3742, roughness: 0.85 }),
    // Revêtement rouge de la jante du volant.
    grip: new THREE.MeshStandardMaterial({ color: 0xa82015, roughness: 0.62 }),
    gant: new THREE.MeshStandardMaterial({ color: 0x24272c, roughness: 0.72 }),
  };
  for (const [nom, materiau] of Object.entries(m)) materiau.name = nom;
  // Matières noires et mates : pas de reflet du ciel, invisible sur elles et
  // coûteux à calculer sur de grandes surfaces.
  m.plastique.userData.mat = true;
  m.pneu.userData.mat = true;
  return m;
}

const VERNIS = new Set(["carrosserie", "casque"]);

// Applique les réglages aux matériaux d'un modèle, d'après leur nom.
export function reglerMateriaux(objet, reglages, reflet = null, tour = null) {
  const vus = new Set();
  objet.traverse((o) => {
    for (const m of o.material ? [].concat(o.material) : []) {
      if (vus.has(m) || !m.isMeshStandardMaterial) continue;
      vus.add(m);
      if (VERNIS.has(m.name)) {
        m.clearcoat = reglages.vernis;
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
