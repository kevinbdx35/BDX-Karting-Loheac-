// Catalogue des sons. Fichiers produits par tools/preparer-sons.mjs à partir
// de BigSoundBank.com (Joseph Sardin) et de Freesound.org (kart : Hanbaal),
// tous sous licence CC0.
// boucle : [début, fin, fondu] en secondes dans le fichier ; le fondu raccorde
// la fin au début pour une boucle sans à-coup.

export const SONS = {
  "kart-ralenti": { boucle: [0.5, 7.5, 0.4] },
  "moteur-4t": { boucle: [0.5, 6.5, 0.35] },
  pneus: { boucle: [0.55, 2.05, 0.2] },
  gravier: { boucle: [0.5, 5.5, 0.4] },
  campagne: { boucle: [1, 49, 2] },
  choc: { depart: 0.28 },
  bip: { depart: 0 },
};
