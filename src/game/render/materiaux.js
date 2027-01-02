// Matériaux du kart, en rendu physique (PBR). Chaque matériau porte un nom :
// `reglerMateriaux` parcourt un modèle et applique les réglages selon ce nom,
// ce qui vaut aussi pour un futur modèle de kart.
//
// Un kart de location a une carrosserie en plastique teinté et brillant, pas
// une peinture métallisée : peu de métal, mais une couche de vernis.

import * as THREE from "three";
import { reliefCuir, reliefPlastique, reliefPneu, reliefTissu, textureBande, textureBaquet, textureCadre, textureCasque, textureCeinture, textureCoque, textureDecor, textureMetal, texturePneu, textureReservoir } from "./grain.js";

export function materiauxKart() {
  const cuir = reliefCuir();
  const cuirGant = cuir.clone();
  cuirGant.repeat.set(2, 2);
  const tissu = reliefTissu();
  const coque = textureCoque();
  const [metal, epoxy, moule] = [textureMetal(), textureCadre(), textureBaquet()];
  const usage = { map: metal.teinte, roughnessMap: metal.rugosite, vertexColors: true };
  const pente = (v) => new THREE.Vector2(v, v);
  // Grain moulé du capot : le relief de la ceinture, au pas des toiles projetées.
  const grain = reliefPlastique();
  grain.repeat.set(14, 14);
  const m = {
    // Plastique orange teinté dans la masse : base plus foncée et plus jaune que
    // la couleur perçue, peu de vernis. Sinon il rosit sous le ciel et rougit à
    // l'ombre.
    carrosserie: new THREE.MeshPhysicalMaterial({ color: 0xc84a04, roughness: 0.48, metalness: 0, specularIntensity: 0.55, clearcoat: 1, clearcoatRoughness: 0.06 }),
    // Nez, pontons et carénage : le même plastique, griffé. Les toiles portent la
    // teinte et la rugosité finales.
    coque: new THREE.MeshPhysicalMaterial({ color: 0xffffff, map: coque.teinte, roughnessMap: coque.rugosite, roughness: 1, metalness: 0, specularIntensity: 0.55, clearcoat: 1, clearcoatRoughness: 0.06 }),
    casque: new THREE.MeshPhysicalMaterial({ color: 0xeef2f4, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.06 }),
    casquePeint: new THREE.MeshPhysicalMaterial({ color: 0xffffff, map: textureCasque(), roughness: 0.34, clearcoat: 1, clearcoatRoughness: 0.06 }),
    // Écran fumé à couche miroir : sombre de face, il renvoie le ciel.
    visiere: new THREE.MeshStandardMaterial({ color: 0x3d444d, roughness: 0.07, metalness: 1 }),
    plastique: new THREE.MeshStandardMaterial({ color: 0x17181a, roughness: 0.74, map: metal.teinte, vertexColors: true }),
    // Cadre tubulaire : laque gris acier, brillante, écaillée par les gravillons.
    cadre: new THREE.MeshStandardMaterial({ color: 0xffffff, map: epoxy.teinte, roughnessMap: epoxy.rugosite, roughness: 1, metalness: 0.45, vertexColors: true }),
    // Baquet : plastique moulé noir, assez brillant pour que ses formes se lisent.
    baquet: new THREE.MeshStandardMaterial({ color: 0xffffff, map: moule.teinte, roughnessMap: moule.rugosite, roughness: 1, metalness: 0 }),
    // Capot du moteur : plastique gris anthracite, grainé et mat. Sans toile de teinte : ses raccords se verraient sur le galbe.
    capot: new THREE.MeshStandardMaterial({ color: 0x2c2c2a, normalMap: grain, normalScale: pente(0.26), roughness: 0.6, metalness: 0, vertexColors: true }),
    // Réservoir et durites translucides. La lumière qui traverse la paroi est
    // imitée par une faible émission de la même teinte.
    reservoir: new THREE.MeshStandardMaterial({ color: 0xd9d5c9, map: textureReservoir(), emissive: 0x2b2416, roughness: 0.42 }),
    // Autocollants et usure des arêtes : films minces posés sur les coques.
    decor: new THREE.MeshStandardMaterial({ map: textureDecor(), roughness: 0.54, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
    // Ceinture de protection : plastique rayé.
    ceinture: new THREE.MeshStandardMaterial({ color: 0xffffff, map: textureCeinture(), normalMap: reliefPlastique(), normalScale: pente(0.5), roughness: 0.66, vertexColors: true }),
    // Ses bandes de couleur : plastique de la carrosserie, rayé.
    bande: new THREE.MeshPhysicalMaterial({ color: 0xd65808, map: textureBande(), roughness: 0.52, metalness: 0, specularIntensity: 0.55, clearcoat: 1, clearcoatRoughness: 0.06 }),
    acier: new THREE.MeshStandardMaterial({ color: 0xa3a5a6, roughness: 0.72, metalness: 0.85, ...usage }),
    jante: new THREE.MeshStandardMaterial({ color: 0xb6b8ba, roughness: 0.7, metalness: 0.8, ...usage }),
    moteur: new THREE.MeshStandardMaterial({ color: 0x3a3c3f, roughness: 0.95, metalness: 0.5, ...usage }),
    // Visserie zinguée : claire, un peu bleue, plus lisse que l'acier brut.
    zinc: new THREE.MeshStandardMaterial({ color: 0xccd1d6, roughness: 0.5, metalness: 0.95, ...usage }),
    // Aluminium moulé du bloc et du carburateur : clair, mat, un peu chaud.
    alu: new THREE.MeshStandardMaterial({ color: 0xb4b2ac, roughness: 0.95, metalness: 0.6, ...usage }),
    // Fonte des paliers et de l'étrier : sombre, brune et rêche.
    fonte: new THREE.MeshStandardMaterial({ color: 0x5e5349, roughness: 1.3, metalness: 0.35, ...usage }),
    echappement: new THREE.MeshStandardMaterial({ color: 0x75604e, roughness: 0.85, metalness: 0.7, ...usage }),
    // Gomme : gris très foncé, jamais noir pur, et très rugueuse. La texture
    // éclaircit la bande de roulement, usée et poussiéreuse.
    pneu: new THREE.MeshStandardMaterial({ color: 0x454546, map: texturePneu(), normalMap: reliefPneu(), normalScale: pente(0.8), roughness: 0.86 }),
    combinaison: new THREE.MeshStandardMaterial({ color: 0x2d3742, normalMap: tissu, normalScale: pente(0.9), roughness: 0.9 }),
    // Empiècements de couleur de la combinaison.
    combiVive: new THREE.MeshStandardMaterial({ color: 0xce5206, normalMap: tissu, normalScale: pente(0.7), roughness: 0.88 }),
    // Revêtement noir de la jante du volant.
    cuir: new THREE.MeshStandardMaterial({ color: 0x1d1e21, normalMap: cuir, normalScale: pente(0.7), roughness: 0.58 }),
    // Revêtement rouge de la jante du volant.
    grip: new THREE.MeshStandardMaterial({ color: 0x9c1f16, normalMap: cuir, normalScale: pente(0.6), roughness: 0.66 }),
    // Fil des coutures du volant.
    fil: new THREE.MeshStandardMaterial({ color: 0x757470, roughness: 0.9 }),
    botte: new THREE.MeshStandardMaterial({ color: 0x24272c, roughness: 0.78 }),
    chaussure: new THREE.MeshStandardMaterial({ color: 0x24272c, normalMap: cuir, normalScale: pente(0.28), roughness: 0.62, vertexColors: true }),
    // Gants clairs : ils se détachent du volant noir et rouge.
    gant: new THREE.MeshStandardMaterial({ color: 0x9da0a3, normalMap: cuirGant, normalScale: pente(0.35), roughness: 0.78 }),
  };
  for (const [nom, materiau] of Object.entries(m)) materiau.name = nom;
  m.carrosserie.userData.partVernis = 0.3;
  m.coque.userData.partVernis = 0.3;
  m.bande.userData.partVernis = 0.25;
  // Salissures projetées en mètres sur ces matières, une fois les pièces réunies.
  for (const mat of [m.acier, m.zinc, m.jante, m.moteur, m.alu, m.fonte, m.capot, m.echappement, m.plastique, m.cadre, m.baquet]) mat.userData.projete = true;
  // Matières noires et mates : pas de reflet du ciel, invisible sur elles et
  // coûteux à calculer sur de grandes surfaces.
  for (const mat of [m.plastique, m.ceinture, m.pneu, m.combinaison, m.combiVive, m.cuir, m.grip, m.fil, m.decor, m.gant, m.botte, m.chaussure]) mat.userData.mat = true;
  return m;
}

const VERNIS = new Set(["carrosserie", "coque", "bande", "casque", "casquePeint"]);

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
