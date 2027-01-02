// Met le modèle 3D d'un kart en accord avec son état physique : position,
// volant, direction, roues, transmission, pédales, bras et pieds du pilote,
// tableau de bord. Commun à tous les karts.

import * as THREE from "three";
import { tendre } from "./modele-decouverte.js";
import { LARGE, SORTIE, plierManchette } from "./gant.js";
import { formaterTemps } from "../timing/chrono.js";

const main = new THREE.Vector3();
const epaule = new THREE.Vector3();
const coude = new THREE.Vector3();
const axe = new THREE.Vector3();
const pli = new THREE.Vector3();
const sortie = new THREE.Vector3(); // de la main vers l'avant-bras
const large = new THREE.Vector3(); // côté large du poignet
const repere = new THREE.Matrix4();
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
        pli.subVectors(p.cheville, p.talon.position).applyAxisAngle(AXE_Z, angle * p.suivi).add(p.talon.position);
        tendre(p.jambe, p.hanche, pli);
      });

      // Bras : de l'épaule au poignet, dans le repère du châssis.
      modele.chassis.updateMatrixWorld(true);
      repere.copy(modele.chassis.matrixWorld).invert();
      modele.biellettes.forEach((biellette, i) => {
        const [levier, roue] = modele.rotules[i];
        tendre(biellette, main.setFromMatrixPosition(levier.matrixWorld).applyMatrix4(repere), coude.setFromMatrixPosition(roue.matrixWorld).applyMatrix4(repere));
      });
      modele.mains.forEach((m, i) => {
        modele.poignets[i].getWorldPosition(main);
        modele.chassis.worldToLocal(main);
        // Le coude se place pour que bras et avant-bras gardent leur
        // longueur : il plie vers le bas et l'extérieur.
        // Bras presque tendu (grand braquage) : l'épaule avance vers le
        // volant, comme celle d'un vrai pilote, au lieu d'allonger le bras.
        epaule.copy(modele.epaules[i]);
        axe.subVectors(main, epaule);
        const manque = axe.length() - modele.longueurBras * 0.97;
        if (manque > 0) epaule.addScaledVector(axe.normalize(), Math.min(manque, modele.avanceEpaule));
        modele.deltoides[i].position.copy(epaule);
        axe.subVectors(main, epaule);
        const d = axe.length();
        axe.divideScalar(d);
        const demi = Math.max(modele.longueurBras / 2, d / 2);
        const fleche = Math.sqrt(Math.max(0, demi * demi - (d / 2) * (d / 2)));
        pli.set(0, -0.55, i === 0 ? -0.85 : 0.85);
        pli.addScaledVector(axe, -pli.dot(axe)).normalize();
        coude.copy(epaule).addScaledVector(axe, d / 2).addScaledVector(pli, fleche);
        tendre(modele.bras[i], epaule, coude);
        modele.coudes[i].position.copy(coude);
        // Manchette : elle sort de la main et rejoint la manche 9 cm plus
        // loin, en pliant avec le poignet ; la manche s'arrête à l'intérieur.
        axe.subVectors(coude, main).normalize();
        tendre(modele.avantBras[i], coude, pli.copy(main).addScaledVector(axe, 0.062));
        repere.copy(modele.chassis.matrixWorld).invert().multiply(m.matrixWorld);
        sortie.copy(SORTIE).transformDirection(repere);
        large.copy(LARGE).transformDirection(repere);
        plierManchette(modele.manchettes[i], i === 0 ? -1 : 1, main, sortie, pli.copy(main).addScaledVector(axe, 0.09), axe, large);
      });

      if (temps - dernierEcran > 0.1) {
        dernierEcran = temps;
        dessinerEcran(etat, chrono);
      }
    },
    vueCockpit(active) {
      for (const o of modele.vueExterieure) o.visible = !active;
    },
  };
}
