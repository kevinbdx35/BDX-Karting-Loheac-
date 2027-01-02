// Ceinture de protection d'un kart de location : une bande de plastique moulée
// qui fait le tour du kart. Sa face extérieure donne la largeur hors tout ; son
// épaisseur varie, et elle s'amincit au droit des roues arrière.

import * as THREE from "three";

const lisser = THREE.MathUtils.smoothstep;

// `avant`, `arriere` : x des faces extérieures ; `demi` : demi-largeur hors
// tout ; `rayon` : arrondi des angles ; `essieu` : x des roues arrière.
export function construireCeinture({ avant, arriere, demi, rayon, essieu }) {
  // Tour de la face extérieure : droites et quarts de cercle.
  const dx = (avant - arriere) / 2 - rayon;
  const dz = demi - rayon;
  const mx = (avant + arriere) / 2;
  const arc = (rayon * Math.PI) / 2;
  const troncons = [dz * 2, arc, dx * 2, arc, dz * 2, arc, dx * 2, arc];
  const total = troncons.reduce((s, l) => s + l, 0);

  // Point du tour à la distance `s`, et normale sortante. Départ : face avant,
  // côté gauche ; puis flanc droit, arrière, flanc gauche.
  const situer = (s) => {
    s = ((s % total) + total) % total;
    let k = 0;
    while (k < 7 && s > troncons[k]) s -= troncons[k++];
    const cote = Math.floor(k / 2);
    const a = cote * (Math.PI / 2) + (k % 2 ? s / rayon : 0);
    const nx = Math.cos(a);
    const nz = Math.sin(a);
    const sx = [1, -1, -1, 1][cote];
    const sz = [1, 1, -1, -1][cote];
    let cx = mx + sx * dx;
    let cz = sz * dz;
    if (k % 2 === 0) {
      cx = mx + [1, 1, -1, -1][cote] * dx;
      cz = [-1, 1, 1, -1][cote] * dz;
      cx += -nz * s;
      cz += nx * s;
    }
    return { x: cx + nx * rayon, z: cz + nz * rayon, nx, nz };
  };

  const epaisseur = ({ x, nx, nz }) => {
    const flanc = nx < 0 ? THREE.MathUtils.lerp(0.07, 0.024, lisser(Math.abs(nz), 0.1, 1)) : THREE.MathUtils.lerp(0.07, 0.044, lisser(Math.abs(nz), 0.1, 1));
    return nx < -0.001 ? flanc : THREE.MathUtils.lerp(0.024, flanc, lisser(x - essieu, 0.16, 0.7));
  };

  // Section : [part de l'épaisseur, retrait depuis la face, hauteur]. La face
  // porte une gorge qui reçoit les bandes de couleur.
  const SECTION = [
    [1, 0, 0.056], [1, 0, 0.222], [1, 0.003, 0.231], [1, 0.008, 0.235], [0, 0.013, 0.235], [0, 0.006, 0.232], [0, 0.0015, 0.225], [0, 0, 0.214],
    [0, 0, 0.184], [0, 0.001, 0.18], [0, 0.005, 0.177], [0, 0.006, 0.173], [0, 0.006, 0.111], [0, 0.005, 0.107], [0, 0.001, 0.104], [0, 0, 0.1],
    [0, 0, 0.076], [0, 0.003, 0.06], [0, 0.009, 0.049], [0, 0.015, 0.045], [1, 0.008, 0.045], [1, 0.003, 0.049], [1, 0, 0.056],
  ];
  const pas = [];
  let depart = 0;
  troncons.forEach((l, k) => {
    const n = k % 2 ? 14 : k % 4 === 0 ? 6 : 26;
    for (let i = 0; i < n; i++) pas.push(depart + (l * i) / n);
    depart += l;
  });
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
    stations.forEach((s, i) => {
      const q = situer(s);
      section.forEach((p, j) => {
        const [retrait, y] = place(p, q, i, j);
        pos.push(q.x - q.nx * retrait, y, q.z - q.nz * retrait);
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

  const bande = maille(pas, SECTION, ([part, retrait, y], q) => [part ? epaisseur(q) - retrait : retrait, y]);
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
  const insert = (debut, fin) => {
    const e = 0.004;
    const nb = Math.max(2, Math.ceil((fin - debut) / 0.06));
    const stations = [debut, debut + 0.001, debut + e];
    for (let i = 1; i < nb; i++) stations.push(debut + e + ((fin - debut - 2 * e) * i) / nb);
    stations.push(fin - e, fin - 0.001, fin);
    const rang = [[0.008, 0.169], [0.0035, 0.168], [0.0025, 0.164], [0.0025, 0.12], [0.0035, 0.116], [0.008, 0.115]];
    return maille(stations, rang, ([retrait, y], q, i) => [i === 0 || i === stations.length - 1 ? 0.008 : i === 1 || i === stations.length - 2 ? Math.max(retrait, 0.0035) : retrait, y]);
  };
  // Milieux des faces, pour placer les bandes sans connaître les longueurs.
  const reperes = { avant: dz, droite: dz * 2 + arc + dx, arriere: dz * 3 + arc * 2 + dx * 2, gauche: dz * 4 + arc * 3 + dx * 3 };
  return { bande, insert, reperes, situer, epaisseur };
}
