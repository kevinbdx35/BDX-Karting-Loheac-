// Moteur physique d'un kart. Indépendant du rendu et de la catégorie : tout
// ce qui distingue un kart d'un autre vient de sa configuration.
//
// Modèle : « bicyclette » dynamique à deux essieux, avec
//   - pneus à courbe de dérive (adhérence qui plafonne puis retombe),
//   - essieu arrière qui tourne : le moteur et le frein agissent sur lui, et
//     c'est le glissement de ses pneus qui pousse ou ralentit le kart. Trop de
//     frein : il ralentit plus vite que le sol, puis se bloque,
//   - glissement combiné (ellipse de friction) : un pneu partage une seule
//     adhérence entre freiner, accélérer et tenir le virage,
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
    rotationAr: null, // vitesse de l'essieu arrière (rad/s) ; null : il roule sans glisser
    glissementAr: 0, // écart relatif entre l'essieu arrière et le sol : -1, roues bloquées
    pression: 0, // 0 à 1 : pression dans le circuit de frein
    longAr: 0, // N : poussée (+) ou freinage (-) des pneus arrière
    effortAr: 0, // 0 à 1 : part de l'adhérence arrière employée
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

// Effort de freinage demandé (N au contact du sol) pour une position de pédale
// de 0 à 1 : jeu en début de course, puis montée progressive.
export function effortFrein(cfg, pedale) {
  const { forceMax, courseMorte, progressivite } = cfg.freins;
  return forceMax * borner((pedale - courseMorte) / (1 - courseMorte), 0, 1) ** progressivite;
}

// Décélération (m/s²) que les pneus arrière permettent au mieux, en ligne, sans
// air ni roulement. Freiner déleste l'arrière, qui est seul à freiner :
// d = mu.g.a / (L + mu.h).
export const freinageLimite = (cfg, adherence = cfg.pneus.adherence) => (adherence * G * cfg.chassis.avantCG) / (cfg.chassis.empattement + adherence * cfg.chassis.hauteurCG);

// Ce que le pilote ressent et qui lui fait alléger le frein : l'appui latéral
// (m/s²) et la vitesse à laquelle l'arrière part (rad/s). L'arrière part quand le
// kart tourne à la fois plus que le volant ne le demande et plus que sa
// trajectoire ; le premier seul arrive en relâchant le volant, le second seul en
// entrant dans un virage, et ce sont deux situations saines.
export function ressenti(e, cfg) {
  let pivot = 0;
  if (e.vx > 3) {
    const volant = (e.vx * Math.tan(e.braquage)) / cfg.chassis.empattement;
    const trajectoire = e.ay / e.vx;
    const sens = Math.sign(e.lacet);
    pivot = Math.max(0, sens * (e.lacet - sens * Math.max(sens * volant, sens * trajectoire)));
  }
  return { ay: e.ay, pivot };
}

const loc = {};
const CAPACITE = [0, 0, 0, 0]; // adhérence disponible sous chaque roue (N), recalculée à chaque pas

