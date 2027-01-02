// Affichage tête haute : vitesse, chrono, tours, messages. Le texte n'est
// réécrit dans la page que lorsqu'il change.

import { formaterTemps } from "../timing/chrono.js";
import { creerMiniCarte } from "./mini-carte.js";

const CLE_RECORD = (id) => `bdx-karting-loheac:record:${id}`;

export function lireRecord(idKart) {
  try {
    const v = Number.parseFloat(localStorage.getItem(CLE_RECORD(idKart)));
    return Number.isFinite(v) ? v : null;
  } catch {
    return null;
  }
}

export function ecrireRecord(idKart, temps) {
  try {
    localStorage.setItem(CLE_RECORD(idKart), String(temps));
  } catch {
    // Stockage indisponible (navigation privée) : le record reste en mémoire.
  }
}

export function creerHud(racine) {
  const el = (nom) => racine.querySelector(`[data-hud="${nom}"]`);
  const champs = {
    vitesse: el("vitesse"),
    temps: el("temps"),
    tours: el("tours"),
    dernier: el("dernier"),
    meilleur: el("meilleur"),
    record: el("record"),
    message: el("message"),
    alerte: el("alerte"),
  };
  const carte = creerMiniCarte(racine.querySelector("[data-carte]"));
  const affiche = {};
  const ecrire = (nom, texte) => {
    if (affiche[nom] !== texte) {
      affiche[nom] = texte;
      champs[nom].textContent = texte;
    }
  };
  let finMessage = 0;

  return {
    message(texte, duree = 3.5, ton = "neutre") {
      champs.message.textContent = texte;
      champs.message.dataset.ton = ton;
      champs.message.dataset.visible = "oui";
      finMessage = performance.now() + duree * 1000;
    },
    mettreAJour(session, record) {
      const { etat, chrono } = session;
      carte.mettreAJour(etat);
      ecrire("vitesse", String(Math.round(Math.abs(etat.vx) * 3.6)));
      ecrire("temps", chrono.enCours ? formaterTemps(chrono.temps).slice(0, -2) : "Tour de lancement");
      ecrire("tours", String(chrono.tours));
      ecrire("dernier", formaterTemps(chrono.dernier));
      ecrire("meilleur", formaterTemps(chrono.meilleur));
      ecrire("record", formaterTemps(record));
      const alerte = session.aContresens ? "Contresens" : chrono.enCours && !chrono.valide ? "Tour non compté" : "";
      ecrire("alerte", alerte);
      if (finMessage && performance.now() > finMessage) {
        champs.message.dataset.visible = "non";
        finMessage = 0;
      }
    },
  };
}
