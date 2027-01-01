// Télécharge les sons retenus et n'en garde que le passage utile, dans
// public/sons/. Tous sont sous licence CC0 :
//   - BigSoundBank.com (Joseph Sardin), repérés par leur numéro ;
//   - Freesound.org, repérés par l'adresse de leur aperçu MP3
//     (le fichier d'origine demande un compte Freesound).
// À relancer avec `npm run sons`. Aucune dépendance : le découpage se fait
// sur les trames MP3, sans réencodage, donc sans perte de qualité.
//
// Les instants de boucle exacts sont réglés dans src/game/audio/sons.js.

import { mkdirSync, writeFileSync } from "node:fs";

// [fichier produit, numéro BigSoundBank ou adresse, début (s), fin (s), ce que c'est]
const SONS = [
  // « Go kart start » par Hanbaal, https://freesound.org/people/Hanbaal/sounds/178666/
  ["kart-ralenti", "https://cdn.freesound.org/previews/178/178666_717950-hq.mp3", 9, 17, "Vrai kart 6,5 ch 4 temps au ralenti (environ 1 430 tr/min)"],
  ["moteur-4t", "0115", 5.5, 12.5, "Groupe électrogène 1 kW : monocylindre 4 temps à régime stable"],
  ["pneus", "2371", 4.2, 6.9, "Crissement de pneus, partie tenue"],
  ["choc", "1084", 16.8, 18.0, "Coup de pelle sur un objet dur"],
  ["bip", "3527", 0, 1, "Bip de caisse, 1 000 Hz"],
  ["campagne", "0097", 20, 70, "Ambiance de campagne : vent dans les arbres, oiseaux"],
  ["gravier", "1284", 11.5, 17.5, "Roulement sur un chemin de gravier"],
];

const DEBITS = [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320];
const FREQUENCES = [44100, 48000, 32000];

// Découpe un MP3 (MPEG-1 couche III) entre deux instants, trame par trame.
function decouper(octets, debut, fin) {
  let p = 0;
  if (octets[0] === 0x49 && octets[1] === 0x44 && octets[2] === 0x33) {
    // Étiquette ID3v2 : taille sur 4 octets de 7 bits.
    p = 10 + ((octets[6] & 0x7f) << 21) + ((octets[7] & 0x7f) << 14) + ((octets[8] & 0x7f) << 7) + (octets[9] & 0x7f);
  }
  const morceaux = [];
  let temps = 0;
  let premiere = true;
  while (p + 4 <= octets.length) {
    if (octets[p] !== 0xff || (octets[p + 1] & 0xfe) !== 0xfa) {
      p++;
      continue;
    }
    const debit = DEBITS[octets[p + 2] >> 4];
    const frequence = FREQUENCES[(octets[p + 2] >> 2) & 3];
    if (!debit || !frequence) {
      p++;
      continue;
    }
    const bourrage = (octets[p + 2] >> 1) & 1;
    const taille = Math.floor((144000 * debit) / frequence) + bourrage;
    const trame = octets.subarray(p, p + taille);
    p += taille;
    // La première trame peut être un en-tête d'information sans son : on la saute.
    if (premiere) {
      premiere = false;
      const texte = Buffer.from(trame.subarray(0, 64)).toString("latin1");
      if (texte.includes("Xing") || texte.includes("Info")) continue;
    }
    if (temps >= debut && temps < fin) morceaux.push(trame);
    temps += 1152 / frequence;
  }
  return Buffer.concat(morceaux);
}

const dossier = new URL("../public/sons/", import.meta.url);
mkdirSync(dossier, { recursive: true });
for (const [nom, id, debut, fin, description] of SONS) {
  const reponse = await fetch(id.startsWith("https://") ? id : `https://bigsoundbank.com/UPLOAD/mp3/${id}.mp3`);
  if (!reponse.ok) throw new Error(`Téléchargement impossible : son ${id} (${reponse.status})`);
  const coupe = decouper(new Uint8Array(await reponse.arrayBuffer()), debut, fin);
  writeFileSync(new URL(`${nom}.mp3`, dossier), coupe);
  console.log(`${nom}.mp3  ${(coupe.length / 1024).toFixed(0)} Ko  (${id.startsWith("https://") ? "Freesound" : `son ${id}`}, ${debut} à ${fin} s) ${description}`);
}
