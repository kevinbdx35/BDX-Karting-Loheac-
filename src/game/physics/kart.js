// Moteur physique d'un kart. Indépendant du rendu et de la catégorie : tout
// ce qui distingue un kart d'un autre vient de sa configuration.
//
// Modèle : « bicyclette » dynamique à deux essieux, avec
//   - pneus à courbe de dérive (adhérence qui plafonne puis retombe),
//   - cercle de friction (freiner ou accélérer consomme l'adhérence latérale),
//   - charge calculée sous chaque roue : transferts longitudinal et latéral,
//     roue arrière intérieure soulevée par le braquage, dents des vibreurs,
//   - adhérence de chaque roue selon sa charge et son sol,
//   - réponse progressive des pneus (longueur de relaxation),
//   - essieu arrière rigide : les deux roues frottent en virage tant que
//     l'intérieure porte, et la poussée passe par la plus chargée,
//   - résistance de chaque roue selon son sol (l'herbe tire le kart de son côté),
//   - rebond sur les barrières.
//
// Conventions : cap en radians, avant = (cos cap, sin cap) dans le plan
// (x, z) ; vy, vitesse de lacet et braquage sont positifs vers la DROITE.

import { SOLS, VIBREUR } from "./surfaces.js";

const G = 9.81;
const RHO = 1.2;
const borner = (v, a, b) => Math.min(b, Math.max(a, v));
const lissage = (a, b, v) => {
  const k = borner((v - a) / (b - a), 0, 1);
  return k * k * (3 - 2 * k);
};

export function creerEtat() {
  return {
    x: 0, z: 0, cap: 0,
    vx: 0, vy: 0, lacet: 0, // vitesses dans le repère du kart
    braquage: 0,
    ax: 0, ay: 0, // accélérations filtrées (m/s²), pour le transfert de charge et la caméra
    regime: 0,
    // Situation sur la piste.
    indice: -1, s: 0, d: 0,
    solRoues: [0, 0, 0, 0], // avant gauche, avant droite, arrière gauche, arrière droite
    rouesSurVibreur: 0,
    horsPiste: false,
    glisse: 0, // 0 à 1 : le plus glissant des deux trains
    glisseAv: 0, glisseAr: 0, // glisse du train avant (sous-virage) et arrière
    blocage: 0, // 0 à 1 : roues arrière bloquées au freinage
    latAv: 0, latAr: 0, // efforts latéraux en cours (réponse progressive des pneus)
    chargeRoues: [0, 0, 0, 0], // N sous chaque roue
    distance: 0, // m parcourus, pour le pas des vibreurs
    choc: 0, // vitesse du dernier contact avec une barrière ; remis à zéro par qui le lit
    tempsArret: 0,
  };
}

// Pose le kart à l'arrêt sur la piste, dans le sens de circulation.
export function placer(etat, piste, s, d = 0) {
  const p = piste.point(s, d);
  Object.assign(etat, creerEtat(), { x: p.x, z: p.z, cap: p.cap });
  const loc = piste.localiser(p.x, p.z, -1);
  etat.indice = loc.i;
  etat.s = loc.s;
  etat.d = loc.d;
  return etat;
}

// Braquage maximal utile à une vitesse donnée (sert aussi aux pilotes automatiques).
export function braquageMaxA(cfg, vitesse) {
  const { direction, chassis, pneus } = cfg;
  const limite = Math.atan((chassis.empattement * direction.margeAdherence * pneus.adherence * G) / Math.max(vitesse * vitesse, 1)) + 0.03;
  return Math.min(direction.braquageMax, limite);
}

const loc = {};
const CAPACITE = [0, 0, 0, 0]; // adhérence disponible sous chaque roue (N), recalculée à chaque pas

