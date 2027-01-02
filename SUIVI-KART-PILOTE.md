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
| 0.5.43, train arrière, 1re présentation | 69 | - | à corriger : vis contre patte, pignon sans arbre, platines décollées |
| 0.5.43, train arrière, 2e présentation | 70 | - | à corriger : haubans détachés des platines |
| 0.5.43, train arrière, confirmation | 71 | - | validé |
| 0.5.44, carénage de direction, 1re présentation | 72 | 62 | à corriger : biellettes à travers les appuis |
| 0.5.44, carénage de direction, 2e présentation | 73 | 62 | validé |
| 0.5.45, pieds et pédales, 1re présentation | 73 | 66 | à corriger : tige à travers le pantalon, commandes à travers deux tubes |
| 0.5.46, pieds et pédales, 2e présentation | 74 | 68 | validé |
| 0.5.47, ceinture de protection, 1re présentation | 75 | 68 | à corriger : flanc gauche de 24 mm au lieu de 44 |
| 0.5.47, ceinture de protection, confirmation | 76 | 68 | validé |
| 0.5.48, usure de la ceinture | 77 | 68 | validé |
| 0.5.49, usure des coques | 78 | 68 | validé |

Détail du pilote en 0.5.46 : proportions 14/20, géométrie 13/20, matériaux 11/20, détails 9/15, posture 12/15, intégration 9/10.
Détail du kart en 0.5.49 : proportions 13/20, géométrie 16/20, matériaux 14/20, détails 13/15, assemblages 13/15, intégration 9/10.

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

Publié : commit `a502c89`, vérifié sur le site public.

### 5. Train arrière (0.5.43) : validé

Étrier en deux moitiés sur disque percé, tirant à chapes, paliers à semelle et bras, silencieux sur berceau, pignon sur bout d'arbre, pattes du réservoir et du protège-chaîne boulonnées. Chaîne ramenée à z = 0,235, entre siège et longeron. Haubans boulonnés à la coque par des platines orientées selon sa surface.

Jours calculés sur les maillages : chaîne et hauban droit 4,0 mm ; chaîne et carter 3,5 mm ; vis de bague et bras de palier 3,4 mm ; disque et pont d'étrier 2,5 mm ; plaquettes 0,8 mm.

Temps GPU sur Intel HD 620, 0.5.42 puis 0.5.43 : Élevé 7,50 puis 7,62 ms ; Performance 6,48 puis 6,49 ms. Ultra non mesuré. Triangles : 100 596 puis 105 276. Maillages : 63.

Publié : commit `03db05d`, vérifié sur le site public.

### 6. Carénage de direction (0.5.44) : validé

Écran à deux plis et langue vissée sur le nez (`carenage.js`), barre arrière sur silentblocs, montants cintrés. Les pieds du carénage et de la colonne sont des colliers sur la traverse avant, devant la course des biellettes. Numéro en 512 × 352. Orange unique.

Jours calculés au pire cas, braquage de -0,44 à 0,44 : biellette et jambe de force 16,4 mm ; biellette et montant 23,0 mm ; collier et chaussure 11,0 mm ; langue et nez 1,6 mm.

Temps GPU sur Intel HD 620, 0.5.43 puis 0.5.44 : Élevé 7,61 puis 7,82 ms ; Performance 6,86 puis 7,04 ms. Coût probable d'environ 0,2 ms, à surveiller car il s'ajoute aux 0,12 ms du cycle 5. Ultra non mesuré. Triangles : 105 276 puis 109 936. Maillages : 63.

Publié : commit `11f5685`, vérifié sur le site public.

### Cycle 7 : pieds, bottines et pédales (0.5.45, puis 0.5.46)

La 0.5.45 (commit `6946498`) a été publiée à la demande de l'utilisateur avant le verdict. Critique : À CORRIGER (pilote 66, kart 73), la tige perçait le pantalon et les commandes traversaient deux tubes. Corrigé en 0.5.46 : VALIDÉ, **pilote 68/100** (14/13/11/9/12/9), **kart 74/100** (13/15/12/12/13/9).

