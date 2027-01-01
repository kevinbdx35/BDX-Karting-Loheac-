// Le site publié doit contenir la licence du jeu et le texte complet de
// celles des bibliothèques et des polices embarquées.
import { readFileSync } from "node:fs";
import { verifier, bilan } from "./helpers/verif.mjs";

const lire = (chemin) => readFileSync(new URL(`../${chemin}`, import.meta.url), "utf8").replace(/\r\n/g, "\n").trim();
console.log("Licences");
const publie = lire("public/licences.txt");
const { dependencies } = JSON.parse(lire("package.json"));

verifier(publie.startsWith(lire("LICENSE")), "licences.txt reprend LICENSE");
for (const nom of Object.keys(dependencies)) verifier(publie.includes(lire(`node_modules/${nom}/LICENSE`)), `texte de licence à jour : ${nom}`);
verifier(/earcut[\s\S]*Copyright \(c\) \d+, Mapbox/.test(publie), "licence de earcut, inclus dans three.js");
for (const police of ["Bricolage Grotesque", "Geist"]) verifier(new RegExp(`Copyright \\d+ The ${police} Project Authors[\\s\\S]*SIL OPEN FONT LICENSE Version 1\\.1`).test(publie), `licence de la police ${police}`);
bilan("Licences");
