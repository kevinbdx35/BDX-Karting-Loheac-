// Ceinture de protection d'un kart de location : une bande de plastique moulée
// qui fait le tour du kart. Sa face extérieure donne la largeur hors tout ; son
// épaisseur varie, et elle s'amincit au droit des roues arrière.
//
// Elle est faite de quatre modules (avant, deux flancs, arrière) séparés par des
// joints en creux et vissés près de ces joints, d'après une photo de kart de
// location. Aucune cote publiée n'a été trouvée : celles des joints, des fentes
// et des vis sont des choix de modélisation.

import * as THREE from "three";

const lisser = THREE.MathUtils.smoothstep;

// Avant en arc continu, d'après les photos : bombé au milieu, il rejoint les flancs
// sans angle. Les dimensions hors tout ne changent pas.
const PROUE = { long: 0.42, n: 2.6 };
// Galbe des flancs, d'après les photos : pleine largeur autour des roues avant, pincés
// derrière elles, puis rouverts jusqu'aux roues arrière. Toujours en retrait de la
// largeur hors tout. [retrait, et sa pente selon x].
const PINCE = 0.046;
// Rayon de la face arrière, très ouverte, et rehausses de la bande devant les roues avant
// et aux angles arrière, en part de sa hauteur.
const POUPE = 3.6;
const REHAUSSE = { avant: 0.13, angles: 0.08 };
const PIED = 0.045;
const galbe = (x) => {
  const u = THREE.MathUtils.clamp((0.42 - x) / 0.13, 0, 1);
  const v = THREE.MathUtils.clamp((x + 0.2) / 0.42, 0, 1);
  const f = (t) => t * t * (3 - 2 * t);
  const d = (t) => 6 * t * (1 - t);
  return [PINCE * f(u) * f(v), PINCE * ((-d(u) / 0.13) * f(v) + (f(u) * d(v)) / 0.42)];
};

