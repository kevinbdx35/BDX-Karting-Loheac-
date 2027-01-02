// Lumière ambiante, occlusion et ombre du kart : la part calculée sans carte graphique.
import * as THREE from "three";
import { readFileSync } from "node:fs";
import { HDRLoader } from "three/addons/loaders/HDRLoader.js";
import { REGLAGES, SOLEIL, LUMIERE_CIEL, LUMIERE_SOLEIL } from "../src/game/render/reglages.js";
import { PROFILS } from "../src/game/render/profils.js";
import { verifier, bilan } from "./helpers/verif.mjs";
import { composerCiel, projeterCiel, eclairement, degrade } from "../src/game/render/ambiance.js";
import { directions, moyennerAutour } from "../src/game/render/occlusion.js";
import { creerDoublure } from "../src/game/render/doublure.js";
import { creerLumiereKart } from "../src/game/render/lumiere-kart.js";

const proche = (a, b, tolerance) => a.every((v, i) => Math.abs(v - b[i]) < tolerance);
const nombre = (v) => v;

// Ciel bleu, plus clair d'un côté, avec un soleil très intense.
const image = { width: 128, height: 64, data: new Float32Array(128 * 64 * 4) };
for (let j = 0; j < 64; j++) {
  for (let i = 0; i < 128; i++) {
    const clair = i < 64 ? 1.6 : 0.8;
    image.data.set([0.3 * clair, 0.45 * clair, 0.8 * clair, 1], (j * 128 + i) * 4);
  }
}
image.data.set([9000, 8800, 8000, 1], (16 * 128 + 20) * 4);
const ciel = [1.1, 1.2, 1.35];
composerCiel(image, nombre, nombre, ciel);
verifier(image.data.every(Number.isFinite) && Math.max(...image.data) < 20, "soleil écrêté, aucune valeur invalide");
const E = projeterCiel(image, nombre, 0);
verifier(proche(eclairement(E, 0, 1, 0), ciel, 0.12), `surface horizontale : lumière voulue (${eclairement(E, 0, 1, 0).map((v) => v.toFixed(2))})`);
const dessous = eclairement(E, 0, -1, 0);
verifier(dessous[1] > dessous[2] && dessous[1] < ciel[1] * 0.6, "le dessous reçoit une lumière de sol, plus faible et sans bleu");
const d = degrade(E);
const mi = 0.5 + 0.5 * d.axe[1];
verifier(proche(d.haut.map((v, k) => d.bas[k] + (v - d.bas[k]) * mi), eclairement(E, 0, 1, 0), 1e-6), "décor : même lumière à l'horizontale que le calcul complet");
verifier(d.axe[1] > 0.7 && Math.hypot(d.axe[0], d.axe[2]) > 0.02, "décor : axe vers le haut, penché vers le côté clair");

const somme = directions(48).reduce((s, v) => s.add(v), new THREE.Vector3());
verifier(somme.length() < 0.5 && directions(48).every((v) => Math.abs(v.length() - 1) < 1e-9), "directions unitaires et équilibrées");

// Ombre : films transparents et petites pièces n'y sont pas dessinés, puis tout revient.
const grosse = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial());
grosse.userData.ombre = 12;
const film = new THREE.Mesh(new THREE.PlaneGeometry(), new THREE.MeshStandardMaterial({ transparent: true }));
const roulante = new THREE.Group().add(new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial()));
const modele = new THREE.Group().add(grosse, film, new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial()), roulante);
const faux = { getRenderTarget: () => null, getClearAlpha: () => 1, getClearColor: () => {}, setClearColor() {}, setRenderTarget() {}, render() {} };
const doublure = creerDoublure(modele, { mobiles: [roulante] });
const tailles = doublure.maillages.map((m) => m.geometry.index.count);
verifier(tailles.length === 2 && tailles[0] === 12 + 36 && tailles[1] === 36, "ombre du kart : un dessin par pièce mobile, sans films ni petites pièces");
roulante.position.x = 2;
modele.updateMatrixWorld();
verifier(doublure.maillages[1].matrixWorld.elements[12] === 2, "ombre du kart : la doublure suit la pièce mobile");

