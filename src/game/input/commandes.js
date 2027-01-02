// Commandes du joueur. Chaque source (clavier, tactile, et plus tard manette)
// fournit les mêmes trois valeurs : direction (-1 à 1), gaz et frein (0 à 1).
// Le clavier étant tout ou rien, les gaz montent sur une courte rampe et le
// frein suit le geste d'un pied (voir doserFrein) ; la direction, elle, est déjà
// progressive dans la physique.
//
// Les touches sont lues par position physique (event.code) : ZQSD sur un
// clavier AZERTY correspond à WASD sur un QWERTY.

const TOUCHES = {
  ArrowUp: "gaz", KeyW: "gaz",
  Space: "espace", ArrowDown: "bas", KeyS: "bas",
  ArrowLeft: "gauche", KeyA: "gauche",
  ArrowRight: "droite", KeyD: "droite",
};
const ACTIONS = { Escape: "pause", KeyP: "pause", KeyR: "remise", KeyC: "camera", KeyM: "son", KeyF: "ecran" };

// Position de la pédale de frein, de 0 à 1, après `dt` secondes. Un appui bref
// freine peu, un appui tenu monte jusqu'à un freinage ferme, que le pied allège
// en virage : il suit l'appui latéral ressenti (`ay`, m/s²) et pas seulement le
// volant, car le kart tourne encore quand on vient de lâcher la touche. Il
// allège davantage si l'arrière part (`pivot`, rad/s) : c'est une aide.
// `fond` : pédale écrasée, les roues se bloquent. Ce n'est pas un antiblocage :
// rien ici ne regarde les pneus, et dépasser la limite reste possible.
export function doserFrein(pedale, { frein, fond, direction, ay = 0, pivot = 0 }, { appuiFerme, appuiVirage, appuiLateral, appuiPivot, pivotDebut, pivotFin }, dt) {
  const virage = Math.min(1, Math.max(Math.abs(direction), Math.abs(ay) / appuiLateral));
  const ferme = appuiFerme + (appuiVirage - appuiFerme) * virage;
  const part = Math.min(1, Math.max(0, (pivot - pivotDebut) / (pivotFin - pivotDebut)));
  const cible = fond ? 1 : frein ? ferme + (appuiPivot - ferme) * part : 0;
  if (pedale >= cible) return Math.max(cible, pedale - dt / (frein || fond ? 0.5 : 0.12));
  const vitesse = fond ? 1 / 0.14 : pedale < 0.35 ? 3.3 : 1.6; // course par seconde
  return Math.min(cible, pedale + vitesse * dt);
}

// Ce que demandent les touches, à la vitesse `vx` (m/s, positive vers l'avant).
// Espace freine, et tient le kart à l'arrêt. Flèche bas ou S recule : en
// roulant, rien ; presque arrêté, le kart finit de s'arrêter puis recule. Les
// deux ensemble écrasent la pédale. Le bouton tactile, seul de son espèce,
// freine puis recule.
export const VITESSE_RECUL = 1.5;
export function lirePedale({ frein, espace, bas }, vx = 0) {
  const recule = bas && !espace && vx < VITESSE_RECUL;
  return { frein: frein || espace || recule, fond: espace && bas, maintien: espace };
}

// Braquage demandé par la barre tactile, selon la position du curseur (-1 à 1).
// La barre est courte, à portée de pouce : une petite zone neutre tient la ligne
// droite, et la réponse est plus douce près du centre, pleine en bout de course.
const ZONE_NEUTRE = 0.06;
export function lireBarre(position) {
  const course = Math.max(0, (Math.min(1, Math.abs(position)) - ZONE_NEUTRE) / (1 - ZONE_NEUTRE));
  return Math.sign(position) * course * (0.6 + 0.4 * course) || 0;
}

export function creerCommandes({ surAction, actif, freins }) {
  const appuis = { gaz: false, frein: false, espace: false, bas: false, gauche: false, droite: false };
  const valeurs = { direction: 0, gaz: 0, frein: 0, maintien: false };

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
    relacherBarre();
  };
  let relacherBarre = () => {};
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

  // Barre de direction tactile (data-barre="direction") : le doigt glisse de
  // gauche à droite, le curseur le suit et revient au centre au relâcher.
  const barre = document.querySelector('[data-barre="direction"]');
  const curseur = barre?.querySelector("[data-curseur]");
  let doigt = null;
  let barreValeur = 0;
  const poserCurseur = (valeur, decalage) => {
    barreValeur = valeur;
    if (curseur) curseur.style.transform = `translateX(${decalage.toFixed(1)}px)`;
  };
  const suivre = (e) => {
    const cadre = barre.getBoundingClientRect();
    const course = (cadre.width - curseur.offsetWidth) / 2;
    const brut = Math.max(-1, Math.min(1, (e.clientX - cadre.left - cadre.width / 2) / course));
    poserCurseur(lireBarre(brut), brut * course);
  };
  const barreBas = (e) => {
    e.preventDefault();
    if (doigt !== null) return;
    doigt = e.pointerId;
    barre.setPointerCapture?.(e.pointerId);
    barre.dataset.tenue = "";
    suivre(e);
  };
  const barreBouge = (e) => {
    if (e.pointerId === doigt) suivre(e);
  };
  const barreHaut = (e) => {
    if (e && e.pointerId !== doigt) return;
    doigt = null;
    if (barre) delete barre.dataset.tenue;
    poserCurseur(0, 0);
  };
  relacherBarre = () => barreHaut();
  if (barre && curseur) {
    barre.addEventListener("pointerdown", barreBas);
    barre.addEventListener("pointermove", barreBouge);
    for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) barre.addEventListener(type, barreHaut);
  }

  return {
    // `sensation` : ce que le pilote ressent du kart (voir `ressenti`) ; `vx` :
    // sa vitesse vers l'avant.
    lire(dt, sensation = {}, vx = 0) {
      const vers = (actuel, cible, duree) => {
        const pas = dt / duree;
        return actuel + Math.max(-pas, Math.min(pas, cible - actuel));
      };
      valeurs.gaz = vers(valeurs.gaz, appuis.gaz ? 1 : 0, appuis.gaz ? 0.18 : 0.1);
      valeurs.direction = doigt !== null ? barreValeur : (appuis.droite ? 1 : 0) - (appuis.gauche ? 1 : 0);
      const { maintien, ...pedale } = lirePedale(appuis, vx);
      valeurs.maintien = maintien;
      valeurs.frein = doserFrein(valeurs.frein, { ...pedale, direction: valeurs.direction, ...sensation }, freins, dt);
      return valeurs;
    },
    relacher,
    detruire() {
      window.removeEventListener("keydown", bas);
      window.removeEventListener("keyup", haut);
      window.removeEventListener("blur", relacher);
      if (barre && curseur) {
        barre.removeEventListener("pointerdown", barreBas);
        barre.removeEventListener("pointermove", barreBouge);
        for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) barre.removeEventListener(type, barreHaut);
        barreHaut();
      }
      for (const [bouton, on, off] of ecouteurs) {
        bouton.removeEventListener("pointerdown", on);
        for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) bouton.removeEventListener(type, off);
      }
    },
  };
}
