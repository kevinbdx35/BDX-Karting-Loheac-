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
  // Les deux bouts se resserrent en pointe : l'usure s'éteint au lieu d'être coupée net.
  const cible = mi ? lignes[0] : lignes[n >> 1];
  const cumul = a.map(() => 0);
  for (let i = 1; i < a.length; i++) cumul[i] = cumul[i - 1] + Math.hypot(...a[i].map((v, k) => v - a[i - 1][k]));
  const fondu = Math.min(0.05, cumul.at(-1) * 0.3);
  lignes = lignes.map((l) => l.map((p, i) => {
    const f = Math.min(1, Math.min(cumul[i], cumul.at(-1) - cumul[i]) / fondu);
    return p.map((v, k) => cible[i][k] + (v - cible[i][k]) * f);
  }));
  const long = [depart];
  for (let i = 1; i < a.length; i++) long.push(long[i - 1] + Math.hypot(...a[i].map((v, k) => v - a[i - 1][k])));
  return habiller(a.map((_, i) => lignes.map((l) => l[i])), (i, j) => [long[i] / 0.55, dansZone("arete", 0, mi ? 0.5 + j / n / 2 : j / n)[1]]);
}

// `placer(u, z, y)` donne le point du kart pour une section posée à `u`. `noires` :
// rangs des bandes, entre deux arêtes, faites de plastique noir.
function coque(profil, stations, placer, { sol, retourner = false, ouvert = false, noires = [], noirApres = null }) {
  const rangs = stations.map((u) => profil.map(([z, y]) => placer(u, z, y)));
  const bande = (k, r = rangs) => surface(r, [profil.aretes[k], profil.aretes[k + 1]], retourner);
  // `noirApres` : rang à partir duquel toute la coque est en plastique noir.
  const coupe = noirApres === null ? rangs.length - 1 : stations.indexOf(noirApres);
  const bandes = Array.from({ length: profil.aretes.length - 1 }, (_, k) => k);
  // Faces avant et arrière fermées jusqu'au bord inférieur.
  const plat = (rang) => rang.map(([x, , z]) => [x, sol, z]);
  const hauteur = (z) => {
    const k = Math.max(1, profil.findIndex(([q], i) => i && q >= z && profil[i - 1][0] < q));
    const [z0, y0] = profil[k - 1];
    const [z1, y1] = profil[k];
    return y0 + ((y1 - y0) * (z - z0)) / (z1 - z0 || 1);
  };
  const nez = surface([rangs.at(-1), plat(rangs.at(-1))], [0, profil.length - 1], retourner);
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
      ...bandes.filter((k) => !noires.includes(k)).map((k) => bande(k, rangs.slice(0, coupe + 1))),
      ...(ouvert ? [] : [surface([plat(rangs[0]), rangs[0]], [0, profil.length - 1], retourner)]),
      ...(noirApres === null ? [nez] : []),
    ]),
    sombre: noires.length ? mergeGeometries([...noires.map((k) => bande(k)), ...(noirApres === null ? [] : [nez, ...bandes.filter((k) => !noires.includes(k)).map((k) => bande(k, rangs.slice(coupe)))])]) : null,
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

