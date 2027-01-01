// Moteur physique d'un kart. Indépendant du rendu et de la catégorie : tout
// ce qui distingue un kart d'un autre vient de sa configuration.
//
// Modèle : « bicyclette » dynamique à deux essieux, avec
//   - pneus à courbe de dérive (adhérence qui plafonne puis retombe),
//   - cercle de friction (freiner ou accélérer consomme l'adhérence latérale),
//   - transfert de charge longitudinal,
//   - essieu arrière rigide qui s'oppose à la rotation tant que la roue
//     intérieure porte,
//   - sol évalué sous chaque roue (asphalte, vibreur, herbe, gravier),
//   - rebond sur les barrières.
//
// Conventions : cap en radians, avant = (cos cap, sin cap) dans le plan
// (x, z) ; vy, vitesse de lacet et braquage sont positifs vers la DROITE.

import { SOLS } from "./surfaces.js";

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
    glisse: 0, // 0 à 1 : part d'adhérence dépassée (futurs sons de pneus)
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
    cible += (neutre - cible) * direction.stabilite * lissage(0.08, 0.2, glissade);
  }
  const revient = Math.abs(cible) < Math.abs(e.braquage) || cible * e.braquage < 0;
  const pasBraquage = (revient ? direction.retour : direction.vitesse) * dt;
  e.braquage += borner(cible - e.braquage, -pasBraquage, pasBraquage);
  const delta = e.braquage;
  const cosD = Math.cos(delta);
  const sinD = Math.sin(delta);

  // 2. Sol sous chaque roue.
  const cosC = Math.cos(e.cap);
  const sinC = Math.sin(e.cap);
  let adhAvant = 1, adhArriere = 1, roulement = cfg.roulement;
  e.rouesSurVibreur = 0;
  if (piste && e.indice >= 0) {
    const i = e.indice;
    const nx = -piste.tz[i];
    const nz = piste.tx[i];
    let sommeAv = 0, sommeAr = 0, sommeRoul = 0;
    for (let k = 0; k < 4; k++) {
      const lx = k < 2 ? a : -b;
      const ly = (k % 2 === 0 ? -1 : 1) * chassis.voie * 0.5;
      const ox = lx * cosC - ly * sinC;
      const oz = lx * sinC + ly * cosC;
      const sol = piste.surface(i, e.d + ox * nx + oz * nz, e.x + ox, e.z + oz);
      e.solRoues[k] = sol;
      if (sol === 1) e.rouesSurVibreur++;
      if (k < 2) sommeAv += SOLS[sol].adherence;
      else sommeAr += SOLS[sol].adherence;
      sommeRoul += SOLS[sol].roulement;
    }
    adhAvant = sommeAv / 2;
    adhArriere = sommeAr / 2;
    roulement += sommeRoul / 4;
  }
  const muAv = pneus.adherence * pneus.equilibreAvant * adhAvant;
  const muAr = pneus.adherence * adhArriere;

  // 3. Charges sur les essieux (transfert de charge longitudinal).
  const transfert = (m * e.ax * chassis.hauteurCG) / L;
  const chargeAv = Math.max(40, (m * G * b) / L - transfert);
  const chargeAr = Math.max(40, (m * G * a) / L + transfert);

  // 4. Dérive de chaque essieu.
  const vRef = Math.max(e.vx, 1.5);
  const deriveAv = Math.atan2(e.vy + a * e.lacet, vRef) - delta;
  const deriveAr = Math.atan2(e.vy - b * e.lacet, vRef);
  const courbe = (derive) => Math.sin(pneus.forme * Math.atan(pneus.raideur * derive));
  const maxAr = muAr * chargeAr;
  const maxAv = muAv * chargeAv;

  // 5. Efforts longitudinaux.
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
    if (e.vx > 0.4) {
      freine = true;
      forceAv -= frein * freins.forceMax * freins.repartitionAvant;
      // Aide au freinage en appui : le pneu arrière sert d'abord à tenir le
      // virage, le frein ne dispose que de l'adhérence restante.
      const lateral = freins.prioriteLaterale * maxAr * Math.abs(courbe(deriveAr));
      const disponible = Math.sqrt(Math.max(0, maxAr * maxAr - lateral * lateral));
      forceAr -= Math.min(frein * freins.forceMax * (1 - freins.repartitionAvant), freins.prioriteLaterale > 0 ? disponible : Infinity);
    } else if (gaz < 0.05 && e.tempsArret > 0.35) {
      // Marche arrière : frein maintenu à l'arrêt.
      forceAr -= frein * moteur.forceMax * 0.5 * borner(3.5 + e.vx, 0, 1);
    }
  }
  if (Math.abs(e.vx) < 0.4 && frein > 0.02 && gaz < 0.05) e.tempsArret += dt;
  else if (e.vx > 0.4 || gaz > 0.05 || frein < 0.02) e.tempsArret = 0;

  const demandeAr = Math.abs(forceAr) / maxAr;
  forceAr = borner(forceAr, -maxAr, maxAr);
  forceAv = borner(forceAv, -maxAv, maxAv);

  // 6. Efforts latéraux, réduits par le cercle de friction. Ils s'effacent
  // près de l'arrêt, où le kart suit la géométrie de sa direction (étape 10).
  const dyn = e.vx < 0 ? 0 : lissage(1.5, 4, e.vx);
  const reste = (force, max) => {
    const r = Math.sqrt(Math.max(0, 1 - (force / max) ** 2));
    return pneus.conservationLaterale + (1 - pneus.conservationLaterale) * r;
  };
  const latAv = -maxAv * courbe(deriveAv) * reste(forceAv, maxAv) * dyn;
  const latAr = -maxAr * courbe(deriveAr) * reste(forceAr, maxAr) * dyn;

  // 7. Essieu rigide : couple qui s'oppose au lacet, tant que la roue
  // arrière intérieure n'est pas délestée.
  const appui = borner(1 - Math.abs(delta) / essieu.braquageDelestage - Math.abs(e.ay) / (essieu.accelerationDelestage * G), 0, 1);
  const coupleEssieu = -essieu.couple * muAr * chargeAr * 0.5 * chassis.voie * appui * Math.tanh(e.lacet / 0.15);

  // 8. Résistances.
  const resistance = roulement * m * G * Math.tanh(e.vx / 0.3) + 0.5 * RHO * cfg.aero.scx * e.vx * Math.abs(e.vx);

  // 9. Intégration (repère du kart).
  const ax = (forceAr + forceAv * cosD - latAv * sinD - resistance) / m;
  const ay = (latAr + latAv * cosD + forceAv * sinD) / m;
  const vxAvant = e.vx;
  e.vx += (ax + e.lacet * e.vy) * dt;
  e.vy += (ay - e.lacet * e.vx) * dt;
  e.lacet += ((a * (latAv * cosD + forceAv * sinD) - b * latAr + coupleEssieu) / chassis.inertie) * dt;

  // Le frein arrête le kart, il ne le fait pas repartir en arrière.
  if (freine && vxAvant > 0 && e.vx < 0) e.vx = 0;
  e.vx = Math.max(e.vx, -4);

  // 10. À très basse vitesse (et en marche arrière) le kart suit la géométrie
  // de sa direction : le modèle de dérive n'a plus de sens près de l'arrêt.
  const lacetGeo = (e.vx * Math.tan(delta)) / L;
  e.lacet = lacetGeo + (e.lacet - lacetGeo) * dyn;
  e.vy = lacetGeo * b + (e.vy - lacetGeo * b) * dyn;

  if (gaz < 0.02 && frein < 0.02 && Math.abs(e.vx) < 0.12) {
    e.vx = 0;
    e.vy = 0;
    e.lacet = 0;
  }

  const filtre = Math.min(1, dt * 12);
  e.ax += (ax - e.ax) * filtre;
  e.ay += (ay - e.ay) * filtre;
  const saturation = Math.max(Math.abs(courbe(deriveAv)), Math.abs(courbe(deriveAr)), Math.min(1, demandeAr));
  e.glisse = e.vx > 3 ? lissage(0.9, 1, saturation) : 0;

  // 11. Déplacement.
  e.x += (e.vx * cosC - e.vy * sinC) * dt;
  e.z += (e.vx * sinC + e.vy * cosC) * dt;
  e.cap += e.lacet * dt;

  // 12. Situation sur la piste et barrières.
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

  // 13. Régime moteur (tableau de bord, futurs sons).
  const parVitesse = moteur.regimeRalenti + (Math.abs(e.vx) / vMax) * (moteur.regimeMax - moteur.regimeRalenti);
  const parEmbrayage = moteur.regimeRalenti + gaz * (moteur.regimeEmbrayage - moteur.regimeRalenti);
  const regime = Math.max(parVitesse, parEmbrayage);
  e.regime += (regime - e.regime) * Math.min(1, dt * 10);
  return e;
}
