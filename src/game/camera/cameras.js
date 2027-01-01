// Caméras : vue cockpit (principale) et vue extérieure de contrôle.
//
// La vue cockpit est la tête du pilote, pas une caméra vissée au châssis :
//   - la tête a de l'inertie : un ressort amorti la pousse vers l'avant au
//     freinage, la plaque en arrière à l'accélération, vers l'extérieur en
//     virage, avec un léger dépassement avant de se stabiliser ;
//   - le cou n'absorbe qu'une partie des secousses du châssis : le kart
//     vibre donc sous les yeux du pilote (voir sensations.js) ;
//   - le regard part vers le virage qui arrive, comme le fait un pilote.
// Les amplitudes restent faibles pour ne jamais gêner la lecture de la piste.

import * as THREE from "three";
import { REGLAGES } from "../render/reglages.js";

const borner = THREE.MathUtils.clamp;

// Ressort amorti : pulsation (rad/s) et amortissement réduit.
const RESSORT = 13;
const AMORTI = 0.5;

export function creerCameras(cfg, modele, aspect, piste = null) {
  const [ox, oy, oz] = cfg.camera.oeil;
  // Sur un écran étroit (téléphone tenu droit), le champ vertical est élargi
  // pour conserver une vue latérale suffisante.
  const champPour = (rapport) => {
    if (rapport >= 1.2) return cfg.camera.champ;
    const demi = Math.tan(THREE.MathUtils.degToRad(cfg.camera.champ) / 2) * (1.2 / rapport);
    return Math.min(100, THREE.MathUtils.radToDeg(2 * Math.atan(demi)));
  };
  let champBase = champPour(aspect);
  const cockpit = new THREE.PerspectiveCamera(champBase, aspect, 0.12, 1400);
  cockpit.rotation.order = "YXZ";
  modele.groupe.add(cockpit);

  const exterieure = new THREE.PerspectiveCamera(58, aspect, 0.3, 1400);
  const cible = new THREE.Vector3();
  const voulue = new THREE.Vector3();
  let capLisse = null;

  // Valeurs filtrées.
  const f = { tangage: 0, roulis: 0, regard: 0, secousse: 0, champ: champBase };
  // Tête : écart au repos et vitesse, en long (x) et en travers (z).
  const tete = { x: 0, vx: 0, z: 0, vz: 0 };
  let phase = 0;

  return {
    cockpit,
    exterieure,
    mode: "cockpit",
    get active() {
      return this.mode === "cockpit" ? cockpit : exterieure;
    },
    basculer() {
      this.mode = this.mode === "cockpit" ? "exterieure" : "cockpit";
      capLisse = null;
      return this.mode;
    },
    redimensionner(rapport) {
      cockpit.aspect = exterieure.aspect = rapport;
      champBase = champPour(rapport);
      cockpit.updateProjectionMatrix();
      exterieure.updateProjectionMatrix();
    },
    mettreAJour(etat, dt, sol = null) {
      const k = 1 - Math.exp(-dt * 7);
      const vitesse = Math.abs(etat.vx);
      const part = Math.min(1, vitesse / cfg.moteur.vitesseRegimeMax);

      // Inertie de la tête. Position d'équilibre : opposée à l'accélération.
      const cibleX = borner(-etat.ax * 0.0052, -0.034, 0.045);
      const cibleZ = borner(-etat.ay * 0.0034, -0.036, 0.036);
      for (let reste = dt; reste > 1e-5; reste -= 1 / 120) {
        const pas = Math.min(reste, 1 / 120);
        tete.vx += (RESSORT * RESSORT * (cibleX - tete.x) - 2 * AMORTI * RESSORT * tete.vx) * pas;
        tete.x += tete.vx * pas;
        tete.vz += (RESSORT * RESSORT * (cibleZ - tete.z) - 2 * AMORTI * RESSORT * tete.vz) * pas;
        tete.z += tete.vz * pas;
      }
      // La tête bascule avec son déplacement : elle pique au freinage, se
      // relève à l'accélération, et penche en virage.
      f.tangage += (-tete.x * 0.55 - f.tangage) * k;
      f.roulis += (borner(etat.ay * 0.0026, -0.034, 0.034) - f.roulis) * k;

      // Regard : vers le virage qui arrive (courbure de la piste un peu plus
      // loin, d'autant plus loin que l'on va vite), complété par le braquage.
      let anticipation = 0;
      if (piste && etat.vx > 2 && !etat.horsPiste) {
        const loin = 5 + etat.vx * 0.55;
        const i = Math.round(piste.boucler(etat.s + loin) / piste.pas) % piste.n;
        const j = Math.round(piste.boucler(etat.s + loin * 0.5) / piste.pas) % piste.n;
        anticipation = (piste.courbure[i] + piste.courbure[j]) * 1.15;
      }
      const cibleRegard = borner(anticipation + etat.braquage * 0.32 + etat.lacet * 0.05, -0.34, 0.34);
      f.regard += (cibleRegard - f.regard) * (1 - Math.exp(-dt * 3.2));

      // Vibration du moteur : fine, elle suit le régime.
      const regime = borner((etat.regime - cfg.moteur.regimeRalenti) / (cfg.moteur.regimeMax - cfg.moteur.regimeRalenti), 0, 1);
      phase += dt * (55 + 90 * regime);
      const moteur = (Math.sin(phase) * 0.6 + Math.sin(phase * 2.17 + 1.3) * 0.4) * (0.0005 + 0.0005 * regime);
      // Choc contre une barrière : secousse brève.
      f.secousse = Math.max(f.secousse * Math.exp(-dt * 7), Math.min(0.035, etat.choc * 0.0045));
      const choc = f.secousse * Math.sin(phase * 0.9);

      // Le cou absorbe une partie de ce que le sol envoie dans le châssis.
      const pilon = sol ? sol.pilonnement * 0.55 : 0;
      const tangageSol = sol ? sol.tangage * 0.3 : 0;
      const roulisSol = sol ? sol.roulis * 0.3 : 0;

      cockpit.position.set(ox + tete.x, oy + pilon + moteur + choc, oz + tete.z + choc * 0.5);
      // Rotations de la caméra (ordre YXZ) : x = regard vers le haut,
      // z = inclinaison de la tête.
      cockpit.rotation.set(f.tangage + tangageSol + moteur * 0.3, -Math.PI / 2 - f.regard, f.roulis + roulisSol);

      // Sensation de vitesse : le champ s'ouvre, surtout en fin de ligne droite.
      const champ = champBase + REGLAGES.champVitesse * part * part;
      if (Math.abs(champ - f.champ) > 0.02) {
        f.champ += (champ - f.champ) * k;
        cockpit.fov = f.champ;
        cockpit.updateProjectionMatrix();
      }

      if (this.mode === "exterieure") {
        if (capLisse === null) capLisse = etat.cap;
        let ecart = etat.cap - capLisse;
        ecart = Math.atan2(Math.sin(ecart), Math.cos(ecart));
        capLisse += ecart * (1 - Math.exp(-dt * 4));
        voulue.set(etat.x - Math.cos(capLisse) * 4.6, 1.9, etat.z - Math.sin(capLisse) * 4.6);
        exterieure.position.copy(voulue);
        cible.set(etat.x + Math.cos(etat.cap) * 1.5, 0.5, etat.z + Math.sin(etat.cap) * 1.5);
        exterieure.lookAt(cible);
      }
    },
  };
}
