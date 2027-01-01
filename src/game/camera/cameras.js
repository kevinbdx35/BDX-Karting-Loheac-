// Caméras : vue cockpit (principale) et vue extérieure de contrôle.
//
// La vue cockpit réagit à la conduite par de petits mouvements filtrés :
// recul à l'accélération, plongée au freinage, roulis et regard vers la
// corde en virage, vibrations avec la vitesse et sur les vibreurs. Les
// amplitudes restent faibles pour ne jamais gêner la lecture de la piste.

import * as THREE from "three";

const borner = THREE.MathUtils.clamp;

export function creerCameras(cfg, modele, aspect) {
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
  const f = { recul: 0, tangage: 0, roulis: 0, regard: 0, secousse: 0, champ: champBase, lateral: 0 };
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
    mettreAJour(etat, dt) {
      const k = 1 - Math.exp(-dt * 7);
      const vitesse = Math.abs(etat.vx);
      const part = Math.min(1, vitesse / cfg.moteur.vitesseRegimeMax);

      f.recul += (borner(etat.ax * 0.0045, -0.035, 0.03) - f.recul) * k;
      f.tangage += (borner(etat.ax * 0.0028, -0.022, 0.018) - f.tangage) * k;
      f.roulis += (borner(etat.ay * 0.0022, -0.028, 0.028) - f.roulis) * k;
      f.lateral += (borner(-etat.ay * 0.0028, -0.03, 0.03) - f.lateral) * k;
      f.regard += (borner(etat.braquage * 0.45 + etat.lacet * 0.07, -0.26, 0.26) - f.regard) * (1 - Math.exp(-dt * 4));

      // Vibrations : moteur et roulement, vibreurs, herbe, chocs.
      let amplitude = 0.0007 + 0.0016 * part;
      if (vitesse > 1) amplitude += 0.0035 * Math.min(2, etat.rouesSurVibreur) + (etat.horsPiste ? 0.006 * Math.min(1, vitesse / 8) : 0);
      f.secousse = Math.max(f.secousse * Math.exp(-dt * 6), Math.min(0.03, etat.choc * 0.004));
      amplitude += f.secousse;
      phase += dt * (38 + 30 * part);
      const vy = Math.sin(phase * 2.3) * 0.6 + Math.sin(phase * 3.7 + 1.3) * 0.4;
      const vz = Math.sin(phase * 1.9 + 0.7);

      cockpit.position.set(ox - f.recul, oy + vy * amplitude, oz + f.lateral + vz * amplitude * 0.5);
      cockpit.rotation.set(f.tangage + vy * amplitude * 0.25, -Math.PI / 2 - f.regard, f.roulis);

      const champ = champBase + 7 * part * part;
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