// Avance la simulation de dt secondes.
// commandes : { direction: -1 à 1 (droite positive), gaz: 0 à 1, frein: 0 à 1 }.
// `maintien: true` : le frein tient le kart à l'arrêt au lieu de passer en marche arrière.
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

  // 4. Essieu arrière : couples du moteur et du frein.
  const R = essieu.rayon;
  if (e.rotationAr === null) e.rotationAr = e.vx / R;
  const vEssieu = e.rotationAr * R; // vitesse de la bande de roulement
  const vMax = moteur.vitesseRegimeMax;
  let pousse = 0; // effort du moteur, ramené au contact du sol
  if (gaz > 0.02) {
    const limiteur = borner((vMax - vEssieu) / (0.08 * vMax), 0, 1);
    const embrayage = 0.55 + 0.45 * borner(e.vx / 3, 0, 1);
    pousse = gaz * Math.min(moteur.forceMax, moteur.puissance / Math.max(vEssieu, 1.5)) * limiteur * embrayage;
  } else if (vEssieu > 0) {
    // Frein moteur : il cesse quand l'essieu ralentit, l'embrayage centrifuge s'ouvre.
    pousse = -moteur.freinMoteur * borner(vEssieu / 5, 0, 1);
  }
  // La pression suit la pédale avec le petit retard du circuit.
  e.pression += (frein - e.pression) * Math.min(1, dt / freins.reponse);
  let serrage = effortFrein(cfg, e.pression);
  const freine = frein > 0.02 && Math.abs(e.vx) > 0.4;
  if (!commandes.maintien && frein > 0.02 && gaz < 0.05 && e.vx <= 0.4 && e.tempsArret > 0.35) {
    // Marche arrière : frein maintenu à l'arrêt.
    serrage = 0;
    pousse = -frein * moteur.forceMax * 0.5 * borner(3.5 + e.vx, 0, 1);
  }
  if (vitesse < 0.4 && frein > 0.02 && gaz < 0.05) e.tempsArret += dt;
  else if (e.vx > 0.4 || gaz > 0.05 || frein < 0.02) e.tempsArret = 0;

  // 5. Glissement combiné des pneus arrière. Le glissement en long (essieu plus
  // lent ou plus rapide que le sol) et la dérive se composent ; l'effort total
  // suit la courbe du pneu et ne dépasse donc jamais l'adhérence, quel que soit
  // le partage. Tant que la gomme colle, chaque sens a sa raideur ; une fois
  // qu'elle glisse franchement, l'effort est un frottement : il s'oppose
  // exactement à la vitesse de glissement, comme pour une roue bloquée.
  const traversAr = (e.vy - b * e.lacet) / vRef;
  const pneuAr = { long: 0, lat: 0 }; // effort par unité de glissement, et effort latéral
  const combiner = (glissement) => {
    const gl = pneus.raideurLong * glissement;
    const gt = pneus.raideur * deriveAr;
    const g2 = gl * gl + gt * gt;
    const g = Math.sqrt(g2);
    const forme = g2 > 0 ? pneus.forme + ((pneus.formeLong - pneus.forme) * gl * gl) / g2 : pneus.forme;
    const franc = lissage(pneus.decollement, 3 * pneus.decollement, g);
    const raideur = pneus.raideurLong + (pneus.raideur - pneus.raideurLong) * franc;
    const travers = pneus.raideur * (deriveAr + (traversAr - deriveAr) * franc);
    const norme = Math.hypot(raideur * glissement, travers);
    const effort = norme > 1e-6 ? (maxAr * Math.sin(forme * Math.atan(g))) / norme : maxAr * forme;
    pneuAr.long = effort * raideur;
    pneuAr.lat = effort * travers;
  };
  combiner((vEssieu - e.vx) / vRef);
  const raideurLong = pneuAr.long; // N par unité de glissement
  // Pas implicite : l'essieu est léger et le pneu raide.
  const inertie = essieu.inertie + (dt * raideurLong * R * R) / vRef;
  const libre0 = (essieu.inertie * e.rotationAr + dt * R * ((raideurLong * e.vx) / vRef + pousse)) / inertie;
  // Le frein est un frottement : il arrête l'essieu, il ne l'entraîne jamais.
  const retenue = (dt * serrage * R) / inertie;
  e.rotationAr = Math.abs(libre0) <= retenue ? 0 : libre0 - Math.sign(libre0) * retenue;
  const glissement = (e.rotationAr * R - e.vx) / vRef;
  e.glissementAr = glissement;
  combiner(glissement);
  const forceAr = pneuAr.long * glissement;
  e.longAr = forceAr;
  const demandeAr = (serrage + Math.abs(pousse)) / maxAr;
  e.blocage = Math.abs(e.vx) > 0.4 ? lissage(0.2, 0.8, -glissement * Math.sign(e.vx)) : 0;
  // Frein avant éventuel : aucun sur ce kart.
  const forceAv = freine ? -Math.sign(e.vx) * Math.min(maxAv, serrage * freins.repartitionAvant) : 0;

  // Efforts latéraux. Ils s'effacent près de l'arrêt, où le kart suit la
  // géométrie de sa direction (étape 9).
  // La vitesse compte dans toutes les directions : un kart en travers va vite
  // même si sa vitesse vers l'avant est nulle. À reculons, la géométrie
  // commande jusqu'à une vitesse plus haute (marche arrière).
  const arriere = lissage(0, 2, -e.vx);
  const dyn = lissage(1.5 + 2.5 * arriere, 4 + 2 * arriere, vitesse);
  const cibleAv = -maxAv * courbe(deriveAv) * Math.sqrt(Math.max(0, 1 - (forceAv / maxAv) ** 2)) * dyn;
  const cibleAr = -pneuAr.lat * dyn;
  // Un pneu ne répond pas instantanément : il lui faut rouler une certaine
  // distance pour se déformer. La réponse est donc plus vive à haute vitesse.
  const reponse = Math.min(1, (dt * Math.max(vitesse, 2)) / pneus.relaxation);
  e.latAv += (cibleAv - e.latAv) * reponse;
  e.latAr += (cibleAr - e.latAr) * reponse;
  // Le retard du pneu ne lui donne pas plus d'adhérence : ce que le frein ou la
  // poussée prend est perdu tout de suite pour le virage.
  const resteAr = Math.sqrt(Math.max(0, maxAr * maxAr - forceAr * forceAr));
  e.latAr = borner(e.latAr, -resteAr, resteAr);
  e.effortAr = Math.hypot(forceAr, e.latAr) / maxAr;
  const latAv = e.latAv;
  const latAr = e.latAr;

  // 6. Essieu arrière rigide. Les deux roues tournent à la même vitesse
  // alors qu'en virage elles parcourent des distances différentes : elles
  // frottent et s'opposent à la rotation, dans la limite de ce que tient la
  // moins chargée. Quand la roue intérieure se soulève, le kart pivote.
  const frottementEssieu = Math.tanh((e.lacet * voie * 0.5) / Math.max(Math.abs(e.vx), 2) / essieu.glissement);
  // Une adhérence déjà prise par le frein ou la poussée ne sert pas deux fois.
  const reserve = Math.sqrt(Math.max(0, 1 - Math.min(1, Math.abs(forceAr) / maxAr) ** 2));
  const coupleEssieu = -essieu.couple * reserve * Math.min(capacite[2], capacite[3]) * voie * frottementEssieu;
  // La poussée et le freinage passent surtout par la roue arrière la plus
  // chargée : accélérer en appui aide le kart à tourner, freiner le redresse.
  const desequilibre = (capacite[2] - capacite[3]) / Math.max(1, capacite[2] + capacite[3]);
  // Au freinage, l'essieu rigide tire chaque roue vers sa limite : la part de
  // chacune suit alors exactement sa charge et son sol.
  const part = freine ? essieu.pousseeExterieure + (1 - essieu.pousseeExterieure) * (1 - reserve) : essieu.pousseeExterieure;
  const coupleMoteur = part * forceAr * desequilibre * voie * 0.5 * dyn;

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
  const parVitesse = moteur.regimeRalenti + (Math.abs(e.rotationAr * R) / vMax) * (moteur.regimeMax - moteur.regimeRalenti);
  const parEmbrayage = moteur.regimeRalenti + gaz * (moteur.regimeEmbrayage - moteur.regimeRalenti);
  const regime = Math.max(parVitesse, parEmbrayage);
  e.regime += (regime - e.regime) * Math.min(1, dt * 10);
  return e;
}
