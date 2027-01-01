// Transforme l'extrait OpenStreetMap (data/osm/loheac-osm.json) en données de
// jeu (src/game/track/data/loheac.js). À relancer avec `npm run piste` après
// toute mise à jour de l'extrait. Aucune dépendance.
//
// Repère du jeu : mètres, x vers l'est, z vers le sud (y est la verticale).
// Projection équirectangulaire locale, suffisante sur un site de 500 m.

import { readFileSync, writeFileSync } from "node:fs";

const ORIGINE = { lat: 47.8677, lon: -1.8994 };
const rad = (d) => (d * Math.PI) / 180;
const M_LAT = 111132.92 - 559.82 * Math.cos(2 * rad(ORIGINE.lat)) + 1.175 * Math.cos(4 * rad(ORIGINE.lat));
const M_LON = 111412.84 * Math.cos(rad(ORIGINE.lat)) - 93.5 * Math.cos(3 * rad(ORIGINE.lat));

const arrondi = (v) => Math.round(v * 100) / 100;
const versLocal = (p) => [arrondi((p.lon - ORIGINE.lon) * M_LON), arrondi(-(p.lat - ORIGINE.lat) * M_LAT)];
const ligne = (way) => way.geometry.map(versLocal);

// Identifiant OSM de la boucle de compétition (way fermé, sens unique).
const ID_BOUCLE = 205739330;
const ID_EMPRISE = 808193847;

// Ligne de départ : relevée sur l'orthophoto IGN (avant de la grille peinte
// sur la ligne droite ouest). Précision estimée : 1 m.
const LIGNE_DEPART = { lat: 47.867537, lon: -1.900227 };

// Orthophoto IGN utilisée par la vue de contrôle (public/controle/ortho-ign.jpg).
const ORTHO = { minLat: 47.8658, maxLat: 47.8696, minLon: -1.9012, maxLon: -1.8952 };

const osm = JSON.parse(readFileSync(new URL("../data/osm/loheac-osm.json", import.meta.url), "utf8"));

const boucle = osm.pistes.find((w) => w.id === ID_BOUCLE);
if (!boucle) throw new Error("Boucle de compétition introuvable dans l'extrait OSM");
const axe = ligne(boucle);
// Le way est fermé : le dernier point répète le premier.
if (axe[0][0] === axe.at(-1)[0] && axe[0][1] === axe.at(-1)[1]) axe.pop();

const autresPistes = osm.pistes
  .filter((w) => w.id !== ID_BOUCLE && w.id !== ID_EMPRISE && w.tags?.sport === "karting")
  .map((w) => ({ id: w.id, points: ligne(w) }));

const site = { batiments: [], sable: [], bois: [], rangeesArbres: [], haies: [], routes: [], champs: [], clotures: [] };
for (const e of osm.site) {
  if (!e.geometry) continue;
  const t = e.tags ?? {};
  const pts = ligne(e);
  if (t.building) site.batiments.push({ id: e.id, points: pts });
  else if (t.natural === "sand") site.sable.push(pts);
  else if (t.natural === "tree_row") site.rangeesArbres.push(pts);
  else if (t.landuse === "forest" || t.natural === "scrub" || t.natural === "wood") site.bois.push(pts);
  else if (t.barrier === "hedge") site.haies.push(pts);
  else if (t.barrier) site.clotures.push(pts);
  else if (t.highway && t.highway !== "footway") site.routes.push({ type: t.highway, points: pts });
  else if (t.landuse === "farmland") site.champs.push(pts);
}

const emprise = ligne(osm.pistes.find((w) => w.id === ID_EMPRISE));

const donnees = {
  nom: "Circuit de karting de Lohéac, boucle de compétition",
  source: `${osm._source}. Way ${ID_BOUCLE}.`,
  licence: osm._licence,
  origine: ORIGINE,
  axe,
  ligneDepart: versLocal(LIGNE_DEPART),
  autresPistes,
  emprise,
  site,
  ortho: {
    fichier: "controle/ortho-ign.jpg",
    source: "IGN, BD ORTHO, Licence Ouverte Etalab 2.0",
    // Coins de l'image dans le repère du jeu : [xOuest, zNord, xEst, zSud].
    cadre: [...versLocal({ lat: ORTHO.maxLat, lon: ORTHO.minLon }), ...versLocal({ lat: ORTHO.minLat, lon: ORTHO.maxLon })],
  },
};

const entete = `// FICHIER GÉNÉRÉ par tools/generer-piste.mjs : ne pas modifier à la main.
// Données géographiques : ${osm._licence}.
`;
writeFileSync(
  new URL("../src/game/track/data/loheac.js", import.meta.url),
  `${entete}export const LOHEAC = ${JSON.stringify(donnees)};\n`,
);
console.log(
  `Piste générée : ${axe.length} points d'axe, ${autresPistes.length} autres pistes, ` +
    `${site.batiments.length} bâtiments, ${site.rangeesArbres.length} rangées d'arbres.`,
);
