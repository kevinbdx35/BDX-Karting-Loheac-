// Vue du kart dans une direction donnée, en projection parallèle : sa
// profondeur, lue par comparaison (ombre nette), et une image de sa silhouette
// dont les réductions successives donnent une ombre de plus en plus douce.
//
// Sert à l'ombre du soleil (lumiere-kart.js) et au calcul de l'occlusion
// (occlusion.js). Ce qui est dessiné est la doublure du kart (doublure.js).

import * as THREE from "three";

const MARGE = 0.02; // mètres autour de la boîte englobante
const VERS_TEXTURE = new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);

export function creerSilhouette(rendu, groupe, doublure, boite, cote, { douce = false } = {}) {
  // Gardée dès maintenant : les outils de mesure remplacent rendu.render.
  const dessiner = rendu.render;
  const profondeur = new THREE.DepthTexture(cote, cote);
  profondeur.compareFunction = THREE.LessEqualCompare;
  profondeur.magFilter = profondeur.minFilter = THREE.LinearFilter;
  const cible = new THREE.WebGLRenderTarget(cote, cote, {
    depthTexture: profondeur,
    generateMipmaps: douce,
    minFilter: douce ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter,
  });
  // Chaque point écrit (1 - profondeur, présence) : voir `soleilAuSol` dans
  // lumiere-kart.js.
  const plateau = new THREE.Scene();
  plateau.children = doublure.maillages;
  plateau.matrixWorldAutoUpdate = false;

  const camera = new THREE.OrthographicCamera();
  const coin = new THREE.Vector3();
  const min = [0, 0, 0];
  const max = [0, 0, 0];
  const teinte = new THREE.Color();
  const versCarte = new THREE.Matrix4();
  const silhouette = { carte: profondeur, douce: cible.texture, versCarte, cote, largeur: 1, plage: 1 };

  // `vers` : direction unitaire vers la lumière, dans le repère du monde.
  silhouette.prendre = (vers) => {
    camera.position.set(0, 0, 0);
    camera.up.set(0, 1, 0);
    if (Math.abs(vers.y) > 0.99) camera.up.set(1, 0, 0);
    camera.lookAt(-vers.x, -vers.y, -vers.z);
    camera.updateMatrixWorld();
    // Cadre serré autour du kart.
    min.fill(Infinity);
    max.fill(-Infinity);
    for (let k = 0; k < 8; k++) {
      coin.set(k & 1 ? boite.max.x : boite.min.x, k & 2 ? boite.max.y : boite.min.y, k & 4 ? boite.max.z : boite.min.z);
      coin.applyMatrix4(groupe.matrixWorld).applyMatrix4(camera.matrixWorldInverse);
      for (let i = 0; i < 3; i++) {
        min[i] = Math.min(min[i], coin.getComponent(i));
        max[i] = Math.max(max[i], coin.getComponent(i));
      }
    }
    const demi = Math.max(max[0] - min[0], max[1] - min[1]) / 2 + MARGE;
    const cx = (min[0] + max[0]) / 2;
    const cy = (min[1] + max[1]) / 2;
    Object.assign(camera, { left: cx - demi, right: cx + demi, bottom: cy - demi, top: cy + demi, near: -max[2] - MARGE, far: -min[2] + MARGE });
    camera.updateProjectionMatrix();
    silhouette.largeur = demi * 2;
    silhouette.plage = camera.far - camera.near;
    versCarte.multiplyMatrices(VERS_TEXTURE, camera.projectionMatrix).multiply(camera.matrixWorldInverse);

    const avant = rendu.getRenderTarget();
    const opacite = rendu.getClearAlpha();
    rendu.getClearColor(teinte);
    rendu.setClearColor(0x000000, 0);
    rendu.setRenderTarget(cible);
    dessiner.call(rendu, plateau, camera);
    rendu.setRenderTarget(avant);
    rendu.setClearColor(teinte, opacite);
  };
  silhouette.liberer = () => {
    cible.dispose();
    profondeur.dispose();
  };
  return silhouette;
}
