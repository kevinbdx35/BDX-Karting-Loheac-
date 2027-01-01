// Résolution adaptative, sur des machines simulées (60 Hz).
import { creerAdaptation, PALIERS } from "../src/game/render/resolution.js";
import { verifier, bilan } from "./helpers/verif.mjs";

// gpu(t) : ms par image à pleine résolution ; fixe : ms incompressibles.
function simuler(secondes, { gpu, fixe = 0, ecran = 60 }) {
  const a = creerAdaptation();
  const suite = [];
  let t = 0;
  let images = 0;
  while (t < secondes) {
    const ms = Math.max(1000 / ecran, fixe, gpu(t) * a.echelle ** 2);
    t += ms / 1000;
    images++;
    if (a.mettreAJour(ms / 1000)) suite.push([t, a.echelle]);
  }
  return { a, suite, ips: images / t };
}

const rapide = simuler(60, { gpu: () => 8 });
verifier(rapide.suite.length === 0, "carte à l'aise : résolution jamais touchée");

const juste = simuler(60, { gpu: () => 21 });
verifier(juste.a.echelle < 1 && juste.ips > 57, `carte juste (21 ms) : échelle ${juste.a.echelle}, ${juste.ips.toFixed(0)} images/s au lieu de 48`);
verifier(juste.suite.length <= 12, `pas d'oscillation : ${juste.suite.length} changements en une minute`);

const lente = simuler(60, { gpu: () => 60 });
verifier(lente.a.echelle === PALIERS.at(-1), "carte très lente : s'arrête au dernier palier");

const processeur = simuler(25, { gpu: () => 5, fixe: 25 });
verifier(processeur.a.echelle === 1, "processeur saturé : la baisse inutile est annulée");

const ecran30 = simuler(25, { gpu: () => 5, ecran: 30 });
verifier(ecran30.a.echelle === 1, "écran à 30 Hz : la baisse inutile est annulée");

const pic = simuler(60, { gpu: (t) => (t > 5 && t < 15 ? 22 : 9) });
verifier(pic.suite.length > 0 && pic.a.echelle === 1, "surcharge passagère : baisse, puis retour à l'image nette");

const arret = creerAdaptation();
for (let i = 0; i < 300; i++) arret.mettreAJour(1 / 60);
verifier(!arret.mettreAJour(8) && arret.echelle === 1, "un long blocage (onglet masqué) est ignoré");

bilan("Résolution adaptative");
