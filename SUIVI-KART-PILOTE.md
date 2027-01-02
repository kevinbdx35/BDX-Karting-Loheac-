# Suivi : kart et pilote

Boucle d'amélioration jugée par un critique indépendant (contexte séparé, lecture seule).
Objectif : 95/100 pour le kart et pour le pilote, sans défaut critique.
À relire au début de chaque session, puis reprendre à « Prochaine étape ».

## Notes

| Version | Kart | Pilote | Décision |
|---|---|---|---|
| 0.5.38 (audit de départ) | 50 | 56 | refusé |
| 0.5.39, mains, 1re présentation | - | 60 | à corriger : gant ouvert au poignet |
| 0.5.39, mains, 2e présentation | - | 62 | validé |
| 0.5.40, roues et ceinture | 56 | - | validé |
| 0.5.41, volant et colonne | 60 | - | validé |
| 0.5.42, nez et pontons, 1re présentation | 64 | - | à corriger : orange qui rosit et rougit |
| 0.5.42, nez et pontons, 2e présentation | 66 | - | validé |

Détail du pilote en 0.5.39 : proportions 13/20, géométrie 12/20, matériaux 11/20, détails 7/15, posture 11/15, intégration 8/10.
Détail du kart en 0.5.42 : proportions 12/20, géométrie 14/20, matériaux 12/20, détails 10/15, assemblages 9/15, intégration 9/10.

## Décisions

- Le kart actuel est un kart de location et le reste. Le kart de compétition sera un second modèle, noté à part.
- Une seule amélioration par cycle. Physique, commandes, sons et caméra inchangés.
- Les formes du pilote sont modelées hors du jeu : `npm run pilote` (voir `tools/modeler-pilote.mjs`).

## Cycles

### 1. Mains et manchettes (0.5.39) : validé

Prise en biais, pouce qui croche la jante, manchette née du contour réel du poignet et refermée sur la manche.

Restent, non bloquants : démarcation de teinte entre main et manchette (important) ; pli anguleux à fond de braquage ; grain comprimé près de la bande noire ; pouce bosselé et couture en pointillés ; jointure de l'index en boule ; renfort du pouce plaqué.

Temps GPU sur Intel HD 620, version 0.5.38 puis nouvelle version :

| Profil | Avant | Après | Modèle mesuré |
|---|---|---|---|
| Élevé | 7,45 ms | 7,43 ms | final |
| Performance | 6,77 ms | 6,59 ms | 1re présentation |
| Ultra | 9,70 ms | 10,06 ms | 1re présentation |
| Mobile 375 px | 6,29 ms | 6,56 ms | 1re présentation |

Triangles : 75 756 puis 78 320. Maillages : 62, inchangé. Non mesuré sur un vrai téléphone.

Publié : commit `60a95ef`, vérifié sur le site public.

### 2. Roues et ceinture (0.5.40) : validé

Jantes fermées (fût, voile, moyeu, goujons), pneus à 40 secteurs, ceinture à section moulée (`roues.js`, `ceinture.js`).
Écart pneu-ceinture : 18,5 mm à l'arrière, 85 mm à l'avant, 52,3 mm braqué à fond. Largeur hors tout : 1,40 m. Largeur visible des pneus arrière : 165 mm au lieu de 200, choix d'affichage pour tenir dans la ceinture ; voie physique inchangée.

Restent : ceinture trop simple et sans fixations (important) ; ceinture très noire à l'ombre ; plaque blanche des pontons peu ajustée.

Temps GPU sur Intel HD 620, 0.5.39 puis nouvelle version, avant les dernières retouches (704 triangles de plus) :

| Profil | Avant | Après |
|---|---|---|
| Élevé | 7,72 puis 7,80 ms | 7,66 puis 7,82 ms |
| Performance | 6,93 ms | 6,93 ms |
| Ultra | 10,13 ms | 10,58 ms |
| Mobile 375 px | 7,84 ms | 7,95 ms |

