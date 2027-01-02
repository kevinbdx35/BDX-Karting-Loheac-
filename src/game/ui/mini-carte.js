// Plan du circuit vu du dessus, nord en haut : celui de l'accueil et la
// mini-carte du jeu. Le tracé est dessiné une seule fois, à la construction du
// site, avec l'axe qui sert aussi à la route et à la physique. En jeu, seul le
// marqueur du kart bouge, par une transformation : rien n'est redessiné.

// Flèches du sens de circulation : à côté de la piste, là où la place est libre.
const FLECHES = { nombre: 4, ecart: 10, demiFenetre: 12, distance: 0.16 };

function placerFleches(piste) {
  const { n, pas, courbure, x, z, tx, tz } = piste;
  const candidats = [];
  for (let i = 0; i < n; i += 4) {
    let virage = 0;
    for (let k = -FLECHES.demiFenetre; k <= FLECHES.demiFenetre; k++) virage += Math.abs(courbure[(i + k + n) % n]) * pas;
    for (const cote of [1, -1]) {
      const px = x[i] - tz[i] * cote * FLECHES.ecart;
      const pz = z[i] + tx[i] * cote * FLECHES.ecart;
      // Trop près d'une autre portion, la flèche serait ambiguë.
      if (Math.sqrt(piste.plusProche(px, pz).d2) < FLECHES.ecart - 0.5) continue;
      candidats.push({ s: i * pas, x: px, z: pz, angle: (Math.atan2(tz[i], tx[i]) * 180) / Math.PI, virage });
    }
  }
  candidats.sort((a, b) => a.virage - b.virage);
  const choisies = [];
  for (const c of candidats) {
    if (choisies.length === FLECHES.nombre) break;
    if (choisies.every((f) => Math.abs(piste.ecart(f.s, c.s)) > piste.longueur * FLECHES.distance)) choisies.push(c);
  }
  return choisies;
}

// Dessin du circuit, en mètres, dans le repère du monde (x vers l'est, z vers le sud).
export function dessinerCircuit(piste, marge = 14) {
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  let chemin = "";
  for (let i = 0; i < piste.n; i++) {
    x0 = Math.min(x0, piste.x[i]);
    x1 = Math.max(x1, piste.x[i]);
    z0 = Math.min(z0, piste.z[i]);
    z1 = Math.max(z1, piste.z[i]);
    if (i % 2 === 0) chemin += `${i ? "L" : "M"}${piste.x[i].toFixed(1)} ${piste.z[i].toFixed(1)}`;
  }
  const cadre = [x0 - marge, z0 - marge, x1 - x0 + 2 * marge, z1 - z0 + 2 * marge].map((v) => Number(v.toFixed(1)));
  const nx = -piste.tz[0];
  const nz = piste.tx[0];
  const demi = piste.demiLargeur[0] + 3;
  const ligne = { x1: piste.x[0] - nx * demi, y1: piste.z[0] - nz * demi, x2: piste.x[0] + nx * demi, y2: piste.z[0] + nz * demi };
  return { cadre, chemin: `${chemin}Z`, ligne, fleches: placerFleches(piste) };
}

// Transformation du marqueur pour un kart en (x, z), de cap `cap`. Son calque
// couvre toute la carte : les pourcentages suivent donc sa taille à l'écran,
// sans rien mesurer. Le cap tourne dans le même sens que les angles du CSS.
export function transformerMarqueur([x0, z0, largeur, hauteur], { x, z, cap }) {
  const px = ((x - x0) / largeur) * 100;
  const pz = ((z - z0) / hauteur) * 100;
  return `translate(${px.toFixed(3)}%, ${pz.toFixed(3)}%) rotate(${cap.toFixed(3)}rad)`;
}

export function creerMiniCarte(racine) {
  const marqueur = racine.querySelector("[data-carte-kart]");
  const cadre = racine.dataset.cadre.split(" ").map(Number);
  let affichee = "";
  return {
    mettreAJour(etat) {
      const t = transformerMarqueur(cadre, etat);
      if (t !== affichee) marqueur.style.transform = affichee = t;
    },
  };
}
