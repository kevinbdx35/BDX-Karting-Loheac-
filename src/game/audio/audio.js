// Ambiance sonore. Indépendante du rendu : elle lit l'état physique du kart
// et règle des sources Web Audio.
//
//   moteur    deux boucles (bas et haut régime) fondues selon le régime ;
//             leur hauteur suit le régime, le timbre suit les gaz
//   pneus     crissement dosé par la glisse
//   hors piste et vibreurs : roulement sur gravier, haché sur les vibreurs
//   vent      bruit filtré, croît avec la vitesse (généré, pas un fichier)
//   ambiance  campagne en fond
//   chocs et bips ponctuels
//
// Le son du moteur est choisi par la configuration du kart (cfg.son) : chaque
// catégorie aura le sien.

import { SONS } from "./sons.js";

const CLE = "bdx-karting-loheac:son";

export function sonActive() {
  try {
    return localStorage.getItem(CLE) !== "non";
  } catch {
    return true;
  }
}

// Boucle sans à-coup : la fin du passage est fondue dans son début.
function tamponBoucle(ctx, source, [debut, fin, fondu]) {
  const f = source.sampleRate;
  const i0 = Math.floor(debut * f);
  const n = Math.floor((fin - debut - fondu) * f);
  const nf = Math.floor(fondu * f);
  const sortie = ctx.createBuffer(source.numberOfChannels, n, f);
  for (let c = 0; c < source.numberOfChannels; c++) {
    const e = source.getChannelData(c);
    const s = sortie.getChannelData(c);
    for (let i = 0; i < n; i++) s[i] = e[i0 + i];
    for (let i = 0; i < nf; i++) {
      const k = i / nf;
      // Fondu à puissance constante entre la queue du passage et sa tête.
      s[i] = e[i0 + i] * Math.sin((k * Math.PI) / 2) + e[i0 + n + i] * Math.cos((k * Math.PI) / 2);
    }
  }
  return sortie;
}

