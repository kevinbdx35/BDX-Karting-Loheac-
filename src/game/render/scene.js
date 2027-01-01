// Scène, lumière et moteur de rendu. Deux niveaux de qualité :
//   "haute" : ombres portées, résolution native (plafonnée à 2x).
//   "basse" : pas d'ombres, résolution 1x, végétation allégée.

import * as THREE from "three";
import { REGLAGES } from "./reglages.js";
import { reglerMateriaux } from "./materiaux.js";
import { SOLEIL_PHOTO, HORIZON_PHOTO } from "./ciel.js";

export const QUALITES = {
  haute: { ombres: true, pixels: 2, densite: 1, brouillard: 900 },
  basse: { ombres: false, pixels: 1, densite: 0.5, brouillard: 600 },
};

export function creerScene(canvas, textures, qualite, ciel = null) {
  const q = QUALITES[qualite] ?? QUALITES.haute;
  const rendu = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
  rendu.setPixelRatio(Math.min(window.devicePixelRatio, q.pixels));
  rendu.toneMapping = THREE.ACESFilmicToneMapping;
  rendu.toneMappingExposure = REGLAGES.exposition;
  rendu.shadowMap.enabled = q.ombres;
  rendu.shadowMap.type = THREE.PCFShadowMap;

  const scene = new THREE.Scene();
  const direction = new THREE.Vector3(-0.45, 0.72, 0.52).normalize();
  // Ciel photographié s'il a pu être chargé, sinon ciel dessiné par le code.
  // La photo est tournée pour que son soleil soit dans l'axe de notre lumière.
  const tour = new THREE.Euler(0, ciel ? SOLEIL_PHOTO.azimut - Math.atan2(direction.z, direction.x) : 0, 0);
  scene.background = ciel ? ciel.photo : textures.ciel;
  scene.backgroundRotation.copy(tour);
  scene.fog = new THREE.Fog(ciel ? HORIZON_PHOTO : textures.couleurHorizon, 110, q.brouillard);

  // Reflet du ciel, calculé une fois au chargement. Il n'est appliqué qu'au
  // kart (carrosserie, acier, casque) : sur toute la scène, il coûte trop
  // cher aux cartes graphiques modestes.
  const pmrem = new THREE.PMREMGenerator(rendu);
  const ambiance = pmrem.fromEquirectangular(ciel ? ciel.hdr : textures.ciel);
  ciel?.hdr.dispose(); // seule la version préfiltrée sert ensuite
  pmrem.dispose();
  const refleter = (objet) => reglerMateriaux(objet, REGLAGES, ambiance.texture, tour);
  // À rappeler quand un réglage change (panneau de diagnostic).
  const appliquer = (objet) => {
    rendu.toneMappingExposure = REGLAGES.exposition;
    if (objet) reglerMateriaux(objet, REGLAGES, ambiance.texture, tour);
  };

  // Lumière d'un après-midi breton : soleil voilé, ciel lumineux.
  scene.add(new THREE.HemisphereLight(0xd6e6f5, 0x6f7d58, 1.4));
  const soleil = new THREE.DirectionalLight(0xfff0d6, 3.1);
  soleil.castShadow = q.ombres;
  if (q.ombres) {
    soleil.shadow.mapSize.set(2048, 2048);
    const c = soleil.shadow.camera;
    c.left = c.bottom = -55;
    c.right = c.top = 55;
    c.near = 10;
    c.far = 260;
    soleil.shadow.bias = -0.0004;
    soleil.shadow.normalBias = 0.03;
  }
  scene.add(soleil, soleil.target);

  // L'ombre suit le kart par bonds : entre deux bonds elle est parfaitement
  // stable, sans scintillement.
  //
  // La carte d'ombre n'est redessinée qu'une image sur deux : le décor est
  // immobile et l'ombre du kart ne prend qu'une image de retard, invisible.
  // C'est le poste le plus coûteux du rendu.
  const centreOmbre = new THREE.Vector3(1e9, 0, 0);
  rendu.shadowMap.autoUpdate = false;
  let parite = false;
  function suivre(x, z) {
    parite = !parite;
    if (parite) rendu.shadowMap.needsUpdate = true;
    if (Math.abs(x - centreOmbre.x) < 12 && Math.abs(z - centreOmbre.z) < 12) return;
    rendu.shadowMap.needsUpdate = true;
    centreOmbre.set(Math.round(x / 4) * 4, 0, Math.round(z / 4) * 4);
    soleil.target.position.copy(centreOmbre);
    soleil.position.copy(centreOmbre).addScaledVector(direction, 130);
    soleil.target.updateMatrixWorld();
  }
  suivre(0, 0);

  function redimensionner() {
    const l = canvas.clientWidth || window.innerWidth;
    const h = canvas.clientHeight || window.innerHeight;
    rendu.setSize(l, h, false);
    return l / h;
  }

  return { rendu, scene, suivre, redimensionner, qualite: q, refleter, appliquer, liberer: () => {
      ambiance.dispose();
      ciel?.photo.dispose();
    },
  };
}
