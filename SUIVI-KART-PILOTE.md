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

Détail du pilote en 0.5.39 : proportions 13/20, géométrie 12/20, matériaux 11/20, détails 7/15, posture 11/15, intégration 8/10.
Détail du kart en 0.5.40 : proportions 11/20, géométrie 12/20, matériaux 10/20, détails 8/15, assemblages 7/15, intégration 8/10.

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

## Priorités restantes

1. Volant et colonne : platine, visserie, support d'écran, colonne hors du réservoir.
2. Nez (il entre d'environ 4 cm dans la ceinture avant) et carrosserie sculptée, orange délavé.
3. Train arrière : étrier de frein, couronne et longeron, hauban et échappement, ancrages du pot.
4. Épaules, torse et bassin d'une seule peau. Essai commencé (`tools/pilote-corps.mjs`, `src/game/karts/bras.js`, non versionnés) ; une coordonnée invalide fait disparaître le torse.
5. Chaussures et chevilles, traverse avant qui entre dans la chaussure.
6. Modules et fixations de la ceinture, pivots de fusée à facettes.
7. Matériaux et usure.
8. Casque et coutures, puis le kart de compétition.

## Prochaine étape

Cycle 3 : volant et colonne. Platine chanfreinée, vis à empreinte visible, reflet qui varie avec le braquage, support d'écran visible, colonne dégagée du réservoir, trois matières distinctes.

## Références

- [Règlement technique CIK-FIA 2023](https://www.fiakarting.com/sites/default/files/2023-01/6.0_RT2023.pdf) : cotes du futur kart de compétition.
- [Kart de location d'un constructeur](https://www.sodikart.com/en-gb/karts/rental/sport-38.html) : encombrement, frein, protections.
- [Position dans le siège](https://forums.kartpulse.com/t/seat-position-and-cushions/4583) : avis de pilotes, pas une norme.
- [ANSUR II](https://www.openlab.psu.edu/ansur2/) : mensurations du pilote.