export async function creerAudio(ctx, cfg, base) {
  const noms = [...cfg.son.couches.map((c) => c.fichier), "pneus", "gravier", "campagne", "choc", "bip"];
  const tampons = {};
  await Promise.all(
    noms.map(async (nom) => {
      const reponse = await fetch(`${base}sons/${nom}.mp3`);
      if (!reponse.ok) throw new Error(`Son introuvable : ${nom}`);
      const brut = await ctx.decodeAudioData(await reponse.arrayBuffer());
      tampons[nom] = SONS[nom].boucle ? tamponBoucle(ctx, brut, SONS[nom].boucle) : brut;
    }),
  );

  const general = ctx.createGain();
  general.gain.value = sonActive() ? 1 : 0;
  general.connect(ctx.destination);

  // Source en boucle, muette au départ, branchée sur une chaîne de nœuds.
  const boucle = (tampon, ...chaine) => {
    const source = ctx.createBufferSource();
    source.buffer = tampon;
    source.loop = true;
    const gain = ctx.createGain();
    gain.gain.value = 0;
    let dernier = source;
    for (const noeud of chaine) {
      dernier.connect(noeud);
      dernier = noeud;
    }
    dernier.connect(gain).connect(general);
    source.start();
    return { source, gain };
  };
  const filtre = (type, frequence) => {
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = frequence;
    return f;
  };
  // Transition douce vers une valeur (évite les clics).
  const vers = (parametre, valeur, duree = 0.06) => parametre.setTargetAtTime(valeur, ctx.currentTime, duree);

  const filtreMoteur = filtre("lowpass", 2500);
  const couches = cfg.son.couches.map((c) => ({ ...c, ...boucle(tampons[c.fichier], filtreMoteur) }));
  const pneus = boucle(tampons.pneus);
  const gravier = boucle(tampons.gravier);

  // Vibreurs : même roulement, plus grave, haché au rythme des bandes.
  const hacheur = ctx.createGain();
  hacheur.gain.value = 0.5;
  const rythme = ctx.createOscillator();
  rythme.type = "square";
  rythme.frequency.value = 8;
  const profondeur = ctx.createGain();
  profondeur.gain.value = 0.5;
  rythme.connect(profondeur).connect(hacheur.gain);
  rythme.start();
  const vibreur = boucle(tampons.gravier, filtre("lowpass", 900), hacheur);
  vibreur.source.playbackRate.value = 0.55;

  // Vent : bruit blanc généré, filtré.
  const bruit = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const donnees = bruit.getChannelData(0);
  let graine = 12345;
  for (let i = 0; i < donnees.length; i++) {
    graine = (graine * 1664525 + 1013904223) >>> 0;
    donnees[i] = graine / 2147483648 - 1;
  }
  const filtreVent = filtre("lowpass", 500);
  const vent = boucle(bruit, filtreVent);

  const ambiance = boucle(tampons.campagne);
  ambiance.gain.gain.value = 1.6;

  const jouer = (nom, { volume = 1, hauteur = 1, coupure = 0, retard = 0 } = {}) => {
    const source = ctx.createBufferSource();
    source.buffer = tampons[nom];
    source.playbackRate.value = hauteur;
    const gain = ctx.createGain();
    gain.gain.value = volume;
    let sortie = source;
    if (coupure) sortie = sortie.connect(filtre("lowpass", coupure));
    sortie.connect(gain).connect(general);
    source.start(ctx.currentTime + retard, SONS[nom].depart ?? 0);
  };

  let dernierChoc = 0;
  const vMax = cfg.moteur.vitesseRegimeMax;

  return {
    // À appeler à chaque image, avant la remise à zéro du choc.
    mettreAJour(etat, gaz) {
      const v = Math.abs(etat.vx);
      const part = Math.min(1, v / vMax);

      // Fondu à puissance constante entre la couche basse et la couche haute.
      const [bas, haut] = cfg.son.fondu;
      const k = Math.max(0, Math.min(1, (etat.regime - bas) / (haut - bas)));
      const niveau = cfg.son.volume * (0.45 + 0.55 * gaz);
      couches.forEach((c, i) => {
        const part = couches.length === 1 ? 1 : i === 0 ? Math.cos((k * Math.PI) / 2) : Math.sin((k * Math.PI) / 2);
        vers(c.source.playbackRate, Math.max(0.5, Math.min(2.4, etat.regime / c.regime)), 0.05);
        vers(c.gain.gain, niveau * part);
      });
      vers(filtreMoteur.frequency, 1400 + 5200 * gaz + 1500 * part, 0.08);

      vers(pneus.gain.gain, v > 4 ? 0.5 * etat.glisse : 0, 0.05);
      vers(pneus.source.playbackRate, 0.85 + 0.3 * part);

      vers(gravier.gain.gain, etat.horsPiste ? 0.9 * Math.min(1, v / 7) : 0, 0.08);
      vers(gravier.source.playbackRate, 0.7 + 0.7 * part);

      vers(vibreur.gain.gain, etat.rouesSurVibreur > 0 && !etat.horsPiste ? Math.min(1, v / 6) * (0.6 + 0.2 * etat.rouesSurVibreur) : 0, 0.04);
      vers(rythme.frequency, Math.max(2, v / 1.2));

      vers(vent.gain.gain, 0.16 * part * part, 0.15);
      vers(filtreVent.frequency, 400 + 900 * part, 0.15);

      if (etat.choc > 1 && ctx.currentTime - dernierChoc > 0.25) {
        dernierChoc = ctx.currentTime;
        jouer("choc", { volume: Math.min(1, 0.25 + etat.choc / 10), hauteur: 0.62, coupure: 1500 });
      }
    },
    // Signaux du chronométrage.
    evenement(type, record = false) {
      if (type === "depart") jouer("bip", { volume: 0.35, hauteur: 1.5 });
      else if (type === "tour") {
        jouer("bip", { volume: 0.35, hauteur: record ? 2 : 1.5 });
        jouer("bip", { volume: 0.35, hauteur: record ? 2.5 : 1.5, retard: 0.2 });
      } else if (type === "tour-invalide") jouer("bip", { volume: 0.3, hauteur: 0.6 });
    },
    pause(active) {
      if (active) ctx.suspend();
      else ctx.resume();
    },
    basculer() {
      const actif = !sonActive();
      try {
        localStorage.setItem(CLE, actif ? "oui" : "non");
      } catch {
        // Préférence non mémorisée.
      }
      vers(general.gain, actif ? 1 : 0, 0.03);
      return actif;
    },
    detruire() {
      ctx.close();
    },
  };
}
