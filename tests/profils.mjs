// Profils graphiques : choix automatique et cohérence des réglages.
import { PROFILS, choisirProfil } from "../src/game/render/profils.js";
import { verifier, bilan } from "./helpers/verif.mjs";

verifier(choisirProfil({ tactile: true, passe: 0.5, lot: 1 }) === "performance", "téléphone : Performance, même avec une puce rapide");
verifier(choisirProfil({ passe: 2.5 }) === "eleve" && choisirProfil({ passe: 3.9 }) === "eleve", "Intel HD 620 (2,5 à 3,9 ms) : Élevé");
verifier(choisirProfil({ passe: 127 }) === "performance", "rendu logiciel (plus de 125 ms) : Performance");
verifier(choisirProfil({ passe: 0.6, lot: 2 }) === "ultra", "carte rapide confirmée par le lot : Ultra");
verifier(choisirProfil({ passe: 0.6, lot: 9 }) === "eleve", "carte rapide non confirmée : Élevé");
verifier(choisirProfil({}) === "performance" && choisirProfil({ passe: NaN }) === "performance", "mesure absente ou invalide : Performance");
const e = PROFILS.eleve;
verifier(e.ombres && e.carteOmbre === 1536 && e.porteeOmbre === 55 && e.pixels === 2 && e.densite === 1 && e.brouillard === 900, "Élevé garde les réglages de l'ancienne qualité Haute, avec une carte d'ombre de 1536 (décision du 1er janvier 2027)");
const p = PROFILS.performance;
verifier(!p.ombres && p.pixels === 1 && p.densite === 0.5 && p.brouillard === 600, "Performance garde les réglages de l'ancienne qualité Allégée");

verifier(!p.herbe && e.herbe.portee < PROFILS.ultra.herbe.portee, "herbe en volume : absente en Performance, plus étendue en Ultra");

bilan("Profils");
