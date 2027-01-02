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

Détail du pilote en 0.5.39 : proportions 13/20, géométrie 12/20, matériaux 11/20, détails 7/15, posture 11/15, intégration 8/10.
Détail du kart en 0.5.38 : proportions 11/20, géométrie 9/20, matériaux 10/20, détails 7/15, assemblages 6/15, intégration 7/10.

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

## Priorités restantes

1. Roues complètes et pneus dégagés de la ceinture (deux défauts critiques : sol visible à travers les jantes, pneus arrière environ 4 cm dans la ceinture).
2. Volant et colonne : platine, visserie, support d'écran, colonne hors du réservoir.
3. Pièces qui se traversent : couronne et longeron, hauban et échappement, traverse et chaussure.
4. Matériaux et usure : orange délavé, aciers uniformes.
5. Ceinture et carrosserie sculptées.
6. Épaules, torse et bassin d'une seule peau. Essai commencé (`tools/pilote-corps.mjs`, `src/game/karts/bras.js`, non versionnés) ; une coordonnée invalide fait disparaître le torse.
7. Chaussures et chevilles.
8. Étrier de frein, supports du pot et du siège.
9. Casque et coutures, puis le kart de compétition.

## Prochaine étape

Cycle 2 : roues et ceinture. Critères du critique : voile, fût et moyeu visibles de l'intérieur ; au moins 15 mm entre pneus et ceinture, roues braquées comprises ; voie physique et largeur hors tout inchangées ; pneu sans facettes visibles ; contact au sol conservé.

## Références

- [Règlement technique CIK-FIA 2023](https://www.fiakarting.com/sites/default/files/2023-01/6.0_RT2023.pdf) : cotes du futur kart de compétition.
- [Kart de location d'un constructeur](https://www.sodikart.com/en-gb/karts/rental/sport-38.html) : encombrement, frein, protections.
- [Position dans le siège](https://forums.kartpulse.com/t/seat-position-and-cushions/4583) : avis de pilotes, pas une norme.
- [ANSUR II](https://www.openlab.psu.edu/ansur2/) : mensurations du pilote.
