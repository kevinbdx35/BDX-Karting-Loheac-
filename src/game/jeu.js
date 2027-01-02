// Assemble le jeu : piste, kart, caméras, commandes, session, affichage.
// Chargé à la demande depuis la page d'accueil, au lancement d'une session.

import * as THREE from "three";
import { LOHEAC } from "./track/data/loheac.js";
import { construirePiste } from "./track/track.js";
import { construireMaillagePiste } from "./track/maillage.js";
import { ressenti } from "./physics/kart.js";
import { construireDecor } from "./track/decor.js";
import { creerBruit } from "./render/bruit.js";
import { creerTextures } from "./render/textures.js";
import { creerScene } from "./render/scene.js";
import { kartParId } from "./config/karts/index.js";
import { preparerToile } from "./karts/corps.js";
import { construireModele } from "./karts/modele-decouverte.js";
import { creerEtat } from "./physics/kart.js";
import { creerLumiereKart } from "./render/lumiere-kart.js";
import { creerFilage } from "./render/filage.js";
import { creerAffichage } from "./karts/affichage.js";
import { REGLAGES, BORNES } from "./render/reglages.js";
import { PROFILS } from "./render/profils.js";
import { creerAdaptation } from "./render/resolution.js";
import { planterHerbe } from "./track/herbe.js";
import { creerParticules } from "./render/particules.js";
import { creerChronoGpu } from "./render/chrono-gpu.js";
import { chargerCiel } from "./render/ciel.js";
import { chargerPhotos } from "./render/photos.js";
import { creerCameras } from "./camera/cameras.js";
import { creerCommandes } from "./input/commandes.js";
import { creerEntrainement } from "./modes/entrainement.js";
import { creerHud, lireRecord, ecrireRecord } from "./ui/hud.js";
import { formaterTemps } from "./timing/chrono.js";
import { creerAudio } from "./audio/audio.js";
import { creerSensations } from "./camera/sensations.js";

// Laisse le navigateur afficher l'écran de chargement entre deux étapes.
const souffler = () => new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)));