Une première série en Élevé donnait 7,58 puis 8,07 ms, non confirmée par les deux suivantes. L'Ultra a pris environ 0,4 ms à chaque cycle : à surveiller. Triangles : 78 320 puis 91 564. Maillages : 62, inchangé.

Publié : commit `3eb42d0`, vérifié sur le site public.

### 3. Volant et colonne (0.5.41) : validé

Platine chanfreinée en aluminium brossé (reflet anisotrope), vis à six pans, moyeu, support d'écran vissé (`volant.js`) ; colonne arrêtée dans le moyeu, palier et jambes de force ; réservoir de 22 × 15,5 cm reculé de 2 cm.

Restent, mineurs : jambes de force sans patte ; réservoir blanc uni ; texte de l'écran et numéro un peu flous.

Temps GPU sur Intel HD 620, 0.5.40 puis 0.5.41, ordre de passage équilibré :

| Profil | Avant | Après |
|---|---|---|
| Élevé | 7,45 puis 7,75 ms | 7,67 puis 7,98 ms |
| Performance | 6,59 ms | 6,63 ms |

L'Ultra n'a pas de mesure fiable (série perturbée ; une autre, à l'ordre déséquilibré, donnait 9,44 puis 9,85 ms). Mobile 375 px : 6,62 puis 6,99 ms, ordre déséquilibré. Triangles : 91 564 puis 98 000 environ. Maillages : 63.

Biais trouvé : la version mesurée en premier dans une paire sort plus haute. Les mesures des cycles 1 et 2 faisaient passer la nouvelle version en premier deux fois sur trois, donc la pénalisaient plutôt. Toujours équilibrer l'ordre et ne rien lancer en même temps.

Publié : commit `ac49f38`, vérifié sur le site public.

### 4. Nez, pontons et orange (0.5.42) : validé

Coques à arêtes vives construites par sections (`carrosserie.js`), vis au-dessus de vrais supports, 14 mm entre nez et ceinture. Orange 0xce5206 et vernis réduit (`partVernis`) : teinte relevée entre 12 et 29° selon l'éclairage, contre 5 à 22° avant.

Reste, mineur : les liserés des gants, de la combinaison et du baquet gardent l'ancien orange, plus rouge.

Temps GPU sur Intel HD 620, 0.5.41 puis 0.5.42, même géométrie que la version publiée : Élevé 7,73 puis 7,54 ms ; Performance 6,71 puis 6,62 ms. Ultra : avant 10.35 après 10.00 ms (une série). Triangles : 98 052 puis 100 596. Maillages : 63.

## Priorités restantes

1. Train arrière : étrier de frein, couronne et longeron, hauban et échappement, ancrages du pot.
2. Carénage de direction encore gonflé et lisse, numéro flou ; accorder les deux oranges.
3. Épaules, torse et bassin d'une seule peau. Essai commencé (`tools/pilote-corps.mjs`, `src/game/karts/bras.js`, non versionnés) ; une coordonnée invalide fait disparaître le torse.
4. Chaussures et chevilles, traverse avant qui entre dans la chaussure.
5. Ceinture : modules et fixations ; pivots de fusée à facettes ; pattes des jambes de force.
6. Matériaux et usure, réservoir translucide.
7. Casque et coutures, puis le kart de compétition.

## Prochaine étape

Cycle 5 : train arrière. Étrier de frein et son support, couronne et chaîne dégagées du longeron, hauban dégagé de l'échappement, silencieux ancré au châssis.

## Références

- [Règlement technique CIK-FIA 2023](https://www.fiakarting.com/sites/default/files/2023-01/6.0_RT2023.pdf) : cotes du futur kart de compétition.
- [Kart de location d'un constructeur](https://www.sodikart.com/en-gb/karts/rental/sport-38.html) : encombrement, frein, protections.
- [Position dans le siège](https://forums.kartpulse.com/t/seat-position-and-cushions/4583) : avis de pilotes, pas une norme.
- [ANSUR II](https://www.openlab.psu.edu/ansur2/) : mensurations du pilote.
