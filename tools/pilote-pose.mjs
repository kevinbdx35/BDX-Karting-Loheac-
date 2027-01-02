// Pose de modelage du pilote : volant droit, pieds à plat. Toutes les valeurs
// sont dans le repère du kart, côté droit.

import * as THREE from "three";
import { EPAULE, GENOU, HANCHE, placerBras } from "../src/game/karts/bras.js";

// Poignet dans le repère de la main (voir pilote-main.mjs).
export const POIGNET = [0.0665, -0.0605, 0.0525];

// Volant droit : centre, normale vers le pilote, haut (voir modele-decouverte.js).
const n = new THREE.Vector3(-0.62, 0.78, 0).normalize();
const h = new THREE.Vector3(n.y, -n.x, 0);
const C = new THREE.Vector3(0.2, 0.5, 0);
export const W = C.clone().addScaledVector(h, POIGNET[1]).addScaledVector(n, POIGNET[2]).add(new THREE.Vector3(0, 0, 0.15 + POIGNET[0]));
export const J = new THREE.Vector3();
export const E = new THREE.Vector3();
export const PLI = new THREE.Vector3();
placerBras(W, 1, J, E, PLI);
// Du poignet vers le coude, dans le repère de la main.
const d = E.clone().sub(W).normalize();
export const VERS_COUDE = new THREE.Vector3(d.z, d.dot(h), d.dot(n));

export const H = new THREE.Vector3(...HANCHE);
export const G = new THREE.Vector3(...GENOU);
// Ourlet du pantalon, sur la tige de la bottine.
const pente = 1.187;
const [cx, cy] = [0.059, 0.124];
export const CHEVILLE = new THREE.Vector3(0.656 + cx * Math.cos(pente) - cy * Math.sin(pente), 0.097 + cx * Math.sin(pente) + cy * Math.cos(pente), 0.2);
const t = (v) => v.toArray().map((q) => +q.toFixed(6));
export const POSE = { epaule: EPAULE, coude: t(E), poignet: t(W), pli: t(PLI), hanche: HANCHE, genou: GENOU, cheville: t(CHEVILLE) };