// Face intérieure de la ceinture, que les coques viennent toucher : `limite(z)` en donne
// l'abscisse à l'avant, `flanc(x)` la cote sur les côtés.
export function construireCarrosserie(M, { limite, flanc }) {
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

  // Nez : tablier posé sur les tubes avant, devant les pédales et les roues. Il touche la
  // ceinture sur tout son arc et remonte vers elle sur les côtés ; sa partie centrale,
  // relevée, reçoit le carénage.
  {
    const sol = 0.15;
    const L = 0.625;
    const demi = [[0, 0.1, 0.07], [0.145, 0.095], [0.178, 0.074], [0.33, 0.046, 0.07], [0.48, 0.02, 0.06], [L, 0.01, 0.003], [L, 0]];
    const profil = section([...demi.slice(1).reverse().map(([z, ...q]) => [-z, ...q]), ...demi]);
    const u = [0, 0.004, 0.012, 0.03, 0.06, 0.15, 0.28, 0.42, 0.56, 0.7, 0.82, 0.92, 1];
    const haut = profil.slice(1, -1);
    const placer = (t, z, y) => {
      // Hauteur de la coque au bord arrière, puis au contact de la ceinture.
      const k = Math.max(1, haut.findIndex(([q]) => q >= z));
      const f = Math.min(1, (z - haut[k - 1][0]) / (haut[k][0] - haut[k - 1][0] || 1));
      const arriere = lerp(haut[k - 1][1], haut[k][1], f);
      const avant = 0.097 + 0.004 * smoothstep(Math.abs(z), 0.3, 0.6);
      const h = (1 + (avant / arriere - 1) * t ** lerp(1.6, 1, smoothstep(Math.abs(z), 0.3, 0.45))) * (1 - 0.07 * bord(t / 0.05, 2));
      const x0 = 0.767 + 0.02 * Math.min(1, (z / 0.32) ** 2) + 0.01 * smoothstep(Math.abs(z), 0.5, L);
      return [lerp(x0, limite(z) + 0.003, t), sol + y * h, z];
    };
    const nez = coque(profil, u, placer, { sol, ouvert: true });
    orange.push(nez.geometrie);
    visser(nez, [0.24, -0.243], [0.24, 0.243], [0.4, -0.53], [0.4, 0.53]);
    // Le film commence après le bord retourné : plus raide, il percerait le carénage posé dessus.
    decor.push(nez.film(0.055, 0.985, -L + 0.012, L - 0.012, (i, j) => dansZone("nez", 1 - (j * (2 * L - 0.024) + 0.012) / (2 * L), i)));
    // Bord avant, qui frotte contre la ceinture, et les deux arêtes centrales.
    for (const [z0, z1] of [[-0.58, -0.19], [-0.135, 0.135], [0.19, 0.58]]) {
      const zs = Array.from({ length: 13 }, (_, i) => lerp(z0, z1, i / 12));
      decor.push(ruban([0.99, 0.95, 0.9, 0.84].map((u) => zs.map((z) => nez.sur(u, z, 0.0012))), { depart: z0 + 1 }));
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

  // Pontons : panneaux presque plats, du caisson noir côté pilote jusqu'à la ceinture, qu'ils
  // rejoignent par un pli relevé. L'avant se creuse autour de la roue, hors de son
  // débattement, et file le long de la ceinture en une joue de plastique noir. À droite, l'arrière se resserre pour laisser la place au
  // moteur ; à gauche, il reste plein jusqu'à la roue.
  for (const cote of [-1, 1]) {
    const sol = 0.072;
    const W = 0.285;
    const profil = section([[-W, 0], [-W + 0.004, 0.1], [-W + 0.012, 0.122, 0.014], [-0.15, 0.13, 0.09], [-0.052, 0.129], [-0.03, 0.146], [0, 0.149]]);
    const u = [0, 0.003, 0.01, 0.024, 0.045, 0.07, 0.12, 0.17, 0.21, 0.25, 0.29, 0.33, 0.39, 0.46, 0.54, 0.62, 0.68, 0.72, 0.76, 0.8, 0.84, 0.87, 0.9, 0.93, 0.955, 0.975, 0.99, 1];
    // Creux de l'avant : cercle centré sur l'axe de pivot de la roue.
    const creux = (z) => 0.6 - Math.sqrt(0.207 ** 2 - Math.min(0.2, Math.max(0, z - 0.445)) ** 2);
    const serre = cote > 0 ? 0.47 : 0.84;
    const placer = (t, z, y) => {
      const h = (1 - 0.16 * (1 - bord((t - 0.86) / 0.14))) * bord((0.07 - t) / 0.07, 3.4);
      const l = (1 - 0.36 * smoothstep(t, 0.66, 1)) * (1 - (1 - serre) * (1 - smoothstep(t, 0.15, 0.44)));
      const travers = (x) => lerp(flanc(x) + 0.0015, 0.642 - W * l, -z / W);
      const droit = lerp(-0.285, 0.39, t);
      const x = droit + (creux(travers(droit)) - 0.39) * smoothstep(t, 0.7, 1);
      // Du bord intérieur, libre, au flanc de la ceinture.
      return [x, sol + y * h, cote * travers(x)];
    };
    const ponton = coque(profil, u, placer, { sol, retourner: cote < 0, noires: [0], noirApres: 0.84 });
    orange.push(ponton.geometrie);
    noir.push(ponton.sombre);
    // Décor, de l'arrière vers l'avant : le mot se lit depuis l'extérieur.
    const nom = cote > 0 ? "pontonD" : "pontonG";
    decor.push(ponton.film(0.3, 0.84, -0.272, -0.07, (i, j) => dansZone(nom, cote > 0 ? i : 1 - i, j)));
    decor.push(ponton.usure(0.04, 0.83, -0.03, 0.007, cote), ponton.usure(0.06, 0.83, -0.27, 0.007, 0.8 + cote));
    visser(ponton, [0.2, -0.12], [0.8, -0.16], [0.14, -0.078], [0.78, -0.078]);
  }

  return [
    new THREE.Mesh(reunirCoques(orange), M.coque),
    new THREE.Mesh(reunir(noir), M.plastique),
    new THREE.Mesh(reunir(acier), M.acier),
    new THREE.Mesh(mergeGeometries(decor.map((g) => (g.index ? g.toNonIndexed() : g))), M.decor),
  ];
}
