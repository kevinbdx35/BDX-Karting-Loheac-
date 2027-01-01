# Karting Lohéac

Simulateur de karting 3D en vue cockpit sur la boucle de compétition du circuit de Lohéac (Bretagne). Un jeu BDX Production.

Simulation indépendante, sans lien officiel avec le circuit.

## État : première version jouable

- Boucle de compétition reproduite à partir d'OpenStreetMap (1 213 m dans le jeu pour 1 221 m relevés, sens horaire).
- Kart Découverte : modèle 3D, vue cockpit, physique propre au karting.
- Entraînement libre : chronomètre, tours, meilleur temps, record conservé dans le navigateur.
- Vue de contrôle (`/controle/`) : piste du jeu superposée à l'orthophoto IGN.

À venir : karts Sport et Compétition, adversaires, courses, sons.

## Commandes

```
npm install      installe les dépendances (Astro, Three.js)
npm run dev      serveur de développement
npm test         tests de la piste, de la physique, du chrono et d'un tour complet
npm run build    construction de production dans dist/
npm run piste    régénère les données de piste depuis l'extrait OSM
```

Ajouter `?diag` à l'adresse du jeu affiche la cadence d'affichage et le coût de la scène.

## Organisation

```
data/osm/                 extrait OpenStreetMap brut (source du tracé)
tools/generer-piste.mjs   extrait OSM vers données de jeu
src/pages/                accueil et jeu, vue de contrôle
src/game/
  track/                  géométrie de la piste (sans rendu), maillage, décor, cotes
  config/karts/           un fichier de réglages par kart
  physics/                moteur physique, indépendant du rendu et de la catégorie
  karts/                  modèles 3D
  camera/                 vue cockpit et vue extérieure
  input/                  clavier et tactile
  timing/                 chronométrage
  modes/                  entraînement libre
  render/                 scène, lumière, textures générées
  ui/                     affichage tête haute
tests/                    scripts Node, sans dépendance
```

La physique, la piste et le chronométrage ne dépendent pas de Three.js : ils se testent sans navigateur.

### Ajouter un kart

1. Créer `src/game/config/karts/<nom>.js` sur le modèle de `decouverte.js`.
2. Créer son modèle 3D dans `src/game/karts/` (même contrat que `modele-decouverte.js`).
3. L'ajouter à `src/game/config/karts/index.js`.

Le moteur physique n'a pas à être modifié.

## Fidélité géographique

Le tracé de l'axe vient d'OpenStreetMap. Tout le reste est estimé et documenté dans `src/game/track/dimensions.js` : largeurs (mesurées sur l'orthophoto IGN), ligne de départ, vibreurs, dégagements, barrières, hauteur des bâtiments. Le relief n'est pas modélisé. Aucune de ces valeurs n'est une cote officielle.

## Déploiement

GitHub Pages, par GitHub Actions (`.github/workflows/deploy.yml`) à chaque envoi sur `main`. Le chemin de base `/BDX-Karting-Loheac-/` est défini dans `astro.config.mjs`.

## Crédits

- Tracé et emprises : © les contributeurs d'OpenStreetMap, licence ODbL.
- Orthophoto de la vue de contrôle : IGN, BD ORTHO, Licence Ouverte 2.0.
- Ciel : « Kloofendal 48d Partly Cloudy (Pure Sky) », Greg Zaal et Jarod Guest, Poly Haven, CC0.
- Asphalte : « Asphalt Pit Lane », Dimitrios Savva, Poly Haven, CC0.
- Herbe : « Sparse Grass », Amal Kumar, Poly Haven, CC0.
- Arbres et haies : vues des modèles « Jacaranda Tree » et « Tree Small 02 » (Rico Cilliers), « Island Tree 01 » (Rob Tuytel et Rico Cilliers) et « Searsia Lucida » (James Ray Cock et Jenelle van Heerden), Poly Haven, CC0.
- Autres textures : générées par le jeu.

## Licence

© 2027 kevinbdx35, tous droits réservés : on peut jouer librement en ligne, mais pas copier, modifier ni republier le jeu sans accord écrit. Les données géographiques, les sons, les polices et les bibliothèques gardent leur propre licence. Détail dans [LICENSE](LICENSE). Le site publie aussi `public/licences.txt`, avec le texte complet des licences de tiers ; `tests/licences.mjs` échoue s'il n'est plus à jour.

## Sons

Les sons viennent de BigSoundBank.com (Joseph Sardin), sous licence CC0. `npm run sons`
les télécharge et n'en garde que le passage utile dans `public/sons/` ; la liste des
sons retenus est dans `tools/preparer-sons.mjs`, les boucles dans `src/game/audio/sons.js`.
Le moteur mêle deux enregistrements selon le régime : à bas régime un vrai kart 6,5 ch
4 temps au ralenti (« Go kart start » par Hanbaal, Freesound.org, CC0), à haut régime un
monocylindre 4 temps en charge (groupe électrogène), faute d'enregistrement libre d'un
kart à haut régime. Le vent est généré, sans fichier.

## Mobile

Sur téléphone, le jeu passe en plein écran au lancement et se verrouille en paysage
quand le navigateur le permet (Android). Safari sur iPhone ne permet pas le plein écran
d'une page : ajouter le jeu à l'écran d'accueil l'ouvre sans barres de navigation.