export async function creerJeu({ canvas, hud: racineHud, idKart, profil, contexteAudio, base, surAction, surEtape = () => {} }) {
  surEtape("Tracé du circuit");
  await souffler();
  const piste = construirePiste(LOHEAC);
  const cfg = kartParId(idKart);
  const q = PROFILS[profil] ?? PROFILS.eleve;

  surEtape("Piste et décor");
  await souffler();
  const textures = creerTextures(q.anisotropie);
  textures.bruit = creerBruit();
  // Photos et ciel arrivent ensemble ; pendant ce temps, la toile du pilote se dessine.
  const [photos, ciel] = [chargerPhotos(base, textures, q), chargerCiel(base)];
  preparerToile(!q.ombres);
  await photos;
  const { rendu, scene, suivre, reglerEchelle, redimensionner, refleter, appliquer, liberer } = creerScene(canvas, textures, q, await ciel);
  const maillage = construireMaillagePiste(piste, textures, { ombres: q.ombres });
  scene.add(maillage);
  const decor = construireDecor(piste, textures, { ombres: q.ombres, densite: q.densite });
  scene.add(decor.groupe);
  const herbe = q.herbe ? planterHerbe(piste, q.herbe, q.ombres, textures.bruit) : null;
  if (herbe) scene.add(herbe.groupe);
  // Piste et décor ne bougent jamais : leurs matrices sont calculées une
  // fois, au lieu d'être recomposées à chaque image.
  for (const fixe of [maillage, decor.groupe, ...(herbe ? [herbe.groupe] : [])]) {
    fixe.traverse((o) => {
      o.matrixAutoUpdate = false;
      o.updateMatrix();
    });
  }

  surEtape("Kart");
  await souffler();
  const modele = construireModele(cfg, { ombres: q.ombres });
  scene.add(modele.groupe);
  refleter(modele.groupe);
  const affichage = creerAffichage(modele, cfg);
  // Occlusion et ombre du kart, calculées sur le pilote en position de conduite.
  affichage.mettreAJour(creerEtat(), null, 0, 0);
  const lumiereKart = creerLumiereKart(rendu, scene, modele.groupe, q, {
    mobiles: [modele.chassis, modele.volant, ...modele.pivotsAvant, ...modele.pieds.map((p) => p.talon)],
    exclus: [modele.transmission.pignon, modele.transmission.chaine.maillage, modele.levier, ...modele.biellettes, ...modele.pieds.map((p) => p.pedale)],
    larges: [...modele.vueExterieure, ...modele.roues],
    peaux: [modele.gants.maillage],
    tournantes: [...modele.roues, modele.transmission.arbre, modele.transmission.pignon],
    volant: modele.volant,
    caisse: modele.chassis,
  });
  lumiereKart.equiper(modele.groupe, "kart");
  lumiereKart.equiper(maillage, "sol");
  if (q.ombres) for (const objet of decor.groupe.children) if (objet.receiveShadow) lumiereKart.equiper(objet, "sol");
  if (herbe) lumiereKart.equiperHerbe(herbe.groupe);
  let filage = null;
  if (q.filage) {
    const sols = new Set();
    maillage.traverse((o) => o.material?.map && o.receiveShadow && o.material.customProgramCacheKey().startsWith("sol-") && sols.add(o.material));
    filage = creerFilage(sols);
  }
  const { avantCG, empattement, voie } = cfg.chassis;
  const arriereCG = avantCG - empattement;
  const particules = creerParticules(q.particules, [[avantCG, -voie * 0.44], [avantCG, voie * 0.44], [arriereCG, -voie / 2], [arriereCG, voie / 2]]);
  scene.add(particules.points);
  const cameras = creerCameras(cfg, modele, redimensionner(), piste);
  affichage.vueCockpit(true);
  // Compile les shaders pendant le chargement : sans cela, la première image
  // de chaque matériau fait une saccade.
  await rendu.compileAsync(scene, cameras.active);

  // Le son n'est jamais bloquant : sans lui, le jeu démarre quand même.
  surEtape("Sons");
  let audio = null;
  if (contexteAudio) {
    try {
      audio = await creerAudio(contexteAudio, cfg, base);
    } catch (erreur) {
      console.warn("Son indisponible :", erreur);
    }
  }

  const hud = creerHud(racineHud);
  let record = lireRecord(cfg.id);
  const session = creerEntrainement(piste, cfg, {
    surEvenement(ev) {
      audio?.evenement(ev.type, ev.record);
      if (ev.type === "depart") hud.message("Chrono lancé", 2);
      else if (ev.type === "tour") {
        const battu = record === null || ev.temps < record;
        if (battu) {
          record = ev.temps;
          ecrireRecord(cfg.id, record);
        }
        hud.message(`${battu ? "Nouveau record" : ev.record ? "Meilleur tour" : "Tour"}  ${formaterTemps(ev.temps)}`, 4.5, battu || ev.record ? "record" : "neutre");
      } else if (ev.type === "tour-invalide") {
        hud.message(ev.motif === "contresens" ? "Tour non compté : ligne franchie à contresens" : "Tour non compté : tracé coupé", 4, "alerte");
      } else if (ev.type === "remise") hud.message("Remise en piste", 2);
    },
  });

  const sensations = creerSensations(cfg);
  let enPause = true;
  const commandes = creerCommandes({
    freins: cfg.freins,
    actif: () => !enPause,
    surAction(action) {
      if (action === "remise" && !enPause) session.remettreEnPiste();
      else if (action === "camera" && !enPause) affichage.vueCockpit(cameras.basculer() === "cockpit");
      else if (action === "pause" || action === "son" || action === "ecran") surAction(action);
    },
  });

  const surRedimension = () => cameras.redimensionner(redimensionner());
  window.addEventListener("resize", surRedimension);

  // Mesure de la cadence, lissée, pour le contrôle des performances.
  const perf = { ips: 0, imagesLentes: 0, images: 0 };
  const horloge = new THREE.Timer();
  horloge.connect(document);
  const neutre = { direction: 0, gaz: 0, frein: 0 };
  let ordres = neutre; // dernières commandes lues, pour les pédales

  const adaptation = creerAdaptation();
  let adapter = true;
  let chronoGpu = null; // mode diagnostic seulement
  let cpu = 0;
  let echelleFigee = 1;

  function image() {
    const debut = chronoGpu && performance.now();
    horloge.update();
    const duree = horloge.getDelta();
    const dt = Math.min(duree, 0.1);
    if (!enPause) {
      if (adapter && adaptation.mettreAJour(duree)) reglerEchelle(adaptation.echelle);
      const c = commandes.lire(dt, ressenti(session.etat, cfg), session.etat.vx);
      ordres = c;
      session.avancer(dt, c);
      audio?.mettreAJour(session.etat, c.gaz, sensations.sortie);
      if (dt > 0) {
        perf.ips += (1 / dt - perf.ips) * 0.05;
        perf.images++;
        if (dt > 1 / 40) perf.imagesLentes++;
      }
    }
    const e = session.etat;
    const sol = sensations.mettreAJour(e, enPause ? 0 : dt);
    affichage.mettreAJour(e, session.chrono, enPause ? 0 : dt, session.duree, sol, ordres);
    cameras.mettreAJour(e, enPause ? 0 : dt, sol);
    e.choc = 0;
    suivre(e.x, e.z);
    herbe?.suivre(e.x, e.z);
    particules.mettreAJour(e, enPause ? 0 : dt);
    hud.mettreAJour(session, record);
    chronoGpu?.debut();
    lumiereKart.surHerbe(Math.abs(e.d) > piste.demiLargeur[e.indice] - 1.8);
    lumiereKart.mettreAJour();
    filage?.mettreAJour(enPause ? 0 : e.vx, e.cap);
    rendu.render(scene, cameras.active);
    chronoGpu?.fin();
    if (chronoGpu) cpu += (performance.now() - debut - cpu) * 0.05;
  }

  const jeu = {
    piste,
    decor,
    session,
    perf,
    cfg,
    rendu,
    scene,
    lumiereKart,
    filage,
    particules,
    profil: q,
    reglages: REGLAGES,
    bornes: BORNES,
    // Après une modification de `reglages` : applique exposition et matériaux.
    appliquerReglages: () => appliquer(modele.groupe),
    // Part de la résolution en cours ; `figerEchelle` sert aux mesures.
    echelle: () => (adapter ? adaptation.echelle : echelleFigee),
    figerEchelle(valeur) {
      adapter = false;
      echelleFigee = valeur;
      reglerEchelle(valeur);
    },
    // Mode diagnostic : temps par image du processeur et de la carte graphique.
    chronometrer: () => (chronoGpu ??= creerChronoGpu(rendu.getContext())),
    temps: () => ({ cpu, gpu: chronoGpu?.mediane() ?? null }),
    demarrer() {
      rendu.setAnimationLoop(image);
    },
    pause(active) {
      enPause = active;
      audio?.pause(active);
      if (active) commandes.relacher();
    },
    get enPause() {
      return enPause;
    },
    recommencer() {
      session.recommencer();
      particules.vider();
      hud.message("Nouvelle session", 2);
    },
    remettreEnPiste() {
      session.remettreEnPiste();
      particules.vider();
    },
    record: () => record,
    basculerSon: () => audio?.basculer() ?? false,
    aDuSon: () => audio !== null,
    volume: (valeur) => audio?.volume(valeur) ?? 0,
    reveillerSon: () => {
      if (!enPause) audio?.reveiller();
    },
    // Libère la carte graphique au retour au menu.
    detruire() {
      rendu.setAnimationLoop(null);
      window.removeEventListener("resize", surRedimension);
      commandes.detruire();
      audio?.detruire();
      horloge.dispose();
      scene.traverse((o) => {
        if (!o.isMesh) return;
        o.geometry.dispose();
        for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
          m.map?.dispose();
          m.alphaMap?.dispose();
          m.normalMap?.dispose();
          m.dispose();
        }
      });
      textures.ciel.dispose();
      textures.bruit.dispose();
      particules.liberer();
      lumiereKart.liberer();
      liberer(); // reflet du ciel préfiltré
      rendu.dispose();
      rendu.forceContextLoss(); // rend tout de suite la mémoire graphique
    },
    // Image fixe avant le départ : le rendu tourne, la simulation attend.
    neutre,
  };
  return jeu;
}
