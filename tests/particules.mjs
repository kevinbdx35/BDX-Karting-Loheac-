// Particules : émises au bon endroit, au bon moment, en nombre borné.
import { creerParticules } from "../src/game/render/particules.js";
import { creerEtat } from "../src/game/physics/kart.js";
import { PROFILS } from "../src/game/render/profils.js";
import { SURFACE } from "../src/game/track/track.js";
import { hasard } from "../src/game/render/textures.js";
import { verifier, bilan } from "./helpers/verif.mjs";

const roues = [[0.6, -0.5], [0.6, 0.5], [-0.45, -0.57], [-0.45, 0.57]];
const rouler = (max, regler, secondes = 2) => {
  const p = creerParticules(max, roues, hasard(7));
  const e = { ...creerEtat(), ...regler };
  let pic = 0;
  for (let t = 0; t < secondes; t += 1 / 60) {
    p.mettreAJour(e, 1 / 60);
    pic = Math.max(pic, p.nombre);
  }
  return { p, e, pic };
};
const partout = (sol) => [sol, sol, sol, sol];

verifier(rouler(200, { vx: 15 }).pic === 0, "asphalte sans glisse : aucune particule");
verifier(rouler(200, { vx: 0, solRoues: partout(SURFACE.HERBE) }).pic === 0, "à l'arrêt dans l'herbe : aucune particule");
verifier(rouler(200, { vx: 12, solRoues: partout(SURFACE.HERBE) }).pic > 20, "herbe à vive allure : poussière et brins");
verifier(rouler(200, { vx: 14, glisseAr: 1 }).pic > 8, "pneus arrière en glisse : fumée");
verifier(rouler(200, { vx: 14, glisseAr: 0.4 }).pic === 0, "glisse légère : pas de fumée");
verifier(rouler(40, { vx: 18, glisseAr: 1, solRoues: partout(SURFACE.HERBE) }, 4).pic === 40, "le nombre reste borné par le profil");
const { p, e } = rouler(200, { vx: 12, solRoues: partout(SURFACE.HERBE) });
const avant = JSON.stringify(e);
p.mettreAJour(e, 1 / 60);
verifier(JSON.stringify(e) === avant, "l'état du kart n'est pas modifié");
e.vx = 0;
for (let i = 0; i < 150; i++) p.mettreAJour(e, 1 / 60);
verifier(p.nombre === 0 && !p.points.visible, "tout retombe après l'arrêt, et plus rien n'est dessiné");
verifier(PROFILS.performance.particules < PROFILS.eleve.particules && PROFILS.eleve.particules < PROFILS.ultra.particules, "nombre croissant de Performance à Ultra");

bilan("Particules");
