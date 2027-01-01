// Géométrie de la piste, sans aucune dépendance au rendu : ce module sert à
// la fois à l'affichage, à la physique, au chronométrage et aux tests.
//
// Repère : x vers l'est, z vers le sud. La piste est décrite par son axe,
// échantillonné tous les mètres. Pour chaque échantillon :
//   s  abscisse curviligne depuis la ligne de départ (m)
//   t  tangente (sens de circulation), n normale pointant à DROITE du pilote
//   d  écart latéral d'un point par rapport à l'axe, positif à droite.

import { DIMENSIONS as D } from "./dimensions.js";

export const SURFACE = { ASPHALTE: 0, VIBREUR: 1, HERBE: 2, GRAVIER: 3 };

const lissage = (a, b, v) => {
  const k = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return k * k * (3 - 2 * k);
};

// Longueur d'une ligne brisée fermée.
export function longueurFermee(points) {
  let l = 0;
  for (let i = 0; i < points.length; i++) {
    const a = points[i];
    const b = points[(i + 1) % points.length];
    l += Math.hypot(b[0] - a[0], b[1] - a[1]);
  }
  return l;
}

// Rééchantillonne une ligne brisée (fermée ou non) à pas constant.
export function reechantillonner(points, pas, fermee) {
  const segs = fermee ? points.length : points.length - 1;
  const cumul = [0];
  for (let i = 0; i < segs; i++) {
    const a = points[i];
    const b = points[(i + 1) % points.length];
    cumul.push(cumul[i] + Math.hypot(b[0] - a[0], b[1] - a[1]));
  }
  const total = cumul[segs];
  const n = Math.max(2, Math.round(total / pas));
  const reel = total / (fermee ? n : n - 1);
  const sortie = [];
  let k = 0;
  for (let i = 0; i < n; i++) {
    const cible = i * reel;
    while (k < segs - 1 && cumul[k + 1] < cible) k++;
    const a = points[k];
    const b = points[(k + 1) % points.length];
    const f = (cible - cumul[k]) / Math.max(1e-9, cumul[k + 1] - cumul[k]);
    sortie.push([a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]);
  }
  return { points: sortie, pas: reel, longueur: total };
}

function lisserFerme(points, passes) {
  let p = points;
  const n = p.length;
  for (let k = 0; k < passes; k++) {
    const q = new Array(n);
    for (let i = 0; i < n; i++) {
      const a = p[(i - 1 + n) % n];
      const b = p[i];
      const c = p[(i + 1) % n];
      q[i] = [(a[0] + 2 * b[0] + c[0]) / 4, (a[1] + 2 * b[1] + c[1]) / 4];
    }
    p = q;
  }
  return p;
}

// Grille spatiale : retrouve vite les points proches d'une position.
class Grille {
  constructor(cellule) {
    this.cellule = cellule;
    this.cases = new Map();
  }
  cle(cx, cz) {
    return cx * 100003 + cz;
  }
  ajouter(x, z, valeur) {
    const c = this.cle(Math.floor(x / this.cellule), Math.floor(z / this.cellule));
    let liste = this.cases.get(c);
    if (!liste) this.cases.set(c, (liste = []));
    liste.push(valeur);
  }
  // Appelle f(valeur) pour chaque point des cases voisines (rayon en cases).
  voisins(x, z, rayon, f) {
    const cx = Math.floor(x / this.cellule);
    const cz = Math.floor(z / this.cellule);
    for (let i = cx - rayon; i <= cx + rayon; i++) {
      for (let j = cz - rayon; j <= cz + rayon; j++) {
        const liste = this.cases.get(this.cle(i, j));
        if (liste) for (const v of liste) f(v);
      }
    }
  }
}

export function dansPolygone(x, z, poly) {
  let dedans = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i];
    const b = poly[j];
    if (a[1] > z !== b[1] > z && x < ((b[0] - a[0]) * (z - a[1])) / (b[1] - a[1]) + a[0]) dedans = !dedans;
  }
  return dedans;
}

