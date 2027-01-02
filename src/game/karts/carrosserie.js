// Carrosserie du kart : nez et pontons. Coques en plastique injecté, avec des
// arêtes franches, tenues par des vis. Formes génériques, sans modèle précis.
//
// Repère du kart : x vers l'avant, y vers le haut, z vers la droite.

import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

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

// `placer(u, z, y)` donne le point du kart pour une section posée à `u`.
function coque(profil, stations, placer, { sol, retourner = false, ouvert = false }) {
  const rangs = stations.map((u) => profil.map(([z, y]) => placer(u, z, y)));
  // Faces avant et arrière fermées jusqu'au bord inférieur.
  const plat = (rang) => rang.map(([x, , z]) => [x, sol, z]);
  const hauteur = (z) => {
    const k = Math.max(1, profil.findIndex(([q], i) => i && q >= z && profil[i - 1][0] < q));
    const [z0, y0] = profil[k - 1];
    const [z1, y1] = profil[k];
    return y0 + ((y1 - y0) * (z - z0)) / (z1 - z0 || 1);
  };
  return {
    geometrie: mergeGeometries([
      surface(rangs, profil.aretes, retourner),
      ...(ouvert ? [] : [surface([plat(rangs[0]), rangs[0]], [0, profil.length - 1], retourner)]),
      surface([rangs.at(-1), plat(rangs.at(-1))], [0, profil.length - 1], retourner),
    ]),
    // Autocollant qui épouse la coque, entre u0 et u1, z0 et z1.
    plaque(u0, u1, z0, z1) {
      const lignes = [];
      for (let i = 0; i <= 14; i++) {
        const ligne = [];
        for (let j = 0; j <= 6; j++) {
          const z = lerp(z0, z1, j / 6);
          const p = placer(lerp(u0, u1, i / 14), z, hauteur(z));
          ligne.push([p[0], p[1] + 0.0012, p[2]]);
        }
        lignes.push(ligne);
      }
      return surface(lignes, [0, 6], retourner);
    },
    // Vis à rondelle posée sur la coque.
    vis(u, z) {
      const a = new THREE.Vector3(...placer(u, z, hauteur(z)));
      const b = new THREE.Vector3(...placer(u + 0.02, z, hauteur(z))).sub(a);
      const c = new THREE.Vector3(...placer(u, z + 0.004, hauteur(z + 0.004))).sub(a);
      const n = c.cross(b).normalize();
      if (n.y < 0) n.negate();
      const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), n);
      const rond = (r, e, h, pans) => new THREE.CylinderGeometry(r * 0.86, r, e, pans).translate(0, h, 0).applyQuaternion(q).translate(a.x, a.y, a.z);
      return { rondelle: rond(0.0115, 0.003, 0.0012, 20), tete: rond(0.007, 0.0045, 0.0045, 16) };
    },
  };
}

const sansUv = (g) => {
  const n = g.index ? g.toNonIndexed() : g;
  n.deleteAttribute("uv");
  return n;
};
const reunir = (liste) => mergeGeometries(liste.map(sansUv));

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
  const blanc = [];
  const noir = [];
  const acier = [];
  const visser = (piece, ...lieux) => {
    for (const [u, z] of lieux) {
      const v = piece.vis(u, z);
      noir.push(v.rondelle);
      acier.push(v.tete);
    }
  };

  // Nez : capot posé sur les tubes avant, devant les pédales. Partie centrale
  // relevée, deux épaules basses séparées par une arête.
  {
    const sol = 0.15;
    const x0 = 0.787;
    const x1 = limite - 0.014;
    const profil = section([[-0.32, 0], [-0.32, 0.066, 0.024], [-0.178, 0.082], [-0.145, 0.108], [0, 0.113, 0.07], [0.145, 0.108], [0.178, 0.082], [0.32, 0.066, 0.024], [0.32, 0]]);
    const u = [0, 0.004, 0.012, 0.03, 0.06, 0.15, 0.28, 0.42, 0.55, 0.64, 0.72, 0.79, 0.85, 0.9, 0.94, 0.97, 0.99, 1];
    const placer = (t, z, y) => {
      const h = (1 - 0.34 * t * t) * bord((t - 0.6) / 0.4) * (1 - 0.07 * bord(t / 0.05, 2));
      return [lerp(x0, x1, t) + 0.02 * (1 - (z / 0.32) ** 2) * (t - 1), sol + y * h, z * (1 - 0.3 * t ** 1.8)];
    };
    const nez = coque(profil, u, placer, { sol, ouvert: true });
    orange.push(nez.geometrie);
    visser(nez, [0.22, -0.238], [0.22, 0.238]);
    // Arrière ouvert : bord retourné, et le fond sombre de la coque en retrait.
    const rang = profil.map(([z, y]) => placer(0, z, y));
    const bordure = rang.map(([x, y, z]) => [x, Math.max(sol, y - 0.006), z * 0.978]);
    const retrait = bordure.map(([x, y, z]) => [x + 0.022, y, z]);
    const bouts = [0, rang.length - 1];
    orange.push(surface([bordure, rang], bouts), surface([retrait, bordure], bouts));
    noir.push(surface([retrait.map(([x, , z]) => [x, sol, z]), retrait], bouts));
  }

  // Pontons : méplat incliné, arête vive, flanc droit contre la ceinture. Ils
  // se resserrent à l'arrière pour laisser la place au moteur.
  for (const cote of [-1, 1]) {
    const sol = 0.072;
    const profil = section([[-0.225, 0], [-0.225, 0.098, 0.018], [-0.178, 0.138], [-0.062, 0.132], [-0.042, 0.114], [0, 0.106, 0.018], [0, 0]]);
    const u = [0, 0.003, 0.01, 0.024, 0.045, 0.08, 0.13, 0.155, 0.18, 0.205, 0.23, 0.255, 0.28, 0.305, 0.33, 0.36, 0.42, 0.52, 0.62, 0.67, 0.7, 0.73, 0.76, 0.79, 0.82, 0.85, 0.88, 0.92, 0.95, 0.975, 0.99, 1];
    const placer = (t, z, y) => {
      const h = (1 - 0.3 * smoothstep(t, 0.45, 1)) * bord((t - 0.84) / 0.16) * bord((0.08 - t) / 0.08, 3.4);
      const l = (1 - 0.34 * smoothstep(t, 0.66, 1)) * (1 - 0.32 * (1 - smoothstep(t, 0.14, 0.36)));
      return [lerp(-0.285, 0.405, t), sol + y * h, cote * (0.642 + z * l)];
    };
    const ponton = coque(profil, u, placer, { sol, retourner: cote < 0 });
    orange.push(ponton.geometrie);
    blanc.push(ponton.plaque(0.37, 0.7, -0.165, -0.075));
    visser(ponton, [0.28, -0.12], [0.78, -0.12]);
  }

  return [new THREE.Mesh(reunirCoques(orange), M.coque), ...[[blanc, M.casque], [noir, M.plastique], [acier, M.acier]].map(([liste, mat]) => new THREE.Mesh(reunir(liste), mat))];
}
