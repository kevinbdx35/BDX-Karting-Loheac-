// Commandes du joueur. Chaque source (clavier, tactile, et plus tard manette)
// fournit les mêmes trois valeurs : direction (-1 à 1), gaz et frein (0 à 1).
// Le clavier étant tout ou rien, gaz et frein montent sur une courte rampe ;
// la direction, elle, est déjà progressive dans la physique.
//
// Les touches sont lues par position physique (event.code) : ZQSD sur un
// clavier AZERTY correspond à WASD sur un QWERTY.

const TOUCHES = {
  ArrowUp: "gaz", KeyW: "gaz",
  ArrowDown: "frein", KeyS: "frein", Space: "frein",
  ArrowLeft: "gauche", KeyA: "gauche",
  ArrowRight: "droite", KeyD: "droite",
};
const ACTIONS = { Escape: "pause", KeyP: "pause", KeyR: "remise", KeyC: "camera", KeyM: "son", KeyF: "ecran" };

export function creerCommandes({ surAction, actif }) {
  const appuis = { gaz: false, frein: false, gauche: false, droite: false };
  const valeurs = { direction: 0, gaz: 0, frein: 0 };

  const surTouche = (e, enfoncee) => {
    const role = TOUCHES[e.code];
    if (role) {
      if (actif()) e.preventDefault();
      appuis[role] = enfoncee;
      return;
    }
    if (enfoncee && !e.repeat && ACTIONS[e.code]) {
      e.preventDefault();
      surAction(ACTIONS[e.code]);
    }
  };
  const bas = (e) => surTouche(e, true);
  const haut = (e) => surTouche(e, false);
  const relacher = () => {
    for (const k in appuis) appuis[k] = false;
  };
  window.addEventListener("keydown", bas);
  window.addEventListener("keyup", haut);
  window.addEventListener("blur", relacher);

  // Boutons tactiles : éléments portant data-commande="gaz|frein|gauche|droite".
  const boutons = [...document.querySelectorAll("[data-commande]")];
  const ecouteurs = [];
  for (const bouton of boutons) {
    const role = bouton.dataset.commande;
    const on = (e) => {
      e.preventDefault();
      // Le bouton garde le doigt même s'il glisse en dehors.
      bouton.setPointerCapture?.(e.pointerId);
      appuis[role] = true;
    };
    const off = () => {
      appuis[role] = false;
    };
    bouton.addEventListener("pointerdown", on);
    for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) bouton.addEventListener(type, off);
    ecouteurs.push([bouton, on, off]);
  }

  return {
    lire(dt) {
      const vers = (actuel, cible, duree) => {
        const pas = dt / duree;
        return actuel + Math.max(-pas, Math.min(pas, cible - actuel));
      };
      valeurs.gaz = vers(valeurs.gaz, appuis.gaz ? 1 : 0, appuis.gaz ? 0.18 : 0.1);
      valeurs.frein = vers(valeurs.frein, appuis.frein ? 1 : 0, appuis.frein ? 0.14 : 0.08);
      valeurs.direction = (appuis.droite ? 1 : 0) - (appuis.gauche ? 1 : 0);
      return valeurs;
    },
    relacher,
    detruire() {
      window.removeEventListener("keydown", bas);
      window.removeEventListener("keyup", haut);
      window.removeEventListener("blur", relacher);
      for (const [bouton, on, off] of ecouteurs) {
        bouton.removeEventListener("pointerdown", on);
        for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) bouton.removeEventListener(type, off);
      }
    },
  };
}