// Étend (ou rogne) des plages de « vrai » dans un tableau circulaire.
function dilater(drapeaux, avant, apres) {
  const n = drapeaux.length;
  const sortie = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    if (!drapeaux[i]) continue;
    for (let k = -avant; k <= apres; k++) sortie[(i + k + n) % n] = 1;
  }
  return sortie;
}

// Supprime les plages trop courtes et bouche les trous trop courts.
function nettoyerPlages(drapeaux, trouMax, plageMin) {
  const n = drapeaux.length;
  const boucher = (valeur, max) => {
    let i = 0;
    while (i < n && drapeaux[i] === valeur) i++;
    if (i === n) return;
    // On part d'une frontière pour traiter proprement le tableau circulaire.
    const depart = i;
    let k = 0;
    while (k < n) {
      const debut = (depart + k) % n;
      if (drapeaux[debut] !== valeur) {
        k++;
        continue;
      }
      let longueur = 0;
      while (longueur < n && drapeaux[(debut + longueur) % n] === valeur) longueur++;
      if (longueur < max) for (let j = 0; j < longueur; j++) drapeaux[(debut + j) % n] = valeur ? 0 : 1;
      k += longueur;
    }
  };
  boucher(0, trouMax);
  boucher(1, plageMin);
  return drapeaux;
}

