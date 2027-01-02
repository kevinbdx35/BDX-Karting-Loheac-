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

// Peau du pilote telle que le jeu la déforme : sommets posés par le squelette.
const THREE = await import("three");
const { CORPS, MAIN } = await import("../src/game/karts/pilote-donnees.js");
const { LONGUEURS } = await import("../src/game/karts/bras.js");
const poser = (maillage) => {
  maillage.updateMatrixWorld(true);
  const n = maillage.geometry.attributes.position.count;
  return Array.from({ length: n }, (_, i) => maillage.getVertexPosition(i, new THREE.Vector3()));
};
const corps = modele.corps.maillage;
const peauNeutre = poser(corps);
// Une peau sans trou : chaque arête est partagée par exactement deux triangles,
// une fois réunis les sommets dédoublés le long des coutures.
{
  const ids = new Map();
  const quel = peauNeutre.map((p) => {
    const cle = p.toArray().map((v) => Math.round(v * 2e5)).join();
    if (!ids.has(cle)) ids.set(cle, ids.size);
    return ids.get(cle);
  });
  const ix = corps.geometry.index.array;
  const aretes = new Map();
  for (let k = 0; k < ix.length; k += 3) for (let j = 0; j < 3; j++) {
    const [a, b] = [quel[ix[k + j]], quel[ix[k + ((j + 1) % 3)]]].sort((p, q) => p - q);
    aretes.set(`${a}/${b}`, (aretes.get(`${a}/${b}`) ?? 0) + 1);
  }
  const ouvertes = [...aretes.values()].filter((v) => v % 2).length;
  verifier(ouvertes === 0, `corps fermé, du col aux ourlets : ${ouvertes} arête ouverte`);
}
const triangles = (corps.geometry.index.count + modele.gants.maillage.geometry.index.count) / 3;
verifier(triangles <= 60000, `corps et gants : ${triangles} triangles`);
const poidsDonnees = (JSON.stringify(CORPS).length + JSON.stringify(MAIN).length) / 1024;
verifier(poidsDonnees <= 700, `données du pilote : ${poidsDonnees.toFixed(0)} Ko`);

const affichage = creerAffichage(modele, cfg);
let faute = "";
let ecartOs = 0;
let etirement = 0;
let sortie = -1;
// Écart entre le bout d'un os et l'os suivant : la peau ne s'allonge pas.
const os = corps.skeleton.bones;
const bout = (k, l) => new THREE.Vector3(0, l, 0).applyQuaternion(os[k].quaternion).add(os[k].position);
const cuisse = os[4].position.distanceTo(os[5].position);
for (const braquage of [-0.44, 0, 0.44]) {
  for (const appui of [0, 1]) {
    const etat = { x: 0, z: 0, cap: 0, vx: 10, vy: 0, ax: 0, ay: 0, braquage, regime: 3000 };
    affichage.mettreAJour(etat, null, 1 / 60, braquage + appui, null, { gaz: appui, frein: 1 - appui });
    faute ||= invalides().join(", ");
    for (const d of [0, 5]) {
      ecartOs = Math.max(ecartOs, bout(2 + d, LONGUEURS[0]).distanceTo(os[3 + d].position), Math.abs(os[4 + d].position.distanceTo(os[5 + d].position) - cuisse));
      const poignet = new THREE.Vector3().setFromMatrixPosition(modele.poignets[d ? 0 : 1].matrixWorld);
      modele.chassis.worldToLocal(poignet);
      ecartOs = Math.max(ecartOs, bout(3 + d, LONGUEURS[1]).distanceTo(poignet));
    }
    for (const m of [corps, modele.gants.maillage]) {
      const p = poser(m);
      if (!p.every((v) => Number.isFinite(v.x + v.y + v.z))) faute ||= `peau ${m.name}`;
      sortie = p.reduce((s, v) => Math.max(s, v.distanceTo(m.boundingSphere.center) - m.boundingSphere.radius), sortie);
      if (m !== corps) continue;
      const ix = corps.geometry.index.array;
      for (let k = 0; k < ix.length; k += 3) etirement = Math.max(etirement, p[ix[k]].distanceTo(p[ix[k + 1]]));
    }
  }
}
verifier(faute === "", `s'anime de butée à butée, pédales au repos et enfoncées ${faute}`);

verifier(ecartOs < 0.002, `membres de longueur constante (écart ${(ecartOs * 1000).toFixed(2)} mm)`);
verifier(etirement < 0.045, `peau sans pointe : plus longue arête ${(etirement * 1000).toFixed(0)} mm`);
verifier(sortie < 0, "sphères englobantes valables de butée à butée");

const c = construireCeinture({ avant: 1.066, arriere: -0.816, demi: 0.7, rayon: 0.216, essieu: -0.45 });
const ecart = Math.max(...[0.8, 0.4, 0.1, -0.1, -0.5].map((x) => Math.abs(c.epaisseur(c.situer(c.auFlanc(x, 1))) - c.epaisseur(c.situer(c.auFlanc(x, -1))))));
verifier(ecart < 1e-6, "ceinture de même épaisseur à gauche et à droite");

bilan("Modèle");
