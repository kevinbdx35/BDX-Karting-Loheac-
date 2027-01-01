// Chronométrage au tour. Indépendant du rendu.
//
// Un tour n'est compté que si le kart a franchi, dans l'ordre et dans le bon
// sens, toutes les portes réparties le long de la piste, sans saut de
// position (coupe par l'herbe vers une autre portion, remise en piste).
// L'instant de passage sur la ligne est interpolé à l'intérieur du pas de
// simulation : le temps ne dépend pas de la cadence d'affichage.

export function creerChrono(piste, { portes = 8 } = {}) {
  return {
    longueur: piste.longueur,
    portes: Array.from({ length: portes }, (_, k) => ((k + 1) * piste.longueur) / (portes + 1)),
    enCours: false, // faux pendant le tour de lancement
    temps: 0, // temps du tour en cours
    tours: 0, // tours valides bouclés
    dernier: null,
    meilleur: null,
    prochainePorte: 0,
    valide: true,
    motif: null, // "coupe" ou "contresens"
    sPrecedent: null,
  };
}

// Signale une rupture de continuité voulue (remise en piste) : le tour en
// cours ne comptera pas.
export function invaliderTour(c, motif = "coupe") {
  if (c.enCours) {
    c.valide = false;
    c.motif = motif;
  }
  c.sPrecedent = null;
}

// À appeler à chaque pas de simulation avec l'abscisse du kart.
// Renvoie null, ou un événement :
//   { type: "depart" }                      premier passage sur la ligne
//   { type: "tour", temps, record }         tour valide
//   { type: "tour-invalide", motif }        passage sur la ligne sans tour valide
export function majChrono(c, s, dt) {
  const L = c.longueur;
  if (c.sPrecedent === null) {
    c.sPrecedent = s;
    if (c.enCours) c.temps += dt;
    return null;
  }
  let ds = (s - c.sPrecedent) % L;
  if (ds > L / 2) ds -= L;
  if (ds <= -L / 2) ds += L;
  const avant = c.sPrecedent;
  c.sPrecedent = s;

  if (Math.abs(ds) > 30) {
    // Aucun kart ne parcourt 30 m en un pas : le kart a changé de portion.
    if (c.enCours) {
      c.valide = false;
      c.motif = "coupe";
      c.temps += dt;
    }
    return null;
  }
  if (c.enCours) c.temps += dt;

  if (ds > 0) {
    const apres = avant + ds;
    while (c.prochainePorte < c.portes.length && avant < c.portes[c.prochainePorte] && apres >= c.portes[c.prochainePorte]) {
      c.prochainePorte++;
    }
    if (apres >= L) {
      // Passage de la ligne dans le bon sens.
      const reste = ((apres - L) / ds) * dt; // temps écoulé depuis la ligne
      let evenement;
      if (!c.enCours) {
        evenement = { type: "depart" };
      } else if (c.valide && c.prochainePorte === c.portes.length) {
        const temps = c.temps - reste;
        const record = c.meilleur === null || temps < c.meilleur;
        c.tours++;
        c.dernier = temps;
        if (record) c.meilleur = temps;
        evenement = { type: "tour", temps, record };
      } else {
        evenement = { type: "tour-invalide", motif: c.motif ?? "coupe" };
      }
      c.enCours = true;
      c.temps = reste;
      c.prochainePorte = 0;
      c.valide = true;
      c.motif = null;
      return evenement;
    }
  } else if (ds < 0 && avant + ds < 0) {
    // Ligne franchie à contresens : le tour en cours ne comptera pas.
    if (c.enCours) {
      c.valide = false;
      c.motif = "contresens";
    }
  }
  return null;
}

// Formate un temps en secondes : 1:02.345
export function formaterTemps(t) {
  if (t === null || t === undefined || !Number.isFinite(t)) return "-:--.---";
  const ms = Math.round(t * 1000);
  const minutes = Math.floor(ms / 60000);
  const secondes = Math.floor((ms % 60000) / 1000);
  const milli = ms % 1000;
  return `${minutes}:${String(secondes).padStart(2, "0")}.${String(milli).padStart(3, "0")}`;
}