export function construirePiste(donnees) {
  // 1. Axe : densification, lissage, puis échantillonnage à pas constant.
  const dense = reechantillonner(donnees.axe, 1, true).points;
  const lisse = lisserFerme(dense, D.passesLissage);
  const ech = reechantillonner(lisse, D.pas, true);
  let pts = ech.points;
  const n = pts.length;
  const pas = ech.pas;
  const longueur = n * pas;

  // 2. L'échantillon 0 est placé sur la ligne de départ.
  let depart = 0;
  let meilleur = Infinity;
  for (let i = 0; i < n; i++) {
    const e = Math.hypot(pts[i][0] - donnees.ligneDepart[0], pts[i][1] - donnees.ligneDepart[1]);
    if (e < meilleur) {
      meilleur = e;
      depart = i;
    }
  }
  pts = pts.slice(depart).concat(pts.slice(0, depart));

  const x = new Float64Array(n);
  const z = new Float64Array(n);
  const tx = new Float64Array(n);
  const tz = new Float64Array(n);
  const courbure = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    x[i] = pts[i][0];
    z[i] = pts[i][1];
  }
  for (let i = 0; i < n; i++) {
    const a = (i - 1 + n) % n;
    const b = (i + 1) % n;
    const dx = x[b] - x[a];
    const dz = z[b] - z[a];
    const l = Math.hypot(dx, dz);
    tx[i] = dx / l;
    tz[i] = dz / l;
  }
  // Courbure signée : positive dans un virage à droite.
  for (let i = 0; i < n; i++) {
    const a = (i - 1 + n) % n;
    const b = (i + 1) % n;
    const croix = tx[a] * tz[b] - tz[a] * tx[b];
    const scal = tx[a] * tx[b] + tz[a] * tz[b];
    courbure[i] = Math.atan2(croix, scal) / (2 * pas);
  }

  // 3. Demi-largeur de l'asphalte.
  const demiLargeur = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const s = i * pas;
    const rel = s > longueur / 2 ? s - longueur : s;
    const large =
      lissage(D.departDe - D.transitionLargeur, D.departDe, rel) * (1 - lissage(D.departA, D.departA + D.transitionLargeur, rel));
    demiLargeur[i] = (D.largeur + (D.largeurDepart - D.largeur) * large) / 2;
  }

  // 4. Vibreurs : à la corde pendant le virage, à l'extérieur en sortie.
  const seuil = 1 / D.vibreurRayon;
  const virageD = new Uint8Array(n);
  const virageG = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    if (courbure[i] > seuil) virageD[i] = 1;
    if (courbure[i] < -seuil) virageG[i] = 1;
  }
  const av = Math.round(D.vibreurAvant / pas);
  const so = Math.round(D.vibreurSortie / pas);
  const cordeD = dilater(virageD, av, av);
  const cordeG = dilater(virageG, av, av);
  const sortieD = new Uint8Array(n); // vibreur à droite en sortie d'un virage à gauche
  const sortieG = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    const suivant = (i + 1) % n;
    if (virageG[i] && !virageG[suivant]) for (let k = 1; k <= so; k++) sortieD[(i + k) % n] = 1;
    if (virageD[i] && !virageD[suivant]) for (let k = 1; k <= so; k++) sortieG[(i + k) % n] = 1;
  }
  const vibreurD = new Uint8Array(n);
  const vibreurG = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    vibreurD[i] = cordeD[i] || (sortieD[i] && !cordeG[i]) ? 1 : 0;
    vibreurG[i] = cordeG[i] || (sortieG[i] && !cordeD[i]) ? 1 : 0;
  }
  nettoyerPlages(vibreurD, 3, 5);
  nettoyerPlages(vibreurG, 3, 5);

  // 5. Grilles de recherche.
  const grille = new Grille(8);
  for (let i = 0; i < n; i++) grille.ajouter(x[i], z[i], i);

  const grilleAutres = new Grille(6);
  for (const piste of donnees.autresPistes) {
    for (const p of reechantillonner(piste.points, 1.5, false).points) grilleAutres.ajouter(p[0], p[1], p);
  }
  const RAYON_AUTRE = 3.2;
  const presAutrePiste = (px, pz) => {
    let trouve = false;
    grilleAutres.voisins(px, pz, 1, (p) => {
      if (!trouve && (p[0] - px) ** 2 + (p[1] - pz) ** 2 < RAYON_AUTRE * RAYON_AUTRE) trouve = true;
    });
    return trouve;
  };

  const sable = donnees.site.sable.map((poly) => {
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (const p of poly) {
      x0 = Math.min(x0, p[0]);
      x1 = Math.max(x1, p[0]);
      z0 = Math.min(z0, p[1]);
      z1 = Math.max(z1, p[1]);
    }
    return { poly, x0, x1, z0, z1 };
  });
  const dansSable = (px, pz) => {
    for (const s of sable) if (px >= s.x0 && px <= s.x1 && pz >= s.z0 && pz <= s.z1 && dansPolygone(px, pz, s.poly)) return true;
    return false;
  };

  // Échantillon de l'axe le plus proche, recherche globale.
  function plusProche(px, pz) {
    let meilleurI = -1;
    let meilleurD = Infinity;
    const visite = (i) => {
      const e = (x[i] - px) ** 2 + (z[i] - pz) ** 2;
      if (e < meilleurD) {
        meilleurD = e;
        meilleurI = i;
      }
    };
    for (let rayon = 1; rayon <= 6 && meilleurI < 0; rayon++) grille.voisins(px, pz, rayon, visite);
    if (meilleurI < 0) for (let i = 0; i < n; i++) visite(i);
    else grille.voisins(px, pz, 2, visite);
    return { i: meilleurI, d2: meilleurD };
  }

  // 6. Barrières : uniquement sur le pourtour (aucune autre portion de piste
  // en vue sur ce côté), à distance fixe du bord de l'asphalte.
  const barriere = [new Float64Array(n).fill(Infinity), new Float64Array(n).fill(Infinity)]; // [droite, gauche]
  for (let cote = 0; cote < 2; cote++) {
    const signe = cote === 0 ? 1 : -1;
    const drapeaux = new Uint8Array(n);
    for (let i = 0; i < n; i++) {
      const nx = -tz[i] * signe;
      const nz = tx[i] * signe;
      let libre = true;
      for (let t = demiLargeur[i] + 1; t <= D.barrierePortee; t += 1) {
        const px = x[i] + nx * t;
        const pz = z[i] + nz * t;
        if (Math.sqrt(plusProche(px, pz).d2) < t - 0.6) {
          libre = false;
          break;
        }
      }
      const ecart = demiLargeur[i] + D.degagement;
      if (libre && !presAutrePiste(x[i] + nx * ecart, z[i] + nz * ecart)) drapeaux[i] = 1;
    }
    nettoyerPlages(drapeaux, 8, 12);
    for (let i = 0; i < n; i++) if (drapeaux[i]) barriere[cote][i] = demiLargeur[i] + D.degagement;
  }

  const piste = {
    nom: donnees.nom,
    n,
    pas,
    longueur,
    x,
    z,
    tx,
    tz,
    courbure,
    demiLargeur,
    vibreurD,
    vibreurG,
    barriere,
    donnees,

    // Ramène une abscisse dans [0, longueur[.
    boucler(s) {
      return ((s % longueur) + longueur) % longueur;
    },

    // Différence d'abscisse la plus courte de a vers b, dans ]-L/2, L/2].
    ecart(a, b) {
      let e = (b - a) % longueur;
      if (e > longueur / 2) e -= longueur;
      if (e <= -longueur / 2) e += longueur;
      return e;
    },

    // Position et cap d'un point donné par (s, d). Le cap suit la convention
    // de la physique : avant = (cos cap, sin cap) dans le plan (x, z).
    point(s, d = 0) {
      const f = this.boucler(s) / pas;
      const i = Math.floor(f) % n;
      const j = (i + 1) % n;
      const k = f - Math.floor(f);
      const ax = tx[i] + (tx[j] - tx[i]) * k;
      const az = tz[i] + (tz[j] - tz[i]) * k;
      const l = Math.hypot(ax, az);
      const px = x[i] + (x[j] - x[i]) * k;
      const pz = z[i] + (z[j] - z[i]) * k;
      return { x: px - (az / l) * d, z: pz + (ax / l) * d, cap: Math.atan2(az, ax), tx: ax / l, tz: az / l };
    },

    // Situe un point par rapport à l'axe. `indice` : dernier échantillon connu
    // (-1 si inconnu) ; il évite de « sauter » sur une portion voisine.
    localiser(px, pz, indice = -1, sortie = {}) {
      let i = -1;
      let d2 = Infinity;
      if (indice >= 0) {
        for (let k = -25; k <= 25; k++) {
          const j = (indice + k + n) % n;
          const e = (x[j] - px) ** 2 + (z[j] - pz) ** 2;
          if (e < d2) {
            d2 = e;
            i = j;
          }
        }
      }
      // Recherche globale si l'on ne sait rien, ou si l'on s'est écarté :
      // on ne change de portion que si l'autre est nettement plus proche.
      if (i < 0 || d2 > 6.25) {
        const g = plusProche(px, pz);
        if (i < 0 || Math.sqrt(g.d2) < Math.sqrt(d2) - 1.5) {
          i = g.i;
          d2 = g.d2;
        }
      }
      const dx = px - x[i];
      const dz = pz - z[i];
      const le = dx * tx[i] + dz * tz[i];
      sortie.i = i;
      sortie.s = this.boucler(i * pas + le);
      sortie.d = -dx * tz[i] + dz * tx[i];
      return sortie;
    },

    // Nature du sol en un point déjà situé (échantillon i, écart d).
    surface(i, d, px, pz) {
      const a = Math.abs(d);
      const bord = demiLargeur[i];
      if (a <= bord) return SURFACE.ASPHALTE;
      if (a <= bord + D.vibreurLargeur && (d > 0 ? vibreurD[i] : vibreurG[i])) return SURFACE.VIBREUR;
      if (presAutrePiste(px, pz)) return SURFACE.ASPHALTE;
      if (dansSable(px, pz)) return SURFACE.GRAVIER;
      return SURFACE.HERBE;
    },

    // Distance de l'axe à la barrière de ce côté (Infinity s'il n'y en a pas).
    limite(i, d) {
      return barriere[d > 0 ? 0 : 1][i];
    },

    plusProche,
    presAutrePiste,
    dansSable,
  };
  return piste;
}
