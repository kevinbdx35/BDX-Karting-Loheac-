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
