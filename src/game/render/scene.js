// Scène, lumière et moteur de rendu, selon le profil graphique (profils.js).

import * as THREE from "three";
import { REGLAGES, SOLEIL, LUMIERE_CIEL, LUMIERE_SOLEIL } from "./reglages.js";
import { reglerMateriaux } from "./materiaux.js";
import { installerEtalonnage } from "./etalonnage.js";
import { installerAmbiance } from "./ambiance.js";
import { creerFond, SOLEIL_PHOTO, HORIZON_PHOTO } from "./ciel.js";

export function creerScene(canvas, textures, q, ciel = null) {
  const rendu = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
  rendu.setPixelRatio(Math.min(window.devicePixelRatio, q.pixels));
  rendu.toneMapping = installerEtalonnage();
  rendu.toneMappingExposure = REGLAGES.exposition;
  rendu.shadowMap.enabled = q.ombres;
  rendu.shadowMap.type = THREE.PCFShadowMap;

  const scene = new THREE.Scene();
  const direction = new THREE.Vector3(...SOLEIL).normalize();
  // Ciel photographié s'il a pu être chargé, sinon ciel dessiné par le code.
  // La photo est tournée pour que son soleil soit dans l'axe de notre lumière.
  const tour = new THREE.Euler(0, ciel ? SOLEIL_PHOTO.azimut - Math.atan2(direction.z, direction.x) : 0, 0);
  const fond = creerFond(rendu, ciel ? ciel.photo : textures.ciel, tour);
  ciel?.photo.dispose(); // la carte graphique garde la version convertie
  scene.add(fond.fond);
  scene.fog = new THREE.Fog(ciel ? HORIZON_PHOTO : textures.couleurHorizon, 110, q.brouillard);

  // Reflet du ciel, calculé une fois au chargement. Il n'est appliqué qu'au
  // kart (carrosserie, acier, casque) : sur toute la scène, il coûte trop
  // cher aux cartes graphiques modestes.
  const pmrem = new THREE.PMREMGenerator(rendu);
  // La photo est d'abord complétée par le paysage (ambiance.js).
  const voute = new THREE.HemisphereLight(new THREE.Color().setRGB(...LUMIERE_CIEL), 0x6f7d58, 1);
  installerAmbiance(ciel?.hdr, voute, tour.y);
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
  scene.add(voute);
  const soleil = new THREE.DirectionalLight(new THREE.Color().setRGB(...LUMIERE_SOLEIL), 1);
  soleil.castShadow = q.ombres;
  if (q.ombres) {
    soleil.shadow.mapSize.set(q.carteOmbre, q.carteOmbre);
    const c = soleil.shadow.camera;
    c.left = c.bottom = -q.porteeOmbre;
    c.right = c.top = q.porteeOmbre;
    c.near = 10;
    c.far = 260;
    soleil.shadow.bias = -0.0004;
    soleil.shadow.normalBias = 0.03;
  }
  scene.add(soleil, soleil.target);

  // L'ombre du décor suit le kart par bonds : entre deux bonds elle est
  // parfaitement stable, et n'est pas redessinée puisque rien n'y bouge. Le
  // kart n'y figure pas : il a sa propre carte (lumiere-kart.js).
  const centreOmbre = new THREE.Vector3(1e9, 0, 0);
  rendu.shadowMap.autoUpdate = false;
  function suivre(x, z) {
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

  // Résolution adaptative : part de la résolution du profil (resolution.js).
  const reglerEchelle = (echelle) => rendu.setPixelRatio(Math.min(window.devicePixelRatio, q.pixels) * echelle);

  return { rendu, scene, suivre, reglerEchelle, redimensionner, refleter, appliquer, liberer: () => {
      ambiance.dispose();
      fond.liberer();
    },
  };
}