// Roue : l'occlusion ne dépend plus de l'angle.
const roue = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.16, 24).rotateX(Math.PI / 2));
roue.updateMatrixWorld();
const p = roue.geometry.attributes.position;
const valeurs = new Uint8Array(p.count * 4);
for (let i = 0; i < p.count; i++) valeurs[i * 4] = p.getY(i) < 0 ? 200 : 100;
moyennerAutour(roue, [{ o: roue, debut: 0, n: p.count }], valeurs);
const tour = [];
for (let i = 0; i < p.count; i++) if (Math.hypot(p.getX(i), p.getY(i)) > 0.1 && p.getZ(i) > 0 && roue.geometry.attributes.normal.getZ(i) < 0.5) tour.push(valeurs[i * 4]);
verifier(Math.max(...tour) - Math.min(...tour) <= 1 && tour[0] > 130 && tour[0] < 170, "roue : occlusion moyennée sur un tour");

// Repli : sans texture flottante, le kart garde une lumière uniforme.
const rendu = { shadowMap: { enabled: false }, extensions: { has: () => false }, capabilities: { maxTextureSize: 4096 }, getContext: () => null, render() {} };
const kart = new THREE.Group().add(new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial()));
const lumiere = creerLumiereKart(rendu, new THREE.Scene(), kart, { carteKart: 512, prisesKart: 1, deriveKart: 0.1, attenteKart: 9 });
verifier(!kart.children[0].geometry.attributes.occlusion && lumiere.uniformes.contactKart.value.image.data[0] === 0, "sans texture flottante : ni occlusion ni ombre de contact, aucune erreur");

// Niveau des reflets, sur la vraie photo : un métal tourné vers le ciel doit
// rester nettement plus clair que l'enrobé au soleil, même sans soleil direct.
const fichier = readFileSync(new URL("../public/ciel/kloofendal-1k.hdr", import.meta.url));
const photo = new HDRLoader().parse(fichier.buffer.slice(fichier.byteOffset, fichier.byteOffset + fichier.length));
const { fromHalfFloat, toHalfFloat } = THREE.DataUtils;
composerCiel(photo, fromHalfFloat, toHalfFloat, LUMIERE_CIEL, 31744);
const luma = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
const moyenne = (haut, bas) => {
  const s = [0, 0, 0];
  let n = 0;
  for (let j = 0; j < photo.height; j += 2) {
    const y = Math.cos(((j + 0.5) / photo.height) * Math.PI);
    if (y > haut || y < bas) continue;
    for (let i = 0; i < photo.width; i += 4, n++) for (let k = 0; k < 3; k++) s[k] += fromHalfFloat(photo.data[(j * photo.width + i) * 4 + k]);
  }
  return s.map((v) => v / n);
};
const contraste = (luma(moyenne(0.7, 0.4)) * REGLAGES.reflets) / luma(moyenne(-0.2, -1));
verifier(contraste > 3, `métal à l'ombre, face au ciel : ${contraste.toFixed(1)} fois l'enrobé au soleil`);

// Teintes : bleu à l'ombre, sol au soleil proche du neutre, un peu chaud.
const hauteur = SOLEIL[1] / Math.hypot(...SOLEIL);
const auSoleil = LUMIERE_CIEL.map((v, k) => v + LUMIERE_SOLEIL[k] * hauteur);
verifier(LUMIERE_CIEL[2] / LUMIERE_CIEL[0] > 1.4 && auSoleil[0] / auSoleil[2] > 1.05 && auSoleil[0] / auSoleil[2] < 1.25, "ombre bleue, plein soleil légèrement chaud");

// Volant braqué vite : l'ombre affichée ne prend jamais plus de retard que prévu.
for (const [nom, q] of Object.entries(PROFILS)) {
  const volant = new THREE.Group();
  const groupe = new THREE.Group().add(volant, new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial()));
  const suivi = creerLumiereKart({ ...faux, ...rendu, render() {} }, new THREE.Scene(), groupe, q, { volant });
  let pire = 0;
  for (let i = 0; i < 90; i++) {
    volant.rotation.z = Math.sin(i * 0.1);
    groupe.rotation.y = i * 0.02;
    suivi.mettreAJour();
    pire = Math.max(pire, suivi.etat().derive);
  }
  verifier(pire <= q.deriveKart && q.deriveKart <= 0.05, `${nom} : ombre en retard d'au plus ${(pire * 1000).toFixed(0)} mm`);
  verifier(q.carteKart >= 1000 || q.prisesKart >= 4, `${nom} : une carte grossière est adoucie`);
}

bilan("Lumière");
