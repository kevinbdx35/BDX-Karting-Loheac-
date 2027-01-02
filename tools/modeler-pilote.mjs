// Modèle les gants et le corps du pilote, et les écrit dans
// src/game/karts/pilote-donnees.js. À relancer après toute retouche des formes :
//   npm run pilote
//
// Création originale du projet : aucune ressource extérieure.

import { writeFileSync } from "node:fs";
import { modelerCorps } from "./pilote-corps.mjs";
import { PAUME, POUCE_VERS, SORTIE, modelerMain } from "./pilote-main.mjs";
import { POIGNET, POSE, VERS_COUDE } from "./pilote-pose.mjs";

const arrondi = (v) => v.toArray().map((x) => +x.toFixed(5));
const main = { ...modelerMain(), poignet: POIGNET, sortie: arrondi(SORTIE), large: arrondi(POUCE_VERS), coude: arrondi(VERS_COUDE), paume: PAUME.map((v) => +v.toFixed(5)) };
const corps = { ...modelerCorps(), pose: POSE };
const sortie = new URL("../src/game/karts/pilote-donnees.js", import.meta.url);
const texte = `// Fichier produit par tools/modeler-pilote.mjs : ne pas modifier à la main.\nexport const MAIN = ${JSON.stringify(main)};\nexport const CORPS = ${JSON.stringify(corps)};\n`;
writeFileSync(sortie, texte);
console.log(`données : ${(texte.length / 1024).toFixed(0)} Ko`);