// Avance la simulation de dt secondes.
// commandes : { direction: -1 à 1 (droite positive), gaz: 0 à 1, frein: 0 à 1 }.
// piste : facultative ; sans piste, le sol est un asphalte infini (tests).
export function avancer(e, commandes, cfg, piste, dt) {
  const { chassis, moteur, freins, pneus, essieu, direction } = cfg;
  const m = chassis.masse;
  const L = chassis.empattement;
  const a = chassis.avantCG;
  const b = L - a;
  const gaz = borner(commandes.gaz, 0, 1);
  const frein = borner(commandes.frein, 0, 1);

  // 1. Direction : le volant ne tourne pas instantanément.
  let cible = borner(commandes.direction, -1, 1) * braquageMaxA(cfg, Math.abs(e.vx));
  // Rappel de direction : quand l'arrière décroche, les roues avant tendent à
  // s'aligner sur la glissade (effet de chasse), ce qui aide à la rattraper.
  if (direction.stabilite > 0 && e.vx > 3) {
    const glissade = Math.abs(Math.atan2(e.vy - b * e.lacet, e.vx));
    const neutre = borner(Math.atan2(e.vy + a * e.lacet, e.vx), -direction.braquageMax, direction.braquageMax);
    cible += (neutre - cible) * direction.stabilite * lissage(direction.stabiliteDebut, direction.stabiliteFin, glissade);
  }
  const revient = Math.abs(cible) < Math.abs(e.braquage) || cible * e.braquage < 0;
  const pasBraquage = (revient ? direction.retour : direction.vitesse) * dt;
  e.braquage += borner(cible - e.braquage, -pasBraquage, pasBraquage);
  const delta = e.braquage;
  const cosD = Math.cos(delta);
  const sinD = Math.sin(delta);

  // 2. Sol et charge sous chaque roue.
  // La charge d'une roue dépend du poids, de l'accélération (transfert vers
  // l'arrière), du virage (transfert vers l'extérieur), du braquage (la
  // chasse soulève la roue arrière intérieure) et, sur un vibreur, des dents.
  const cosC = Math.cos(e.cap);
  const sinC = Math.sin(e.cap);
  e.distance += e.vx * dt;
  const voie = chassis.voie;
  const versArriere = (m * e.ax * chassis.hauteurCG) / L;
  const versGauche = (m * e.ay * chassis.hauteurCG) / voie;
  const essieuAv = Math.max(0, (m * G * b) / L - versArriere);
  const essieuAr = Math.max(0, (m * G * a) / L + versArriere);
  const levee = essieu.levee * (Math.sin(delta) / Math.sin(direction.braquageMax)) * essieuAr * 0.5;
  const charge = e.chargeRoues;
  charge[0] = essieuAv / 2 + versGauche * chassis.roulisAvant;
  charge[1] = essieuAv / 2 - versGauche * chassis.roulisAvant;
  charge[2] = essieuAr / 2 + versGauche * (1 - chassis.roulisAvant) + levee;
  charge[3] = essieuAr / 2 - versGauche * (1 - chassis.roulisAvant) - levee;
  // Une roue ne peut pas tirer le sol : ce qu'elle ne porte plus passe sur
  // l'autre roue du même essieu.
  for (let k = 0; k < 4; k += 2) {
    if (charge[k] < 0) {
      charge[k + 1] += charge[k];
      charge[k] = 0;
    } else if (charge[k + 1] < 0) {
      charge[k] += charge[k + 1];
      charge[k + 1] = 0;
    }
  }
  e.rouesSurVibreur = 0;
  const secousse = Math.min(VIBREUR.delestageMax, VIBREUR.delestage * Math.abs(e.vx));
  const chargeRepos = (m * G) / 4;
  const capacite = CAPACITE;
  let trainee = 0;
  let momentTrainee = 0;
  const surPiste = piste && e.indice >= 0;
  for (let k = 0; k < 4; k++) {
    let sol = 0;
    if (surPiste) {
      const i = e.indice;
      const lx = k < 2 ? a : -b;
      const ly = (k % 2 === 0 ? -1 : 1) * voie * 0.5;
      const ox = lx * cosC - ly * sinC;
      const oz = lx * sinC + ly * cosC;
      sol = piste.surface(i, e.d + ox * -piste.tz[i] + oz * piste.tx[i], e.x + ox, e.z + oz);
    }
    e.solRoues[k] = sol;
    if (sol === 1) {
      e.rouesSurVibreur++;
      // Les dents font rebondir la roue : sa charge oscille, d'autant plus
      // que l'on va vite. Les roues avant y passent avant les roues arrière.
      charge[k] *= 1 + secousse * Math.sin(((e.distance + (k < 2 ? L : 0)) / VIBREUR.pas) * 2 * Math.PI);
    }
    // Un pneu très chargé adhère un peu moins bien, un pneu délesté un peu mieux.
    const mu = pneus.adherence * SOLS[sol].adherence * borner(1 - pneus.sensibiliteCharge * (charge[k] / chargeRepos - 1), 0.75, 1.1);
    capacite[k] = mu * charge[k];
    // Chaque roue freine le kart de son côté : deux roues dans l'herbe tirent
    // le kart vers l'herbe.
    const frottement = (cfg.roulement + SOLS[sol].roulement) * charge[k];
    trainee += frottement;
    momentTrainee += (k % 2 === 0 ? -1 : 1) * frottement * voie * 0.5;
  }
  const maxAv = Math.max(30, (capacite[0] + capacite[1]) * pneus.equilibreAvant);
  const maxAr = Math.max(30, capacite[2] + capacite[3]);

  // 3. Dérive de chaque essieu.
  // En glissade, le kart peut aller de travers ou à reculons : `vitesse` est
  // celle du centre de gravité, quelle que soit sa direction, et `marche` vaut
  // 1 en marche avant, -1 à reculons.
  const vitesse = Math.hypot(e.vx, e.vy);
  const marche = borner(e.vx / 1.5, -1, 1);
  const vRef = Math.max(Math.abs(e.vx), 1.5);
  const deriveAv = Math.atan2(e.vy + a * e.lacet, vRef) - delta * marche;
  const deriveAr = Math.atan2(e.vy - b * e.lacet, vRef);
  const courbe = (derive) => Math.sin(pneus.forme * Math.atan(pneus.raideur * derive));

  // 4. Efforts longitudinaux.
  let forceAr = 0;
  let forceAv = 0;
  const vMax = moteur.vitesseRegimeMax;
  if (gaz > 0.02) {
    const limiteur = borner((vMax - e.vx) / (0.08 * vMax), 0, 1);
    const embrayage = 0.55 + 0.45 * borner(e.vx / 3, 0, 1);
    forceAr += gaz * Math.min(moteur.forceMax, moteur.puissance / Math.max(e.vx, 1.5)) * limiteur * embrayage;
  } else if (e.vx > 0) {
    forceAr -= moteur.freinMoteur * borner(e.vx / 5, 0, 1);
  }
  let freine = false;
  if (frein > 0.02) {
    // À reculons après un tête-à-queue, le frein ralentit aussi le kart ; en
    // marche arrière voulue (frein maintenu depuis l'arrêt), il l'entretient.
    const recule = e.vx < -0.4 && e.tempsArret === 0;
    if (e.vx > 0.4 || recule) {
      freine = true;
      const sensFrein = recule ? -1 : 1;
      forceAv -= sensFrein * frein * freins.forceMax * freins.repartitionAvant;
      // Aide au freinage en appui (réglable, 0 = aucune) : une part de
      // l'adhérence arrière reste réservée au virage.
      const lateral = freins.prioriteLaterale * maxAr * Math.abs(courbe(deriveAr));
      const disponible = Math.sqrt(Math.max(0, maxAr * maxAr - lateral * lateral));
      forceAr -= sensFrein * Math.min(frein * freins.forceMax * (1 - freins.repartitionAvant), freins.prioriteLaterale > 0 ? disponible : Infinity);
    } else if (gaz < 0.05 && e.tempsArret > 0.35) {
      // Marche arrière : frein maintenu à l'arrêt.
      forceAr -= frein * moteur.forceMax * 0.5 * borner(3.5 + e.vx, 0, 1);
    }
  }
  if (vitesse < 0.4 && frein > 0.02 && gaz < 0.05) e.tempsArret += dt;
  else if (e.vx > 0.4 || gaz > 0.05 || frein < 0.02) e.tempsArret = 0;

  const demandeAr = Math.abs(forceAr) / maxAr;
  // Roues bloquées ou qui patinent : un pneu qui glisse tient un peu moins
  // qu'un pneu à la limite. Doser paie.
  const depassement = lissage(1, 1.3, demandeAr);
  const plafondAr = maxAr * (1 - pneus.perteEnGlisse * depassement);
  forceAr = borner(forceAr, -plafondAr, plafondAr);
  forceAv = borner(forceAv, -maxAv, maxAv);
  e.blocage = freine ? depassement : 0;

  // 5. Efforts latéraux, réduits par le cercle de friction : ce qu'un pneu
  // donne pour freiner ou accélérer, il ne l'a plus pour tenir le virage.
  // Ils s'effacent près de l'arrêt, où le kart suit la géométrie de sa
  // direction (étape 9).
  // La vitesse compte dans toutes les directions : un kart en travers va vite
  // même si sa vitesse vers l'avant est nulle. À reculons, la géométrie
  // commande jusqu'à une vitesse plus haute (marche arrière).
  const arriere = lissage(0, 2, -e.vx);
  const dyn = lissage(1.5 + 2.5 * arriere, 4 + 2 * arriere, vitesse);
  const reste = (force, max) => {
    const r = Math.sqrt(Math.max(0, 1 - Math.min(1, (force / max) ** 2)));
    return pneus.conservationLaterale + (1 - pneus.conservationLaterale) * r;
  };
  const cibleAv = -maxAv * courbe(deriveAv) * reste(forceAv, maxAv) * dyn;
  const cibleAr = -maxAr * courbe(deriveAr) * reste(forceAr, maxAr) * dyn;
  // Un pneu ne répond pas instantanément : il lui faut rouler une certaine
  // distance pour se déformer. La réponse est donc plus vive à haute vitesse.
  const reponse = Math.min(1, (dt * Math.max(vitesse, 2)) / pneus.relaxation);
  e.latAv += (cibleAv - e.latAv) * reponse;
  e.latAr += (cibleAr - e.latAr) * reponse;
  const latAv = e.latAv;
  const latAr = e.latAr;

  // 6. Essieu arrière rigide. Les deux roues tournent à la même vitesse
  // alors qu'en virage elles parcourent des distances différentes : elles
  // frottent et s'opposent à la rotation, dans la limite de ce que tient la
  // moins chargée. Quand la roue intérieure se soulève, le kart pivote.
  const frottementEssieu = Math.tanh((e.lacet * voie * 0.5) / Math.max(Math.abs(e.vx), 2) / essieu.glissement);
  const coupleEssieu = -essieu.couple * Math.min(capacite[2], capacite[3]) * voie * frottementEssieu;
  // La poussée et le freinage passent surtout par la roue arrière la plus
  // chargée : accélérer en appui aide le kart à tourner, freiner le redresse.
  const desequilibre = (capacite[2] - capacite[3]) / Math.max(1, capacite[2] + capacite[3]);
  const coupleMoteur = essieu.pousseeExterieure * forceAr * desequilibre * voie * 0.5 * dyn;

  // 7. Résistances.
  const sens = Math.tanh(e.vx / 0.3);
  const resistance = trainee * sens + 0.5 * RHO * cfg.aero.scx * e.vx * Math.abs(e.vx);

  // 8. Intégration (repère du kart).
  const ax = (forceAr + forceAv * cosD - latAv * sinD - resistance) / m;
  const ay = (latAr + latAv * cosD + forceAv * sinD) / m;
  e.vx += (ax + e.lacet * e.vy) * dt;
  e.vy += (ay - e.lacet * e.vx) * dt;
  e.lacet += ((a * (latAv * cosD + forceAv * sinD) - b * latAr + coupleEssieu + coupleMoteur + momentTrainee * sens) / chassis.inertie) * dt;

  // 9. À très basse vitesse (et en marche arrière) le kart suit la géométrie
  // de sa direction : le modèle de dérive n'a plus de sens près de l'arrêt.
  // Ce rappel remplace l'effort des pneus : il ne dispose que de l'adhérence
  // qu'ils n'utilisent pas déjà, sinon une fin de glissade s'arrêterait net.
  const adherence = maxAv + maxAr;
  const libre = Math.max(0, Math.sqrt(Math.max(0, adherence ** 2 - (forceAv + forceAr) ** 2)) - Math.abs(latAv + latAr));
  const lacetGeo = (e.vx * Math.tan(delta)) / L;
  const rappelLacet = (((1 - dyn) * (a * maxAv + b * maxAr)) / chassis.inertie) * dt;
  const rappelVy = (((1 - dyn) * libre) / m) * dt;
  e.lacet += borner((lacetGeo - e.lacet) * (1 - dyn), -rappelLacet, rappelLacet);
  e.vy += borner((lacetGeo * b - e.vy) * (1 - dyn), -rappelVy, rappelVy);

  // Derniers centimètres en roue libre : le kart s'immobilise en douceur.
  const restante = Math.hypot(e.vx, e.vy);
  if (gaz < 0.02 && frein < 0.02 && restante < 0.12) {
    const garde = restante < 0.01 ? 0 : 1 - (0.3 * G * dt) / restante;
    e.vx *= Math.max(0, garde);
    e.vy *= Math.max(0, garde);
    e.lacet *= Math.max(0, garde);
  }

  const filtre = Math.min(1, dt * 12);
  e.ax += (ax - e.ax) * filtre;
  e.ay += (ay - e.ay) * filtre;
  // Glisse de chaque train, pour le son et le cockpit : 0 tant que le pneu
  // tient, 1 quand il a tout donné.
  const roule = e.vx > 3 ? 1 : 0;
  e.glisseAv = roule * lissage(0.88, 1, Math.abs(courbe(deriveAv)));
  e.glisseAr = roule * lissage(0.92, 1.15, Math.hypot(demandeAr, courbe(deriveAr)));
  e.glisse = Math.max(e.glisseAv, e.glisseAr);

  // 10. Déplacement.
  e.x += (e.vx * cosC - e.vy * sinC) * dt;
  e.z += (e.vx * sinC + e.vy * cosC) * dt;
  e.cap += e.lacet * dt;

  // 11. Situation sur la piste et barrières.
  if (piste) {
    piste.localiser(e.x, e.z, e.indice, loc);
    const limite = piste.limite(loc.i, loc.d) - chassis.largeur * 0.5;
    const ecart = Math.abs(loc.d);
    if (ecart > limite && ecart < limite + 2.5) {
      const cote = loc.d > 0 ? 1 : -1;
      const nx = -piste.tz[loc.i] * cote;
      const nz = piste.tx[loc.i] * cote;
      const c = Math.cos(e.cap);
      const s = Math.sin(e.cap);
      let wx = e.vx * c - e.vy * s;
      let wz = e.vx * s + e.vy * c;
      const vn = wx * nx + wz * nz; // vitesse vers la barrière
      if (vn > 0) {
        const frottement = 1 - 0.35 * Math.min(1, vn / 4);
        const tx = wx - vn * nx;
        const tz = wz - vn * nz;
        wx = tx * frottement - 0.2 * vn * nx;
        wz = tz * frottement - 0.2 * vn * nz;
        e.vx = wx * c + wz * s;
        e.vy = -wx * s + wz * c;
        e.lacet *= 0.5;
        e.choc = Math.max(e.choc, vn);
      }
      e.x -= nx * (ecart - limite);
      e.z -= nz * (ecart - limite);
      piste.localiser(e.x, e.z, loc.i, loc);
    }
    e.indice = loc.i;
    e.s = loc.s;
    e.d = loc.d;
    e.horsPiste = piste.surface(loc.i, loc.d, e.x, e.z) >= 2;
  }

  // 12. Régime moteur (tableau de bord, futurs sons).
  const parVitesse = moteur.regimeRalenti + (Math.abs(e.vx) / vMax) * (moteur.regimeMax - moteur.regimeRalenti);
  const parEmbrayage = moteur.regimeRalenti + gaz * (moteur.regimeEmbrayage - moteur.regimeRalenti);
  const regime = Math.max(parVitesse, parEmbrayage);
  e.regime += (regime - e.regime) * Math.min(1, dt * 10);
  return e;
}
