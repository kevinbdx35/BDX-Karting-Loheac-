// Textures photographiques (Poly Haven, licence CC0). Chacune remplace une
// texture dessinée par le code ; si elle ne se charge pas, celle-ci reste.
//
//   asphalte : « Asphalt Pit Lane », Dimitrios Savva. Image de 2 m de côté,
//              teinte neutralisée et éclaircie pour un enrobé usé. Sa carte
//              de relief d'origine l'accompagne selon le profil.
//   herbe    : « Sparse Grass », Amal Kumar. Image de 2 m de côté, reverdie
//              et éclaircie (l'original est une herbe sèche sur terre).
//   arbre    : deux vues détourées de quatre modèles, rendues par nos soins,
//              feuillage ravivé : « Jacaranda Tree » et « Tree Small 02 », Rico
//              Cilliers ; « Island Tree 01 », Rob Tuytel et Rico Cilliers ;
//              « Searsia Lucida », James Ray Cock et Jenelle van Heerden (haies).

import * as THREE from "three";

// Taille réelle du motif, en mètres : le maillage règle ses UV dessus.
export const MOTIF = { asphalte: 3, herbe: 4 };

const FICHIERS = { asphalte: "textures/asphalte.jpg", herbe: "textures/herbe.jpg", arbre: "textures/arbres.webp" };
// Cartes de relief, chargées seulement par les profils qui les emploient.
const RELIEFS = { asphalteRelief: "textures/asphalte-relief.jpg" };
// Images détourées : pas de répétition, sinon le bord opposé déborde.
const DETOUREES = new Set(["arbre"]);

export async function chargerPhotos(base, textures, { anisotropie = 8, relief = false } = {}) {
  const chargeur = new THREE.TextureLoader();
  await Promise.all(
    Object.entries({ ...FICHIERS, ...(relief && RELIEFS) }).map(async ([nom, fichier]) => {
      try {
        const t = await chargeur.loadAsync(base + fichier);
        if (!(nom in RELIEFS)) t.colorSpace = THREE.SRGBColorSpace;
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