- Bottine modelée (`chaussure.js`), talon sur une barre repose-talon devant la traverse, pédales refaites, câbles passés sous la traverse.
- Jeux calculés, au pire : chaussure/traverse 8,5 mm, jambe/biellette 23,8 mm, semelle/patin à 0,6 mm près.
- GPU : Élevé 7,80 → 7,88 ms, Performance 6,74 → 6,73 ms, Ultra non mesuré. Triangles 109 936 → 116 544, maillages 63.
- 0.5.46 contre 0.5.45 : Élevé 7,82 → 7,93 ms, Performance 6,99 → 6,77 ms, Ultra non mesuré ; 117 360 triangles, 63 maillages.
- Jours les plus serrés : commande/longeron 1,4 mm, patin enfoncé/nez 25 mm, commande/biellette 16,7 mm.
- Reste : câble de gaz aux coudes secs et sans attaches, cuir sans coutures, flamme aux bouts vifs, lacets sans croisement.

La 0.5.46 est le commit `bf499c8`, vérifié sur le site public.

### Cycle 8 : ceinture de protection et pivots de fusée (0.5.47)

- Quatre modules, joints en creux, vis, fentes, bandes en biais, platines aux six pattes, passe-tubes. Référence : photo privée `image.png`. Aucune cote publiée trouvée : dimensions choisies, pas relevées.
- Défaut ancien corrigé : sur le flanc gauche, un zéro légèrement négatif donnait l'épaisseur de l'arrière.
- Jours : platine/nez 33,9 mm, platine/ponton 10,8 mm, platine arrière/silencieux 50,5 mm.
- GPU contre 0.5.46 : Élevé 7,76 → 7,94 ms, Performance 6,95 → 6,98 ms, Ultra 10,12 → 10,13 ms. Triangles 117 360 → 127 880, maillages 63.
- Publié : commit `f8ecf44`, vérifié sur le site public.

### Cycle 9 : usure de la ceinture (0.5.48)

- Texture propre à un demi-tour (2048 x 256) : marques aux angles et sur les bourrelets, traces de peinture, poussière. Bandes orange griffées. Emplacement des marques raisonné, sans photo d'usure pour modèle.
- `tests/modele.mjs` construit et anime le kart complet : une erreur de construction laissait `npm test` au vert au cycle 8. Il ne couvre ni la scène, ni les shaders, ni l'aspect des textures.
- Après validation, poussière des bandes remise en bas (erreur signalée par le critique).
- GPU contre 0.5.47 : Élevé 7,84 → 7,81 ms, Performance 6,71 → 6,77 ms, Ultra 10,08 → 10,30 ms. 127 880 triangles, 64 maillages.
- Reste : rien de visible du cockpit ; griffures des bandes trop parallèles ; usure sans effet sur la rugosité.

- Publié : commit `894498f`, vérifié sur le site public.

### Cycle 10 : usure des coques et du dessus de la ceinture (0.5.49)

- Matériau `coque` : teinte et rugosité peintes à part, projection selon l'orientation de chaque face. Premier essai refusé (texture étirée 6 à 12 fois), corrigé.
- GPU contre 0.5.48 : Élevé 8,00 → 8,00 ms, Performance 6,75 → 6,90 ms, Ultra 10,61 → 10,66 ms en médiane (machine chargée, à remesurer au calme). 127 880 triangles, 65 maillages.
- Reste : plaques blanches et numéro neufs ; usure répartie au hasard ; traits les plus fins crénelés de près.

- Publié : commit `a6c7b34`, vérifié sur le site public.

### Campagne freinage (0.5.50)

