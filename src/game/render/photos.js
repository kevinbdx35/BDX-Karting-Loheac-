// Textures photographiques (Poly Haven, licence CC0). Chacune remplace une
// texture dessinée par le code ; si elle ne se charge pas, celle-ci reste.
//
//   asphalte : « Asphalt Pit Lane », Dimitrios Savva. Image de 2 m de côté,
//              teinte neutralisée et éclaircie pour un enrobé usé.
//   herbe    : « Sparse Grass », Amal Kumar. Image de 2 m de côté, reverdie
//              et éclaircie (l'original est une herbe sèche sur terre).
//   arbre    : deux vues détourées du modèle « Jacaranda Tree », Rico Cilliers
//              (conseil : Rob Tuytel), rendues par nos soins, feuillage ravivé.

import * as THREE from "three";

// Taille réelle du motif, en mètres : le maillage règle ses UV dessus.
export const MOTIF = { asphalte: 3, herbe: 4 };

const FICHIERS = { asphalte: "textures/asphalte.jpg", herbe: "textures/herbe.jpg", arbre: "textures/arbre.webp" };
// Images détourées : pas de répétition, sinon le bord opposé déborde.
const DETOUREES = new Set(["arbre"]);

export async function chargerPhotos(base, textures, anisotropie = 8) {
  const chargeur = new THREE.TextureLoader();
  await Promise.all(
    Object.entries(FICHIERS).map(async ([nom, fichier]) => {
      try {
        const t = await chargeur.loadAsync(base + fichier);
        t.colorSpace = THREE.SRGBColorSpace;
        if (!DETOUREES.has(nom)) t.wrapS = t.wrapT = THREE.RepeatWrapping;
        t.anisotropy = anisotropie;
        textures[nom]?.dispose();
        textures[nom] = t;
        textures.photos[nom] = true;
      } catch (erreur) {
        console.warn(`Texture photographique indisponible (${nom}) :`, erreur);
      }
    }),
  );
}
