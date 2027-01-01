// Catalogue des karts. Pour ajouter une catégorie (Sport, Compétition) :
// créer son fichier de configuration à côté de decouverte.js, son modèle 3D
// dans src/game/karts/, puis l'ajouter à cette liste.

import { DECOUVERTE } from "./decouverte.js";

export const KARTS = [DECOUVERTE];

export const kartParId = (id) => KARTS.find((k) => k.id === id) ?? KARTS[0];
