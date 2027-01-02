// Carrosserie du kart : nez et pontons. Coques en plastique injecté, avec des
// arêtes franches, tenues par des vis, décorées de films adhésifs et usées là où
// l'on frotte : arêtes, bord du nez, tour des vis. Comme sur les karts de location,
// elles remplissent l'espace entre le châssis et la ceinture. Formes génériques,
// sans modèle précis.
//
// Repère du kart : x vers l'avant, y vers le haut, z vers la droite.

import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { ZONES } from "../render/grain.js";
import { reunir, tourner } from "./outils.js";

const { lerp, smoothstep } = THREE.MathUtils;
// Quart d'ellipse un peu carré : 1 tant que `t` est négatif, 0 quand t = 1.
const bord = (t, p = 2.6) => Math.pow(1 - Math.pow(Math.min(1, Math.max(0, t)), p), 1 / p);

// Section ouverte [z, y, rayon] : les sommets sans rayon restent vifs, leurs
// rangs sont dans `aretes`.
function section(points) {
  const s = [];
  s.aretes = [];
  points.forEach(([x, y, r], i) => {
    if (!r) {
      s.aretes.push(s.length);
      return s.push([x, y]);
    }
    const vers = ([u, v]) => {
      const l = Math.hypot(u - x, v - y);
      return [x + ((u - x) * r) / l, y + ((v - y) * r) / l];
    };
    const a = vers(points[i - 1]);
    const b = vers(points[i + 1]);
    for (let k = 0; k <= 6; k++) {
      const t = k / 6;
      s.push([0, 1].map((e) => (1 - t) * (1 - t) * a[e] + 2 * t * (1 - t) * [x, y][e] + t * t * b[e]));
    }
  });
  return s;
}

