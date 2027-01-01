// Résolution adaptative : quand la cadence baisse, l'image 3D est calculée un
// peu moins finement, puis retrouve sa finesse dès que possible. L'affichage
// (chrono, vitesse) est du texte de la page : il reste toujours net.
//
// Seule la cadence réelle est observée, donc cela marche partout. Si une
// baisse n'apporte rien (processeur saturé, écran à 30 Hz), elle est annulée.

export const PALIERS = [1, 0.9, 0.8, 0.7]; // part de la résolution du profil

const FENETRE = 1; // durée d'une mesure, en secondes
const BASSE = 54; // en dessous : on allège
const HAUTE = 58; // au-dessus, durablement : on tente un palier plus fin
const GAIN_UTILE = 1.04; // une baisse doit rapporter au moins 4 %
const ATTENTE_MIN = 5; // secondes stables avant de remonter
const ATTENTE_MAX = 60;
const REPOS = 30; // pause après une baisse inutile

export function creerAdaptation() {
  let palier = 0;
  let duree = 0;
  let images = 0;
  let basses = 0; // fenêtres lentes consécutives
  let stable = 0; // secondes à pleine cadence
  let repos = 2; // le démarrage est toujours irrégulier
  let attente = ATTENTE_MIN;
  let reference = 0; // cadence avant la baisse à juger
  let montee = false; // vient-on de remonter d'un palier ?

  const aller = (p) => {
    palier = p;
    basses = stable = 0;
  };

  function juger(ips) {
    if (reference) {
      const inutile = ips < reference * GAIN_UTILE;
      reference = 0;
      if (inutile) {
        repos = REPOS;
        return aller(0);
      }
    }
    if (ips < BASSE) {
      stable = 0;
      basses++;
      // Une remontée ratée se corrige tout de suite, et la suivante attendra.
      if (montee || basses >= 2) {
        if (montee) attente = Math.min(ATTENTE_MAX, attente * 2);
        if (palier < PALIERS.length - 1) {
          reference = montee ? 0 : ips;
          aller(palier + 1);
        }
        montee = false;
      }
      return;
    }
    basses = 0;
    stable = ips >= HAUTE ? stable + FENETRE : 0;
    if (montee && stable >= ATTENTE_MIN) {
      montee = false;
      attente = ATTENTE_MIN;
    }
    if (palier > 0 && stable >= attente) {
      aller(palier - 1);
      montee = true;
    }
  }

  return {
    get echelle() {
      return PALIERS[palier];
    },
    // À appeler à chaque image, avec sa durée réelle. Renvoie `true` quand
    // l'échelle vient de changer.
    mettreAJour(dt) {
      if (!(dt > 0) || dt > 0.25) return false; // onglet masqué, blocage ponctuel
      if (repos > 0) {
        repos -= dt;
        return false;
      }
      duree += dt;
      images++;
      if (duree < FENETRE) return false;
      const avant = palier;
      juger(images / duree);
      duree = images = 0;
      if (palier === avant) return false;
      repos = Math.max(repos, 0.25); // l'image du changement ne compte pas
      return true;
    },
  };
}
