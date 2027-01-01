// Panneau de réglage du rendu, affiché seulement en mode diagnostic (?diag).
// Un curseur par entrée de REGLAGES ; chaque changement est appliqué aussitôt.
// Sans dépendance : quelques éléments HTML, retirés par `retirer()`.

const NOMS = {
  exposition: "Exposition",
  reflets: "Reflets du ciel",
  vernis: "Vernis",
  vernisRugosite: "Rugosité du vernis",
  champVitesse: "Champ à pleine vitesse (°)",
};

export function creerPanneau(racine, jeu) {
  const panneau = document.createElement("details");
  panneau.className = "panneau-rendu";
  const titre = document.createElement("summary");
  titre.textContent = "Réglages du rendu";
  panneau.append(titre);

  const depart = { ...jeu.reglages };
  const lignes = [];
  for (const [cle, [min, max, pas]] of Object.entries(jeu.bornes)) {
    const ligne = document.createElement("label");
    const nom = document.createElement("span");
    nom.textContent = NOMS[cle] ?? cle;
    const valeur = document.createElement("output");
    const curseur = document.createElement("input");
    curseur.type = "range";
    curseur.min = String(min);
    curseur.max = String(max);
    curseur.step = String(pas);
    const afficher = () => {
      curseur.value = String(jeu.reglages[cle]);
      valeur.textContent = String(Math.round(jeu.reglages[cle] * 100) / 100);
    };
    curseur.addEventListener("input", () => {
      jeu.reglages[cle] = Number(curseur.value);
      valeur.textContent = curseur.value;
      jeu.appliquerReglages();
    });
    afficher();
    lignes.push(afficher);
    ligne.append(nom, valeur, curseur);
    panneau.append(ligne);
  }

  const retablir = document.createElement("button");
  retablir.type = "button";
  retablir.textContent = "Rétablir";
  retablir.addEventListener("click", () => {
    Object.assign(jeu.reglages, depart);
    jeu.appliquerReglages();
    lignes.forEach((afficher) => afficher());
  });
  panneau.append(retablir);

  // Les touches du jeu ne doivent pas déplacer un curseur resté sélectionné.
  panneau.addEventListener("keydown", (e) => e.stopPropagation());
  racine.append(panneau);
  return {
    retirer() {
      Object.assign(jeu.reglages, depart);
      panneau.remove();
    },
  };
}
