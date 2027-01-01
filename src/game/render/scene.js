// Scène, lumière et moteur de rendu. Deux niveaux de qualité :
//   "haute" : ombres portées, résolution native (plafonnée à 2x).
//   "basse" : pas d'ombres, résolution 1x, végétation allégée.

import * as THREE from "three";

export const QUALITES = {
  haute: { ombres: true, pixels: 2, densite: 1, brouillard: 900 },
  basse: { ombres: false, pixels: 1, densite: 0.5, brouillard: 600 },
};

export function creerScene(canvas, textures, qualite) {
  const q = QUALITES[qualite] ?? QUALITES.haute;
  const rendu = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
  rendu.setPixelRatio(Math.min(window.devicePixelRatio, q.pixels));
  rendu.toneMapping = THREE.ACESFilmicToneMapping;
  rendu.toneMappingExposure = 0.95;
  rendu.shadowMap.enabled = q.ombres;
  rendu.shadowMap.type = THREE.PCFShadowMap;

  const scene = new THREE.Scene();
  scene.background = textures.ciel;
  scene.fog = new THREE.Fog(textures.couleurHorizon, 140, q.brouillard);

  // Lumière d'un après-midi breton : soleil voilé, ciel lumineux.
  scene.add(new THREE.HemisphereLight(0xcfe2f3, 0x5d6e48, 1.25));
  const soleil = new THREE.DirectionalLight(0xfff2dd, 2.7);
  const direction = new THREE.Vector3(-0.45, 0.72, 0.52).normalize();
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
  const centreOmbre = new THREE.Vector3(1e9, 0, 0);
  function suivre(x, z) {
    if (Math.abs(x - centreOmbre.x) < 12 && Math.abs(z - centreOmbre.z) < 12) return;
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

  return { rendu, scene, suivre, redimensionner, qualite: q };
}
