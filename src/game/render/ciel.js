// Ciel photographié : « Kloofendal 48d Partly Cloudy (Pure Sky) », Greg Zaal
// et Jarod Guest, Poly Haven, licence CC0.
//
//   photo : image du ciel affichée en fond (JPEG 4096 x 2048) ;
//   hdr   : même ciel en haute dynamique (1024 x 512), pour les reflets.
//
// Si le chargement échoue, le jeu garde son ciel dessiné par le code.

import * as THREE from "three";
import { HDRLoader } from "three/addons/loaders/HDRLoader.js";

// Direction du soleil dans l'image : azimut atan2(z, x) et hauteur, relevés
// sur le fichier HDR (pixel le plus lumineux).
export const SOLEIL_PHOTO = { azimut: (0.5952 - 0.5) * Math.PI * 2, hauteur: (48 * Math.PI) / 180 };
// Teinte de l'horizon de la photo, pour le brouillard.
export const HORIZON_PHOTO = 0xaab2c0;

export async function chargerCiel(base) {
  try {
    const [photo, hdr] = await Promise.all([
      new THREE.TextureLoader().loadAsync(`${base}ciel/kloofendal-4k.jpg`),
      new HDRLoader().loadAsync(`${base}ciel/kloofendal-1k.hdr`),
    ]);
    photo.colorSpace = THREE.SRGBColorSpace;
    photo.mapping = THREE.EquirectangularReflectionMapping;
    hdr.mapping = THREE.EquirectangularReflectionMapping;
    return { photo, hdr };
  } catch (erreur) {
    console.warn("Ciel photographié indisponible :", erreur);
    return null;
  }
}

// Fond de ciel. C'est le calcul de three.js (`scene.background`), repris avec
// son propre shader, à une différence près : three.js peint le ciel en premier,
// sur tout l'écran ; ici il passe après les objets opaques et n'est calculé que
// là où on le voit. L'image est la même.
export function creerFond(rendu, image, rotation) {
  const cube = new THREE.WebGLCubeRenderTarget(image.image.height).fromEquirectangularTexture(rendu, image);
  const { uniforms, vertexShader, fragmentShader } = THREE.ShaderLib.backgroundCube;
  const materiau = new THREE.ShaderMaterial({
    name: "Ciel",
    uniforms: THREE.UniformsUtils.clone(uniforms),
    vertexShader,
    fragmentShader,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    toneMapped: THREE.ColorManagement.getTransfer(image.colorSpace) !== THREE.SRGBTransfer,
  });
  materiau.uniforms.envMap.value = cube.texture;
  materiau.uniforms.backgroundRotation.value.setFromMatrix4(new THREE.Matrix4().makeRotationFromEuler(rotation)).transpose();
  // Le moteur lit cette propriété pour choisir la variante du shader.
  Object.defineProperty(materiau, "envMap", { get: () => cube.texture });

  const geometrie = new THREE.BoxGeometry(1, 1, 1);
  geometrie.deleteAttribute("normal");
  geometrie.deleteAttribute("uv");
  const fond = new THREE.Mesh(geometrie, materiau);
  fond.name = "ciel";
  fond.frustumCulled = false;
  fond.renderOrder = 1000;
  fond.onBeforeRender = (_, __, camera) => fond.matrixWorld.copyPosition(camera.matrixWorld);
  return { fond, liberer: () => cube.dispose() };
}
