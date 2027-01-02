// Modèle les mains et le haut du corps du pilote, et les écrit dans
// src/game/karts/pilote-donnees.js. À relancer après toute retouche des formes :
//   npm run pilote
//
// Création originale du projet : aucune ressource extérieure.

import { writeFileSync } from "node:fs";
import { POIGNET, POUCE_VERS, SORTIE, modelerMain } from "./pilote-main.mjs";

const arrondi = (v) => v.toArray().map((x) => +x.toFixed(5));
const main = { ...modelerMain(), poignet: POIGNET, sortie: arrondi(SORTIE), large: arrondi(POUCE_VERS) };
const sortie = new URL("../src/game/karts/pilote-donnees.js", import.meta.url);
writeFileSync(sortie, `// Fichier produit par tools/modeler-pilote.mjs : ne pas modifier à la main.\nexport const MAIN = ${JSON.stringify(main)};\n`);
