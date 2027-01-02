// Réglages du rendu, centralisés. Le jeu les lit ici ; le panneau de
// diagnostic (?diag) les modifie en direct puis appelle `appliquer`.

export const REGLAGES = {
  exposition: 1.16, // exposition du tone mapping ACES
  reflets: 2.2, // intensité du reflet du ciel sur le kart (voir ambiance.js)
  vernis: 0.45, // couche de vernis de la carrosserie et du casque (0 à 1)
  vernisRugosite: 0.06,
  champVitesse: 9, // ouverture du champ de vision à pleine vitesse (degrés)
};

// Direction vers le soleil (x, y vers le haut, z), commune à la lumière de la
// scène et au feuillage.
export const SOLEIL = [-0.45, 0.72, 0.52];

// Lumière reçue du ciel par une surface horizontale, et lumière du soleil (RVB
// linéaire). Le ciel est bleu et le soleil doré : au soleil leurs teintes se
// compensent, à l'ombre il ne reste que le bleu.
export const LUMIERE_CIEL = [0.935, 1.095, 1.38];
export const LUMIERE_SOLEIL = [3.1, 2.717, 1.936];

// Bornes proposées par le panneau : [minimum, maximum, pas].
export const BORNES = {
  exposition: [0.6, 1.8, 0.02],
  reflets: [0, 3, 0.05],
  vernis: [0, 1, 0.05],
  vernisRugosite: [0, 0.5, 0.01],
  champVitesse: [0, 20, 0.5],
};