- Avant : frein = force proportionnelle à la commande, roues sans vitesse propre, 40 % de la tenue latérale gardée par un pneu saturé.
- Après : vitesse de l'essieu arrière intégrée (pas implicite), glissement combiné, effort opposé au glissement quand la gomme glisse, pression et pédale progressives. Pas de frein avant ni de suspension ajoutés.
- Hypothèses, non mesurées sur un vrai kart : pic d'adhérence à 13 % de glissement, 78 % roues bloquées, inertie d'essieu 0,13 kg.m² (sans le moteur), pédale à fond à 1,3 fois la limite des pneus.
- Distances, appui ferme / meilleur dosage / roues bloquées : 60 km/h 30,1 / 27,5 / 30,9 m ; 50 km/h 21,4 / 19,5 / 21,7 m ; 40 km/h 14,1 / 12,8 / 14,0 m. Limite théorique de l'arrière seul : 4,92 m/s².
- Première présentation refusée : tête-à-queue au clavier sur un bref coup de volant à 61 km/h et plus. Le pied suit maintenant l'appui latéral : 12 degrés au pire sur 1 440 gestes aléatoires.
- Test restreint : « aucun tête-à-queue au freinage en virage » ne vaut plus qu'à mi-frein ; pédale à fond, l'arrière bloqué doit partir.
- Deuxième présentation refusée : deux roues dans l'herbe, frein gardé, demi-tour dès 40 km/h. Le pied simulé (clavier et tactile) lève maintenant quand l'arrière part : aide à la conduite assumée, absente de la physique. Troisième présentation validée, puis aide rendue progressive à la demande du critique, car elle faisait pulser le frein en virage sec. Contrepartie : jusqu'à 2 m de plus sur 32 en chicane à 61 km/h ; départs en bord de piste avec une roue dans l'herbe ramenés de 238 à 84 cas sur 426.
- Connu : mordre l'herbe et garder le frein à 47 km/h et plus peut encore mettre en tête-à-queue, parfois même volant droit à 58 km/h ; volant droit, relâcher le frein le rattrape. En virage sec, la pression ondule encore un peu (0,39 au plus bas en chicane). Le bouton tactile ne permet pas de bloquer les roues.

- Publié : commit `e38f69c`, vérifié sur le site public.

### Campagne kart (0.6.0)

- Nouveaux fichiers : `chassis.js` (cadre), `outils.js` (tubes, vis, projections), `decoupe.js` (rangement pour la carte graphique). Moteur, chaîne, roues, siège, volant, carrosserie et carénage refaits.
- Dimensions choisies d'après les photos privées et le bon sens mécanique, pas relevées. Les graduations du réservoir sont estimées d'après sa forme. Les mots de l'habillage sont un choix de dessin.
- Première présentation refusée, 82/100 : conduit d'air non raccordé, boîte à air enfoncée dans le capot, fil de bougie dans le vide, et 9,5 ms en Élevé. Deuxième présentation validée, 85/100.
- GPU, version publique 0.5.50 → kart : Élevé 7,96 → 7,44 ms, Performance 7,47 → 7,09 ms, Ultra 10,83 → 10,01 ms. 84 maillages, dont 46 dessinés en vue cockpit ; 204 900 triangles, pilote compris.
- Contrôle de `decoupe.js` par le critique : mêmes triangles et mêmes normales avec et sans rangement ; aucune pièce écartée à tort sur 35 vues.
- Reste : flanc du baquet replié sur lui-même au pli assise/dossier (défaut ancien, hors de la vue cockpit), patte de boîte à air trop nue, usures en ruban coupées net, flancs de pneus tachetés, coutures du volant trop grosses. Proportions 14/20 : critère le plus faible.

- Publié : commit `22698f9`, vérifié sur le site public.

### Campagne pilote (0.6.1)