// `avant`, `arriere` : x des faces extérieures ; `demi` : demi-largeur hors
// tout ; `rayon` : arrondi des angles arrière ; `essieu` : x des roues arrière.
export function construireCeinture({ avant, arriere, demi, rayon, essieu }) {
  // Tour de la face extérieure : l'arc de l'avant, puis droites et quarts de cercle.
  const xp = avant - PROUE.long;
  const dz = demi - rayon;
  const mx = (avant + arriere) / 2;
  // Face arrière bombée : arc de grand rayon, tangent aux deux angles.
  const cx = arriere + POUPE - Math.sqrt((POUPE - rayon) ** 2 - dz ** 2);
  const ouverture = Math.asin(dz / (POUPE - rayon));
  const droit = xp - cx;
  const arc = rayon * (Math.PI / 2 - ouverture);
  const poupe = POUPE * ouverture;
  // Arc de l'avant, de gauche à droite : [distance, x, z, nx, nz].
  const proue = [];
  for (let i = 0; i <= 400; i++) {
    const t = (i / 400) * Math.PI;
    const [c, s] = [-Math.cos(t), Math.sin(t)];
    const [u, w] = [s ** (2 / PROUE.n), Math.abs(c) ** (2 / PROUE.n)];
    const [x, z] = [xp + PROUE.long * u, demi * w * Math.sign(c)];
    const [nx, nz] = [u ** (PROUE.n - 1) / PROUE.long, (w ** (PROUE.n - 1) / demi) * Math.sign(c)];
    const l = Math.hypot(nx, nz);
    const q = proue.at(-1);
    proue.push([q ? q[0] + Math.hypot(x - q[1], z - q[2]) : 0, x, z, nx / l, nz / l]);
  }
  const tronc = proue.at(-1)[0];
  const troncons = [tronc, droit, arc, poupe * 2, arc, droit];
  const total = troncons.reduce((s, l) => s + l, 0);

  // Point du tour à la distance `s`, et normale sortante. Départ : naissance de l'arc
  // avant, à gauche ; puis flanc droit, arrière, flanc gauche.
  const situer = (s) => {
    s = ((s % total) + total) % total;
    let k = 0;
    while (k < 5 && s > troncons[k]) s -= troncons[k++];
    if (k === 0) {
      let [i, j] = [0, 400];
      while (j - i > 1) {
        const m = (i + j) >> 1;
        if (proue[m][0] > s) j = m;
        else i = m;
      }
      const f = (s - proue[i][0]) / (proue[j][0] - proue[i][0]);
      const [, x, z, nx, nz] = proue[i].map((v, c) => v + (proue[j][c] - v) * f);
      return { x, z, nx, nz };
    }
    if (k === 1 || k === 5) {
      const x = k === 1 ? xp - s : cx + s;
      const cote = k === 1 ? 1 : -1;
      const [g, p] = galbe(x);
      const l = Math.hypot(p, 1);
      return { x, z: cote * (demi - g), nx: p / l, nz: cote / l, flanc: true };
    }
    if (k === 3) {
      const t = ouverture - s / POUPE;
      return { x: arriere + POUPE * (1 - Math.cos(t)), z: POUPE * Math.sin(t), nx: -Math.cos(t), nz: Math.sin(t) };
    }
    const a = (k === 2 ? Math.PI / 2 : Math.PI + ouverture) + s / rayon;
    const [nx, nz] = [Math.cos(a), Math.sin(a)];
    return { x: cx + nx * rayon, z: (k === 2 ? dz : -dz) + nz * rayon, nx, nz };
  };

  const epaisseur = ({ x, nx, nz, flanc: plat }) => {
    if (plat) [nx, nz] = [0, 1];
    // Seuil : sur le flanc gauche, `nx` est un zéro légèrement négatif.
    const flanc = nx < -0.001 ? THREE.MathUtils.lerp(0.07, 0.024, lisser(Math.abs(nz), 0.1, 1)) : THREE.MathUtils.lerp(0.07, 0.044, lisser(Math.abs(nz), 0.1, 1));
    return nx < -0.001 ? flanc : THREE.MathUtils.lerp(0.024, flanc, lisser(x - essieu, 0.16, 0.7));
  };

  // Section : [part de l'épaisseur, retrait depuis la face, hauteur]. La face
  // porte une gorge qui reçoit les bandes de couleur.
  const SECTION = [
    [1, 0, 0.056], [1, 0, 0.222], [1, 0.003, 0.231], [1, 0.008, 0.235], [0, 0.013, 0.235], [0, 0.006, 0.232], [0, 0.0015, 0.225], [0, 0, 0.214],
    [0, 0, 0.184], [0, 0.001, 0.18], [0, 0.005, 0.177], [0, 0.006, 0.173], [0, 0.006, 0.16], [0, 0.006, 0.1585], [0, 0.006, 0.1545], [0, 0.006, 0.1295], [0, 0.006, 0.1255], [0, 0.006, 0.124], [0, 0.006, 0.111], [0, 0.005, 0.107], [0, 0.001, 0.104], [0, 0, 0.1],
    [0, 0, 0.076], [0, 0.003, 0.06], [0, 0.009, 0.049], [0, 0.015, 0.045], [1, 0.008, 0.045], [1, 0.003, 0.049], [1, 0, 0.056],
  ];
  // Hauteur réelle d'un point de la section donné à la hauteur `y`.
  const hausse = ({ x, nx, nz }, y) => {
    const f = REHAUSSE.avant * lisser(x, 0.44, 0.78) + (nx < 0 ? REHAUSSE.angles * lisser(Math.abs(nz), 0.16, 0.6) * (1 - lisser(Math.abs(nz), 0.62, 0.995)) : 0);
    return PIED + (y - PIED) * (1 + f);
  };
  // Milieux des faces, pour placer les pièces sans connaître les longueurs, et
  // distance le long du tour du point du flanc situé à l'abscisse `x`.
  const reperes = { avant: tronc / 2, droite: tronc + xp - mx, arriere: tronc + droit + arc + poupe, gauche: total - (xp - mx) };
  const auFlanc = (x, cote) => {
    if (x <= xp) return cote > 0 ? tronc + xp - x : total - (xp - x);
    const s = proue.find((q) => q[1] >= x)[0]; // sur l'arc, côté gauche
    return cote > 0 ? tronc - s : s;
  };
  // Point intérieur de la ceinture, à l'avant, pour la cote `z`.
  const interieur = (z) => {
    for (let i = 200; i < 400; i++) {
      const [, x, qz, nx, nz] = proue[i];
      const e = epaisseur({ x, nx, nz });
      if (qz - nz * e >= Math.abs(z)) return x - nx * e;
    }
    return xp;
  };
  // Cote de la face intérieure du flanc à l'abscisse `x`.
  const dedans = Array.from({ length: 201 }, (_, i) => {
    const q = situer(tronc + (droit * i) / 200);
    const e = epaisseur(q);
    return [q.x - q.nx * e, q.z - q.nz * e];
  });
  const interieurFlanc = (x) => {
    const i = Math.max(1, dedans.findIndex((q) => q[0] <= x));
    const [p, q] = [dedans[i - 1], dedans[i]];
    return p[1] + ((q[1] - p[1]) * (x - p[0])) / (q[0] - p[0]);
  };
  // Joints entre modules : devant la roue avant, derrière la dernière bande.
  const joints = [1, -1].flatMap((cote) => [auFlanc(0.795, cote), auFlanc(-0.53, cote)]);
  // Fentes moulées au fond de la gorge, entre les bandes de couleur.
  const fentes = [reperes.avant, ...[reperes.droite, reperes.gauche].flatMap((s) => [s - 0.21, s + 0.21])];
  const DEMI_FENTE = 0.05;
  const creuxJoint = (s) => Math.max(...joints.map((j) => 1 - lisser(Math.abs(s - j), 0.0018, 0.0038))) * 0.007;
  const creuxFente = (s, y) => {
    const d = Math.min(...fentes.map((f) => Math.abs(s - f)));
    return 0.011 * (1 - lisser(d, DEMI_FENTE - 0.004, DEMI_FENTE)) * (1 - lisser(Math.abs(y - 0.142), 0.0125, 0.0165));
  };
  const fins = [...joints.flatMap((j) => [0.0018, 0.0038, 0.005].flatMap((d) => [j - d, j + d])), ...fentes.flatMap((f) => [-1, 1].flatMap((k) => [0.006, 0.004, 0, -0.0015].map((d) => f + k * (DEMI_FENTE - d))))];
  let pas = [];
  let depart = 0;
  troncons.forEach((l, k) => {
    const n = [44, 30, 14, 6, 14, 30][k];
    for (let i = 0; i < n; i++) pas.push(depart + (l * i) / n);
    depart += l;
  });
  // Colonnes serrées autour des joints et des fentes, sans doublon proche.
  pas = [...pas.filter((s) => !fins.some((f) => Math.abs(f - s) < 0.004)), ...fins].sort((p, q) => p - q);
  pas.push(total);

  const maille = (stations, section, place) => {
    const pos = [];
    const uv = [];
    const idx = [];
    const m = section.length;
    // Texture répartie selon la longueur réelle de la section : grain régulier.
    const long = [0];
    for (let j = 1; j < m; j++) {
      const [p, q] = [section[j - 1], section[j]].map((c) => (c.length > 2 ? [c[0] ? 0.05 - c[1] : c[1], c[2]] : c));
      long.push(long[j - 1] + Math.hypot(p[0] - q[0], p[1] - q[1]));
    }
    // `place` peut décaler un point le long du tour (bouts en biais).
    stations.forEach((s, i) => {
      const droit = situer(s);
      section.forEach((p, j) => {
        const [retrait, y, decale = 0] = place(p, droit, i, s);
        const q = decale ? situer(s + decale) : droit;
        pos.push(q.x - q.nx * retrait, hausse(q, y), q.z - q.nz * retrait);
        uv.push(s / total, long[j] / long[m - 1]);
        if (i && j) {
          const c = i * m + j;
          idx.push(c - m - 1, c - 1, c - m, c - m, c - 1, c);
        }
      });
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  };

  const bande = maille(pas, SECTION, ([part, retrait, y], q, i, s) => [part ? epaisseur(q) - retrait - creuxJoint(s) * 0.5 : retrait + creuxJoint(s) + creuxFente(s, y), y > 0.23 ? y - creuxJoint(s) : y < 0.05 ? y + creuxJoint(s) : y]);
  // Le fond des joints et des fentes reçoit moins de ciel : assombri par sommet.
  const ombre = pas.flatMap((s) => SECTION.flatMap(([part, , y]) => {
    const v = 1 - 0.85 * (creuxJoint(s) / 0.007) - (part ? 0 : 0.6 * (creuxFente(s, y) / 0.011));
    return [v, v, v].map((t) => Math.max(0.1, t));
  }));
  bande.setAttribute("color", new THREE.Float32BufferAttribute(ombre, 3));
  // La première et la dernière colonne, le premier et le dernier rang sont au
  // même endroit : mêmes normales, sinon une arête se voit.
  const n = bande.attributes.normal;
  const m = SECTION.length;
  const egaliser = (a, b) => {
    const v = new THREE.Vector3().fromBufferAttribute(n, a).add(new THREE.Vector3().fromBufferAttribute(n, b)).normalize();
    for (const i of [a, b]) n.setXYZ(i, v.x, v.y, v.z);
  };
  for (let j = 0; j < m; j++) egaliser(j, (pas.length - 1) * m + j);
  for (let i = 0; i < pas.length; i++) egaliser(i * m, i * m + m - 1);

  // Bande de couleur posée dans la gorge : elle suit les angles.
  // `biais` : inclinaison des deux bouts, en mètres par mètre de hauteur.
  const insert = (debut, fin, biais = 0) => {
    const e = 0.004;
    const nb = Math.max(2, Math.ceil((fin - debut) / 0.06));
    const stations = [debut, debut + 0.001, debut + e];
    for (let i = 1; i < nb; i++) stations.push(debut + e + ((fin - debut - 2 * e) * i) / nb);
    stations.push(fin - e, fin - 0.001, fin);
    const rang = [[0.008, 0.169], [0.0035, 0.168], [0.0025, 0.164], [0.0025, 0.12], [0.0035, 0.116], [0.008, 0.115]];
    return maille(stations, rang, ([retrait, y], q, i) => [i === 0 || i === stations.length - 1 ? 0.008 : i === 1 || i === stations.length - 2 ? Math.max(retrait, 0.0035) : retrait, y, biais * (y - 0.142)]);
  };
  return { bande, insert, interieur, interieurFlanc, reperes, auFlanc, joints, situer, epaisseur, hausse };
}