// Grille de points réunie en surface, lisse entre deux arêtes vives.
// `retourner` inverse le sens des faces.
export function surface(rangs, aretes, retourner) {
  const bandes = [];
  for (let k = 1; k < aretes.length; k++) {
    const m = aretes[k] - aretes[k - 1] + 1;
    const idx = [];
    for (let i = 1; i < rangs.length; i++) {
      for (let j = 1; j < m; j++) {
        const c = i * m + j;
        const [a, b] = retourner ? [c - 1, c - m] : [c - m, c - 1];
        idx.push(c - m - 1, a, b, b, a, c);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(rangs.flatMap((r) => r.slice(aretes[k - 1], aretes[k] + 1)).flat(), 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    bandes.push(g);
  }
  return mergeGeometries(bandes);
}

// Coordonnées de texture d'une zone de la toile des autocollants (voir ZONES) :
// `i` et `j` vont de 0 à 1, de gauche à droite et de haut en bas.
export function dansZone(nom, i, j) {
  const [x, y, l, h] = ZONES[nom];
  return [(x + 1 + i * (l - 2)) / 1024, 1 - (y + 1 + j * (h - 2)) / 1024];
}
// Habille une nappe de points : `rangs[i][j]` reçoit les coordonnées `uv(i, j)`. Un
// film se voit toujours d'en haut : ses faces sont tournées de ce côté.
export function habiller(rangs, uv) {
  const aretes = [0, rangs[0].length - 1];
  let g = surface(rangs, aretes, false);
  if (g.attributes.normal.array.reduce((s, v, i) => (i % 3 === 1 ? s + v : s), 0) < 0) g = surface(rangs, aretes, true);
  g.setAttribute("uv", new THREE.Float32BufferAttribute(rangs.flatMap((r, i) => r.flatMap((_, j) => uv(i, j))), 2));
  return g;
}
// Ruban d'usure tendu sur des lignes de points parallèles. `mi` : la première est une
// arête libre, l'usure y commence à son plus fort.
export function ruban(lignes, { mi = false, depart = 0 } = {}) {
  const a = lignes[0];
  const n = lignes.length - 1;
  const long = [depart];
  for (let i = 1; i < a.length; i++) long.push(long[i - 1] + Math.hypot(...a[i].map((v, k) => v - a[i - 1][k])));
  return habiller(a.map((_, i) => lignes.map((l) => l[i])), (i, j) => [long[i] / 0.55, dansZone("arete", 0, mi ? 0.5 + j / n / 2 : j / n)[1]]);
}

// `placer(u, z, y)` donne le point du kart pour une section posée à `u`. `noires` :
// rangs des bandes, entre deux arêtes, faites de plastique noir.
function coque(profil, stations, placer, { sol, retourner = false, ouvert = false, noires = [] }) {
  const rangs = stations.map((u) => profil.map(([z, y]) => placer(u, z, y)));
  const bande = (k) => surface(rangs, [profil.aretes[k], profil.aretes[k + 1]], retourner);
  const bandes = Array.from({ length: profil.aretes.length - 1 }, (_, k) => k);
  // Faces avant et arrière fermées jusqu'au bord inférieur.
  const plat = (rang) => rang.map(([x, , z]) => [x, sol, z]);
  const hauteur = (z) => {
    const k = Math.max(1, profil.findIndex(([q], i) => i && q >= z && profil[i - 1][0] < q));
    const [z0, y0] = profil[k - 1];
    const [z1, y1] = profil[k];
    return y0 + ((y1 - y0) * (z - z0)) / (z1 - z0 || 1);
  };
  // Point de la coque soulevé de `h` selon la normale.
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  const normale = (u, z) => {
    a.set(...placer(u, z, hauteur(z)));
    b.set(...placer(u + 0.01, z, hauteur(z))).sub(a);
    c.set(...placer(u, z + 0.003, hauteur(z + 0.003))).sub(a).cross(b).normalize();
    return c.y < 0 ? c.negate() : c;
  };
  const sur = (u, z, h) => {
    const n = normale(u, z);
    return [a.x + n.x * h, a.y + n.y * h, a.z + n.z * h];
  };
  return {
    sur,
    geometrie: mergeGeometries([
      ...bandes.filter((k) => !noires.includes(k)).map(bande),
      ...(ouvert ? [] : [surface([plat(rangs[0]), rangs[0]], [0, profil.length - 1], retourner)]),
      surface([rangs.at(-1), plat(rangs.at(-1))], [0, profil.length - 1], retourner),
    ]),
    sombre: noires.length ? mergeGeometries(noires.map(bande)) : null,
    // Film qui épouse la coque, entre u0 et u1, z0 et z1 : il suit ses plis.
    // `uv(i, j)` : part parcourue de u0 à u1, et de z0 à z1.
    film(u0, u1, z0, z1, uv, h = 0.0007) {
      const zs = [z0, ...profil.map(([z]) => z).filter((z, i, t) => z > z0 + 0.002 && z < z1 - 0.002 && (!i || z - t[i - 1] > 1e-4)), z1];
      const us = [u0, ...stations.filter((u) => u > u0 + 0.004 && u < u1 - 0.004), u1];
      return habiller(us.map((u) => zs.map((z) => sur(u, z, h))), (i, j) => uv((us[i] - u0) / (u1 - u0), (zs[j] - z0) / (z1 - z0)));
    },
    // Ruban d'usure le long du pli situé à `z`, de u0 à u1.
    usure(u0, u1, z, large, depart = 0) {
      const us = [u0, ...stations.filter((u) => u > u0 && u < u1), u1];
      return ruban([-large, 0, large].map((d) => us.map((u) => sur(u, z + d, 0.0012))), { depart });
    },
    // Vis à rondelle posée sur la coque, et son auréole.
    vis(u, z, zone) {
      const n = normale(u, z).clone();
      const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), n);
      const poser = (g, h) => g.applyQuaternion(q).translate(a.x + n.x * h, a.y + n.y * h, a.z + n.z * h);
      const [cx, cy, cw, ch] = ZONES[zone];
      const aureole = new THREE.PlaneGeometry(0.056, 0.056);
      const t = aureole.attributes.uv;
      for (let i = 0; i < 4; i++) t.setXY(i, (cx + t.getX(i) * cw) / 1024, 1 - (cy + (1 - t.getY(i)) * ch) / 1024);
      return {
        rondelle: poser(tourner([[0.0115, -0.002], [0.0115, 0.0012], [0.0098, 0.0024], [0.0055, 0.0024]], 22), 0),
        tete: poser(tourner([[0.0068, 0.0015], [0.0068, 0.0032], [0.0058, 0.0052], [0.0034, 0.006], [0.0034, 0.0036], [0, 0.0036]], 18), 0),
        aureole: poser(aureole, 0.0014),
      };
    },
  };
}

// Coques réunies, avec des coordonnées de texture en mètres. Chaque triangle est
// projeté selon l'axe dont il est le plus proche : les raccords tombent sur les
// arêtes et l'étirement reste faible (seule la tranche du carénage dépasse 1,8). `pente` : coque inclinée qui descend
// vers l'avant (carénage), suivie dans sa longueur sans raccord.
export function reunirCoques(liste, { pente = false } = {}) {
  const g = reunir(liste);
  const p = g.attributes.position;
  const uv = [];
  const [a, b, c] = [0, 0, 0].map(() => new THREE.Vector3());
  for (let t = 0; t < p.count; t += 3) {
    [a, b, c].forEach((v, k) => v.fromBufferAttribute(p, t + k));
    const n = b.clone().sub(a).cross(c.clone().sub(a));
    const [nx, ny, nz] = n.toArray().map(Math.abs);
    for (const { x, y, z } of [a, b, c]) {
      if (nz > nx && nz > ny) uv.push(x, y + 0.37);
      else if (pente) uv.push(z + 0.61, x - y);
      else if (ny >= nx) uv.push(x, z);
      else uv.push(z + 0.23, y + 0.71);
    }
  }
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  return g;
}

// `limite` : x à ne pas dépasser vers l'avant (face intérieure de la ceinture).
export function construireCarrosserie(M, { limite }) {
  const orange = [];
  const noir = [];
  const acier = [];
  const decor = [];
  const visser = (piece, ...lieux) => {
    lieux.forEach(([u, z], i) => {
      const v = piece.vis(u, z, i % 2 ? "vis2" : "vis");
      noir.push(v.rondelle);
      acier.push(v.tete);
      decor.push(v.aureole);
    });
  };

  // Nez : tablier posé sur les tubes avant, devant les pédales et les roues. Partie
  // centrale relevée qui reçoit le carénage, deux ailes basses jusqu'à la ceinture.
  {
    const sol = 0.15;
    const x0 = 0.787;
    const x1 = limite - 0.032; // les platines de la ceinture passent devant
    const L = 0.505;
    const profil = section([[-L, 0], [-L, 0.04, 0.02], [-0.3, 0.066, 0.06], [-0.178, 0.078], [-0.145, 0.108], [0, 0.113, 0.07], [0.145, 0.108], [0.178, 0.078], [0.3, 0.066, 0.06], [L, 0.04, 0.02], [L, 0]]);
    const u = [0, 0.004, 0.012, 0.03, 0.06, 0.15, 0.28, 0.42, 0.55, 0.64, 0.72, 0.79, 0.85, 0.9, 0.94, 0.97, 0.99, 1];
    const placer = (t, z, y) => {
      const h = (1 - 0.3 * t * t) * bord((t - 0.72) / 0.28) * (1 - 0.07 * bord(t / 0.05, 2));
      // Le bord avant suit l'arrondi de la ceinture.
      const coin = 0.058 * THREE.MathUtils.smoothstep(Math.abs(z), 0.34, 0.56) * t;
      return [lerp(x0, x1, t) + 0.02 * Math.max(0, 1 - (z / 0.32) ** 2) * (t - 1) - coin, sol + y * h, z * (1 - 0.02 * t ** 2)];
    };
    const nez = coque(profil, u, placer, { sol, ouvert: true });
    orange.push(nez.geometrie);
    visser(nez, [0.24, -0.243], [0.24, 0.243], [0.3, -0.44], [0.3, 0.44]);
    // Le film commence après le bord retourné : plus raide, il percerait le carénage posé dessus.
    decor.push(nez.film(0.055, 0.965, -L + 0.012, L - 0.012, (i, j) => dansZone("nez", 1 - (j * (2 * L - 0.024) + 0.012) / (2 * L), i)));
    // Bord avant, qui frotte contre la ceinture, et les deux arêtes centrales.
    for (const [z0, z1] of [[-0.48, -0.19], [-0.135, 0.135], [0.19, 0.48]]) {
      const zs = Array.from({ length: 13 }, (_, i) => lerp(z0, z1, i / 12));
      decor.push(ruban([0.995, 0.965, 0.92, 0.86].map((u) => zs.map((z) => nez.sur(u, z, 0.0012))), { depart: z0 + 1 }));
    }
    for (const c of [-1, 1]) decor.push(nez.usure(0.03, 0.95, c * 0.145, 0.011, 0.3 + c * 0.2));
    // Arrière ouvert : bord retourné, et le fond sombre de la coque en retrait.
    const rang = profil.map(([z, y]) => placer(0, z, y));
    const bordure = rang.map(([x, y, z]) => [x, Math.max(sol, y - 0.006), z * 0.985]);
    const retrait = bordure.map(([x, y, z]) => [x + 0.022, y, z]);
    const bouts = [0, rang.length - 1];
    orange.push(surface([bordure, rang], bouts), surface([retrait, bordure], bouts));
    noir.push(surface([retrait.map(([x, , z]) => [x, sol, z]), retrait], bouts));
  }

  // Pontons : caisson noir côté pilote, capot bombé vers l'intérieur qui retombe contre
  // la ceinture. À droite, l'arrière se resserre pour laisser la place au moteur ; à
  // gauche, il reste plein jusqu'à la roue.
  for (const cote of [-1, 1]) {
    const sol = 0.072;
    const W = 0.285;
    const profil = section([[-W, 0], [-W + 0.004, 0.105], [-W + 0.01, 0.134, 0.016], [-0.225, 0.172, 0.036], [-0.07, 0.15], [-0.046, 0.13], [0, 0.117, 0.016], [0, 0]]);
    const u = [0, 0.003, 0.01, 0.024, 0.045, 0.08, 0.12, 0.155, 0.18, 0.205, 0.23, 0.255, 0.28, 0.305, 0.33, 0.36, 0.42, 0.52, 0.62, 0.67, 0.7, 0.73, 0.76, 0.79, 0.82, 0.85, 0.88, 0.91, 0.94, 0.965, 0.985, 0.995, 1];
    const serre = cote > 0 ? 0.47 : 0.84;
    const placer = (t, z, y) => {
      const h = (1 - 0.24 * smoothstep(t, 0.5, 1)) * bord((t - 0.82) / 0.18) * bord((0.07 - t) / 0.07, 3.4);
      const l = (1 - 0.42 * smoothstep(t, 0.66, 1)) * (1 - (1 - serre) * (1 - smoothstep(t, 0.15, 0.44)));
      return [lerp(-0.285, 0.405, t), sol + y * h, cote * (0.642 + z * l)];
    };
    const ponton = coque(profil, u, placer, { sol, retourner: cote < 0, noires: [0] });
    orange.push(ponton.geometrie);
    noir.push(ponton.sombre);
    // Décor, de l'arrière vers l'avant : le mot se lit depuis l'extérieur.
    const nom = cote > 0 ? "pontonD" : "pontonG";
    decor.push(ponton.film(0.3, 0.9, -0.262, -0.073, (i, j) => dansZone(nom, cote > 0 ? i : 1 - i, j)));
    decor.push(ponton.usure(0.04, 0.97, -0.07, 0.01, cote), ponton.usure(0.04, 0.96, -0.046, 0.007, 0.4 + cote), ponton.usure(0.06, 0.95, -0.006, 0.006, 0.8 + cote));
    visser(ponton, [0.2, -0.12], [0.86, -0.13], [0.42, -0.025], [0.7, -0.025]);
  }

  return [
    new THREE.Mesh(reunirCoques(orange), M.coque),
    new THREE.Mesh(reunir(noir), M.plastique),
    new THREE.Mesh(reunir(acier), M.acier),
    new THREE.Mesh(mergeGeometries(decor.map((g) => (g.index ? g.toNonIndexed() : g))), M.decor),
  ];
}