- `corps.js` (peau unique animée par 11 os), `tenue.js` (patron de la combinaison), `bras.js` (pose des membres, partagée avec le modeleur), `casque.js`. Données produites par `npm run pilote`.
- Première présentation refusée, 78/100 : peinture du casque cassée sur les reliefs, raccords de toile en dents de scie. Deuxième présentation validée, 84/100 (68 au départ).
- Bras, avant → après : coude fléchi de 39 → 66° volant droit, 0 → 31° pour la main haute en butée ; longueur constante (le bras s'allongeait de 58 à 62 cm).
- Mensurations, toile comprise : bras 33,0 cm, épaules 51,4, bassin 41,9. Référence ANSUR II, hommes de 1,72 à 1,78 m, peau nue ; le bassin reste 2,4 cm au-dessus du 75e centile.
- GPU, 0.6.0 → 0.6.1 : Élevé 7,37 → 7,79 ms, Performance 6,81 → 7,06 ms, Ultra 10,11 → 10,48 ms. Lancement plus long d'environ 0,6 s en Performance et 1,2 s en Élevé : la planche de la combinaison est calculée au démarrage.
- Reste : pli du coude en facettes, aisselle froissée en butée, avant-bras à 5 à 8 mm de la cuisse en butée, haut du dos trop lisse, poignet encore plié volant droit.

- Publié : commit `ad31a0e`, vérifié sur le site public.

### Posture des bras (0.6.2)

- Demande de l'utilisateur : bras trop tendus en vue cockpit. Jugée par le critique : posture validée, pilote 86/100.
- Coude, 0.5.50 → 0.6.1 → 0.6.2 : 39 → 66 → 67° volant droit ; 0 → 31 → 44° pour la main haute en butée. Longueurs constantes, 33,0 + 27,5 cm.
- Poignet, mesuré entre l'avant-bras et l'axe de la paume : 16° volant droit ; en butée, 34° main haute et 74° main basse. La butée n'est atteinte que sous 20 km/h environ.
- Écart en butée : avant-bras et cuisse 15 mm ; aucun sommet du gant dans la jante. Les doigts effleurent la platine de 0,45 mm au plus, caché depuis l'œil du pilote.
- Longueurs, pivot du buste et glissement des mains sont des choix visuels, pas des cotes officielles. Le seuil de 76° du test est calé sur le résultat, pas sur une norme.
- GPU, 0.6.1 → 0.6.2 : Élevé 8,09 → 8,10 ms, Performance 7,29 → 7,27 ms, Ultra 10,31 → 10,32 ms.
- Reste : volant droit, la flexion se lit peu depuis le cockpit (4° d'angle apparent) ; poignet bas en butée ; haut du dos lisse ; index décollé de la jante.

- Publié : commit `e3bfdf5`, vérifié sur le site public.

### Silhouette et moteur du kart (0.6.3)

- Critique : 85 → 87 (refusé, capot traversé par le lanceur, le fil de bougie et le conduit) → validé 90/100.
- Écart traité en premier : pontons bombés et nez en retrait, séparés de la ceinture par un vide. Formes et proportions estimées sur la photo de référence, pas des cotes officielles.
- Conflit trouvé à la fusion, invisible pour les tests : le nouveau capot entrait de 3 mm dans la manche droite à +0,44 rad. Capot, culasse et conduit abaissés ; marge mesurée 31,8 mm au pire cas. Garder l'avant du capot à cette hauteur.
- Modèle sans pilote : 165 364 triangles pour 170 000 au plus. Jeux mobiles inchangés (roue et chape 9,0 mm, biellette 5,9, chaîne 7,1).
- GPU, 0.6.2 → 0.6.3 : Élevé 7,56 → 7,66 ms, Performance 7,25 → 7,43 ms, Ultra 10,35 → 10,43 ms. En roulant, Élevé : 58,8 → 59,1 i/s, mesurés avant la retouche du capot.
- Reste : moteur encore menu, métaux et noirs trop proches, carénage et plaque étroits, avant de ceinture bas, ponton sans retour de roue, « LOHÉAC » flou de près.

- Publié : commit `e57d877`, vérifié sur le site public.

### Coudes ouverts (0.6.4)

- Critique : validé, pilote 88/100, avec un écart de 1,2 rad jugé à la limite haute de face ; il conseillait 1,1, qui est retenu. Cette valeur précise n'a pas été renotée.
- Angle apparent du coude au cockpit, volant droit, formule du critique : 4° → 20° à 1,2 ; environ 16° calculés à 1,1. Le coude reste hors champ volant droit : le voir demanderait de toucher à la caméra.
- Coude : 67° volant droit, 42° au minimum. Poignet : 15° volant droit, 54° main basse en butée. Largeur aux coudes : 79,8 cm.
- Écarts sur le kart 0.6.3 : manche à 43 mm au moins de toute pièce, gant à plus de 30 mm de la cuisse. En butée, le gant effleure le fil et la bague de la jante ; invisible au cockpit.
- Lancement : gain d'environ 0,1 s, à la limite du bruit de mesure. Le reste vient de la compilation des shaders et de la construction du modèle.
- Reste : couture du dos trop creusée et trop symétrique, combinaison uniforme, doigts figés quand la main glisse, couture du dos hachée en Performance.

- Publié : commit `7c16312`, vérifié sur le site public.

- 0.6.5 (touches) publiée : commit `5142509`, vérifiée sur le site public.

- 0.6.6 (barre tactile) publiée : commit `b38da36`, vérifiée sur le site public.

- 0.7.0 (mini-carte) publiée : commit `aefa1df`, vérifiée sur le site public.

### 0.7.1 : kart, moteur massif et matières

- Critique indépendant : kart 92/100 (90 avant). Un défaut bloquant, l'équerre du capot qui perçait la coque : corrigé, 4,25 mm de jeu mesurés. Volute du lanceur assombrie selon sa première remarque ; ces deux retouches n'ont pas été renotées.
- Manches à plus de 45 mm du kart à tous les braquages. Triangles sans pilote : 166 110 (165 364 avant).
- Reste, selon le critique : usure légère du capot, pointe avant du capot, joue noire du ponton, noirs bouchés, contour du carénage.

### 0.7.2 : lumière du kart et du pilote
- 0.7.1 publiée : commit `1cb909d`, Actions réussies, site vérifié.
- Ombre portée du kart et du pilote, occlusion calculée au chargement, ambiance recalée, filé en Ultra. Première version refusée par le critique (platine 173 → 92, ombre en escalier en Performance), corrigée, puis validée.
- Luminances en Élevé : platine 134 à 145 volant droit (seuil 120), capot 51 à 55 (seuil 40).
- Coût : ombre redessinée en 8 appels au lieu de 59 grâce à un maillage simplifié ; GPU +0,14 ms en Performance, +0,21 ms en Élevé, +1,1 ms en Ultra ; chargement en Élevé environ +0,5 s (mesure bruitée).
- Cadence en roulant, machine chargée, site contre candidate : Élevé 51,9 / 50,3 i/s, Ultra 44,4 / 46,3, Performance 60,0 / 56,2 (un passage à 52,5). Écarts dans la dispersion ; 60 i/s en Élevé toujours pas démontrés sur cette machine, version précédente comprise.
- Reste : ombre tachetée sur le cache orange du lanceur vue de près, ombre un peu bleue sur la platine braquée à droite, noirs bouchés sous le kart, visière très bleue. Un plantage isolé en Ultra, vu une fois pendant un rendu par script, n'a pas été reproduit ni expliqué.

## Priorités restantes

1. Dos et matières de la combinaison ; doigts qui se desserrent quand la main glisse.
2. Temps de lancement : shaders et construction du modèle.
3. Finitions du kart listées ci-dessus, proportions en tête.
4. Rendu : lumière, ombres, reflets ; puis le kart de compétition.

## Prochaine étape

Campagnes regroupées, à la demande de l'utilisateur : pilote et posture, puis finitions du kart, puis rendu.

## Références

- [Règlement technique CIK-FIA 2023](https://www.fiakarting.com/sites/default/files/2023-01/6.0_RT2023.pdf) : cotes du futur kart de compétition.
- [Kart de location d'un constructeur](https://www.sodikart.com/en-gb/karts/rental/sport-38.html) : encombrement, frein, protections.
- [Position dans le siège](https://forums.kartpulse.com/t/seat-position-and-cushions/4583) : avis de pilotes, pas une norme.
- [ANSUR II](https://www.openlab.psu.edu/ansur2/) : mensurations du pilote.
