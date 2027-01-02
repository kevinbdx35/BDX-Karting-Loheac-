// Modèle du kart : il se construit en entier et s'anime, sans navigateur. Une
// erreur ici empêcherait le jeu de démarrer.

// Toile factice : les textures dessinées ne sont pas jugées ici.
const contexte = () => new Proxy({}, {
  get: (t, k) => t[k] ?? (k === "measureText" ? () => ({ width: 10 }) : k === "getImageData" ? (x, y, l, h) => ({ data: new Uint8ClampedArray(l * h * 4) }) : () => ({ addColorStop() {} })),
  set: (t, k, v) => ((t[k] = v), true),
});
globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: contexte }) };

const { verifier, bilan } = await import("./helpers/verif.mjs");
const { DECOUVERTE: cfg } = await import("../src/game/config/karts/decouverte.js");
const { construireModele } = await import("../src/game/karts/modele-decouverte.js");
const { creerAffichage } = await import("../src/game/karts/affichage.js");
const { construireCeinture } = await import("../src/game/karts/ceinture.js");

const modele = construireModele(cfg);
let sommets = 0;
const invalides = () => {
  const noms = [];
  sommets = 0;
  modele.groupe.updateMatrixWorld(true);
  modele.groupe.traverse((o) => {
    if (!o.matrixWorld.elements.every(Number.isFinite)) noms.push(`matrice ${o.name || o.type}`);
    for (const [nom, a] of Object.entries(o.geometry?.attributes ?? {})) {
      if (nom === "position") sommets += a.count;
      for (const v of a.array) if (!Number.isFinite(v)) return void noms.push(`${nom} ${o.material?.name}`);
    }
  });
  return noms;
};
const au = invalides();
verifier(sommets > 10000 && au.length === 0, `construit : ${sommets} sommets, aucune valeur invalide ${au.join(", ")}`);
verifier(modele.roues.length === 4 && modele.pivotsAvant.length === 2 && modele.pieds.length === 2 && modele.mains.length === 2, "4 roues, 2 pivots, 2 pieds et 2 mains");

const affichage = creerAffichage(modele, cfg);
let faute = "";
for (const braquage of [-0.44, 0, 0.44]) {
  for (const appui of [0, 1]) {
    const etat = { x: 0, z: 0, cap: 0, vx: 10, vy: 0, ax: 0, ay: 0, braquage, regime: 3000 };
    affichage.mettreAJour(etat, null, 1 / 60, braquage + appui, null, { gaz: appui, frein: 1 - appui });
    faute ||= invalides().join(", ");
  }
}
verifier(faute === "", `s'anime de butée à butée, pédales au repos et enfoncées ${faute}`);

const c = construireCeinture({ avant: 1.066, arriere: -0.816, demi: 0.7, rayon: 0.216, essieu: -0.45 });
const ecart = Math.max(...[0.8, 0.4, 0.1, -0.1, -0.5].map((x) => Math.abs(c.epaisseur(c.situer(c.auFlanc(x, 1))) - c.epaisseur(c.situer(c.auFlanc(x, -1))))));
verifier(ecart < 1e-6, "ceinture de même épaisseur à gauche et à droite");

bilan("Modèle");
