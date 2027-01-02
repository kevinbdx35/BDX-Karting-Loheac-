// Met le modèle 3D d'un kart en accord avec son état physique : position,
// volant, direction, roues, transmission, pédales, bras et pieds du pilote,
// tableau de bord. Commun à tous les karts.

import * as THREE from "three";
import { tendre } from "./modele-decouverte.js";
import { placerBras, placerJambe, tenirJante, tournerBuste } from "./bras.js";
import { formaterTemps } from "../timing/chrono.js";

const main = new THREE.Vector3();
const epaule = new THREE.Vector3();
const coude = new THREE.Vector3();
const hanche = new THREE.Vector3();
const genou = new THREE.Vector3();
const pli = new THREE.Vector3(); // où pointe le coude ou le genou
const repere = new THREE.Matrix4();
const prise = new THREE.Matrix4();
const buste = new THREE.Matrix4();
const AXE_Z = new THREE.Vector3(0, 0, 1);

export function creerAffichage(modele, cfg) {
  let dernierEcran = -1;
  const e2 = modele.ecran;

  function dessinerEcran(etat, chrono) {
    const c = e2.ctx;
    c.fillStyle = "#070b10";
    c.fillRect(0, 0, 256, 128);
    c.fillStyle = "#eef2f4";
    c.font = "700 76px system-ui, sans-serif";
    c.textAlign = "right";
    c.textBaseline = "alphabetic";
    c.fillText(String(Math.round(Math.abs(etat.vx) * 3.6)), 168, 84);
    c.font = "500 22px system-ui, sans-serif";
    c.textAlign = "left";
    c.fillStyle = "#8d9aa5";
    c.fillText("km/h", 176, 84);
    // Barre de régime.
    const part = Math.min(1, (etat.regime - cfg.moteur.regimeRalenti) / (cfg.moteur.regimeMax - cfg.moteur.regimeRalenti));
    c.fillStyle = "#1b242e";
    c.fillRect(14, 12, 228, 10);
    c.fillStyle = part > 0.92 ? "#ff5b2e" : "#eef2f4";
    c.fillRect(14, 12, 228 * Math.max(0, part), 10);
    c.font = "500 20px system-ui, sans-serif";
    c.fillStyle = "#b9c4cc";
    c.fillText(chrono?.enCours ? formaterTemps(chrono.temps).slice(0, -2) : "lancement", 14, 116);
    e2.texture.needsUpdate = true;
  }

  return {
    mettreAJour(etat, chrono, dt, temps, sol = null, commandes = null) {
      const g = modele.groupe;
      g.position.set(etat.x, 0, etat.z);
      g.rotation.y = -etat.cap;
      // Légère prise de roulis et plongée du châssis.
      // S'y ajoute ce que le sol transmet : le châssis tressaute sous le
      // pilote, le volant réagit dans les mains.
      modele.chassis.position.y = sol ? sol.pilonnement : 0;
      modele.chassis.rotation.x = THREE.MathUtils.clamp(-etat.ay * 0.0016, -0.03, 0.03) - (sol ? sol.roulis : 0);
      modele.chassis.rotation.z = THREE.MathUtils.clamp(etat.ax * 0.0015, -0.02, 0.02) + (sol ? sol.tangage : 0);

      modele.volant.rotation.z = -etat.braquage * modele.demultiplication + (sol ? sol.volant * 6 : 0);
      for (const pivot of modele.pivotsAvant) pivot.rotation.y = -etat.braquage;
      modele.roues.forEach((roue, i) => {
        // L'essieu arrière a sa propre vitesse : bloqué au freinage, il s'arrête.
        roue.rotation.z -= ((i >= 2 ? etat.rotationAr : null) ?? etat.vx / modele.rayons[i]) * dt;
      });
      // Transmission : l'arbre tourne avec les roues arrière et entraîne tout.
      const t = modele.transmission;
      const tourArbre = modele.roues[2].rotation.z;
      t.arbre.rotation.z = tourArbre;
      t.pignon.rotation.z = tourArbre * t.rapport;
      t.chaine.avancer(tourArbre * t.rayonCouronne);
      modele.levier.rotation.z = modele.volant.rotation.z;
      // Pédales : le pied bascule sur son talon, la jambe le suit.
      modele.pieds.forEach((p, i) => {
        const appui = commandes ? (i === 0 ? commandes.frein : commandes.gaz) : 0;
        const angle = p.repos - p.course * appui;
        if (p.pedale.rotation.z === angle) return;
        p.pedale.rotation.z = angle;
        p.talon.rotation.z = angle * p.suivi;
        main.subVectors(p.cheville, p.talon.position).applyAxisAngle(AXE_Z, angle * p.suivi).add(p.talon.position);
        placerJambe(main, i === 0 ? -1 : 1, p.tibia, hanche, genou, pli);
        modele.corps.plierJambe(i, hanche, genou, main, pli);
      });

      // Les mains, puis le buste, accompagnent le volant.
      modele.mains.forEach((m, i) => tenirJante(m, i === 0 ? -1 : 1, i === 0 ? -etat.braquage : etat.braquage));
      modele.corps.pivoter(tournerBuste(etat.braquage, buste));
      // Bras : de l'épaule au poignet, dans le repère du châssis.
      modele.chassis.updateMatrixWorld(true);
      repere.copy(modele.chassis.matrixWorld).invert();
      modele.biellettes.forEach((biellette, i) => {
        const [levier, roue] = modele.rotules[i];
        tendre(biellette, main.setFromMatrixPosition(levier.matrixWorld).applyMatrix4(repere), coude.setFromMatrixPosition(roue.matrixWorld).applyMatrix4(repere));
      });
      modele.mains.forEach((m, i) => {
        main.setFromMatrixPosition(modele.poignets[i].matrixWorld).applyMatrix4(repere);
        // Bras et avant-bras gardent leur longueur : le coude plie vers le bas
        // et l'extérieur ; l'épaule suit le buste (voir bras.js).
        placerBras(main, i === 0 ? -1 : 1, epaule, coude, pli, i === 0 ? -etat.braquage : etat.braquage, buste);
        modele.corps.plierBras(i, epaule, coude, main, pli);
        modele.gants.plier(i, prise.multiplyMatrices(repere, m.matrixWorld), coude);
      });

      if (temps - dernierEcran > 0.1) {
        dernierEcran = temps;
        dessinerEcran(etat, chrono);
      }
    },
    vueCockpit(active) {
      for (const o of modele.vueExterieure) o.visible = !active;
      modele.corps.membresSeuls(active);
    },
  };
}
