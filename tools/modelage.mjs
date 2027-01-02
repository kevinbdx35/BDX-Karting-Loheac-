// Outils de modelage du pilote, utilisés hors du jeu par modeler-pilote.mjs.
//
// Un corps est décrit par un champ de distance : des volumes arrondis (os,
// muscles) fondus les uns dans les autres, sous une même peau. Le champ est
// converti en maillage régulier, puis habillé d'empiècements et de coutures.

import * as THREE from "three";

// Segment arrondi [a, b, rayon a, rayon b] : distance au point (x, y, z).
export const os = (a, b, ra, rb = ra) => {
  const [ax, ay, az] = a;
  const [ux, uy, uz] = [b[0] - ax, b[1] - ay, b[2] - az];
  const inv = 1 / (ux * ux + uy * uy + uz * uz || 1);
  return (x, y, z) => {
    const px = x - ax;
    const py = y - ay;
    const pz = z - az;
    const t = Math.min(1, Math.max(0, (px * ux + py * uy + pz * uz) * inv));
    return Math.sqrt((px - ux * t) ** 2 + (py - uy * t) ** 2 + (pz - uz * t) ** 2) - (ra + (rb - ra) * t);
  };
};
// Union douce sur une épaisseur k.
export const fondre = (a, b, k) => {
  const h = Math.max(0, k - Math.abs(a - b)) / k;
  return Math.min(a, b) - h * h * k * 0.25;
};
export const union = (formes, k) => (x, y, z) => {
  let d = 1;
  for (const f of formes) d = fondre(d, f(x, y, z), k);
  return d;
};

export function outils(champ) {
  const n3 = new THREE.Vector3();
  const normale = (p, cible = n3, e = 0.0005) => {
    const { x, y, z } = p;
    return cible.set(champ(x + e, y, z) - champ(x - e, y, z), champ(x, y + e, z) - champ(x, y - e, z), champ(x, y, z + e) - champ(x, y, z - e)).normalize();
  };
  // Amène un point à la distance `e` de la surface.
  const plaquer = (p, e = 0, tours = 6) => {
    for (let k = 0; k < tours; k++) p.addScaledVector(normale(p), e - champ(p.x, p.y, p.z));
    return p;
  };

  // Un sommet par cellule traversée, une facette par arête traversée. Les
  // sommets sont ensuite répartis régulièrement sans quitter la surface.
  // `symetrie` : ne garde que z >= 0, avec des sommets exactement sur z = 0.
  const mailler = ({ min, max, pas, tours = 6, symetrie = false }) => {
    const m0 = [...min];
    if (symetrie) m0[2] = -1.5 * pas;
    const n = m0.map((m, k) => Math.ceil((max[k] - m) / pas) + 1);
    const [nx, ny, nz] = n;
    const id = (i, j, k) => i + nx * (j + ny * k);
    const v = new Float32Array(nx * ny * nz);
    for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) v[id(i, j, k)] = champ(m0[0] + i * pas, m0[1] + j * pas, m0[2] + k * pas);
    const sommet = new Int32Array(nx * ny * nz).fill(-1);
    const sommets = [];
    const milieu = [];
    for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
      const c = [];
      for (let q = 0; q < 8; q++) c.push(v[id(i + (q & 1), j + ((q >> 1) & 1), k + (q >> 2))]);
      const s = new THREE.Vector3();
      let m = 0;
      for (let a = 0; a < 8; a++) for (const bit of [1, 2, 4]) {
        const b = a | bit;
        if (a & bit || c[a] < 0 === c[b] < 0) continue;
        const t = c[a] / (c[a] - c[b]);
        s.x += (a & 1) + (bit === 1 ? t : 0);
        s.y += ((a >> 1) & 1) + (bit === 2 ? t : 0);
        s.z += (a >> 2) + (bit === 4 ? t : 0);
        m++;
      }
      if (!m) continue;
      s.multiplyScalar(1 / m).add(new THREE.Vector3(i, j, k)).multiplyScalar(pas);
      s.x += m0[0]; s.y += m0[1]; s.z += m0[2];
      const surPlan = symetrie && k === 1;
      if (surPlan) s.z = 0;
      sommet[id(i, j, k)] = sommets.length;
      sommets.push(s);
      milieu.push(surPlan);
    }
    let triangles = [];
    const d = [1, nx, nx * ny];
    for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
      const o = id(i, j, k);
      for (let axe = 0; axe < 3; axe++) {
        const dedans = v[o] < 0;
        if (dedans === v[o + d[axe]] < 0) continue;
        const u = d[(axe + 1) % 3];
        const w = d[(axe + 2) % 3];
        const q = [sommet[o], sommet[o - u], sommet[o - u - w], sommet[o - w]];
        if (!dedans) q.reverse();
        // Diagonale la plus courte : moins de facettes étirées.
        const court = sommets[q[0]].distanceTo(sommets[q[2]]) < sommets[q[1]].distanceTo(sommets[q[3]]);
        if (court) triangles.push([q[0], q[1], q[2]], [q[0], q[2], q[3]]);
        else triangles.push([q[1], q[2], q[3]], [q[1], q[3], q[0]]);
      }
    }
    const voisins = sommets.map(() => new Set());
    for (const [a, b, c] of triangles) { voisins[a].add(b).add(c); voisins[b].add(a).add(c); voisins[c].add(a).add(b); }
    const moy = new THREE.Vector3();
    for (let t = 0; t <= tours; t++) {
      const suite = sommets.map((p, i) => {
        const q = p.clone();
        // Hors de la zone maillée, un sommet n'a pas de voisin.
        if (t < tours && voisins[i].size) {
          moy.set(0, 0, 0);
          for (const j of voisins[i]) moy.add(sommets[j]);
          moy.multiplyScalar(1 / voisins[i].size).sub(p);
          const nn = normale(p);
          q.addScaledVector(moy.addScaledVector(nn, -moy.dot(nn)), 0.5);
        }
        plaquer(q, 0, t < tours ? 1 : 5);
        if (milieu[i]) q.z = 0;
        return q;
      });
      suite.forEach((q, i) => sommets[i].copy(q));
    }
    if (symetrie) triangles = triangles.filter((t) => t.every((i) => sommets[i].z >= 0));
    // Seuls les sommets employés sont rendus.
    const neuf = new Map();
    triangles = triangles.map((t) => t.map((i) => {
      if (!neuf.has(i)) neuf.set(i, neuf.size);
      return neuf.get(i);
    }));
    return { sommets: [...neuf.keys()].map((i) => sommets[i]), triangles };
  };

  // Ombre propre : ce que les volumes voisins cachent du ciel, de 0 à 1.
  const ombrage = (p, n, { portee = 0.02, force = 1, obstacle = champ } = {}) => {
    let o = 0;
    let poids = 0;
    for (let k = 1; k <= 5; k++) {
      const h = (portee * k) / 5;
      const w = 1 / k;
      o += w * Math.max(0, 1 - Math.max(0, obstacle(p.x + n.x * h, p.y + n.y * h, p.z + n.z * h)) / h);
      poids += w;
    }
    return 1 - Math.min(1, (force * o) / poids);
  };
  return { champ, normale, plaquer, mailler, ombrage };
}

// Renumérote les sommets de proche en proche, puis range les triangles dans cet
// ordre : chaque indice est alors voisin du plus grand déjà vu, et s'écrit le
// plus souvent sur un octet. `groupes` : listes de triangles à garder à la suite.
// Rend l'ordre des sommets (nouveau vers ancien) et les indices en octets.
export function ranger(groupes, n) {
  const voisins = Array.from({ length: n }, () => []);
  for (const t of groupes.flat()) for (let k = 0; k < 3; k++) voisins[t[k]].push(t[(k + 1) % 3], t[(k + 2) % 3]);
  const neuf = new Int32Array(n).fill(-1);
  const ordre = [];
  for (const [d] of groupes.flat()) {
    if (neuf[d] >= 0) continue;
    neuf[d] = ordre.push(d) - 1;
    for (let k = neuf[d]; k < ordre.length; k++) for (const v of voisins[ordre[k]]) if (neuf[v] < 0) neuf[v] = ordre.push(v) - 1;
  }
  const octets = [];
  let haut = 0;
  for (const g of groupes) {
    const suite = g.map((t) => t.map((i) => neuf[i])).sort((a, b) => Math.max(...a) - Math.max(...b));
    for (const i of suite.flat()) {
      const d = haut - i;
      let v = d < 0 ? -d * 2 - 1 : d * 2;
      // Un sommet tout juste suivant est le cas courant.
      while (v > 127) { octets.push((v & 127) | 128); v >>= 7; }
      octets.push(v);
      haut = Math.max(haut, i);
    }
  }
  return { ordre, indices: Uint8Array.from(octets) };
}

// Réunit des pièces { p, n, uv, teinte, ... } et les écrit en données
// compactes : positions sur 16 bits, normales sur 8.
export class Peau {
  constructor() { this.s = []; this.t = []; }
  // Ajoute un sommet : { p, n, u, v, teinte, ombre, poids }.
  sommet(s) { return this.s.push(s) - 1; }
  triangle(a, b, c) { if (a !== b && b !== c && a !== c) this.t.push([a, b, c]); }
  // Retire les sommets qui ne servent plus.
  nettoyer() {
    const neuf = new Map();
    const s = [];
    this.t = this.t.map((t) => t.map((i) => {
      if (!neuf.has(i)) { neuf.set(i, s.length); s.push(this.s[i]); }
      return neuf.get(i);
    }));
    this.s = s;
    return this;
  }
  exporter(extra = {}) {
    this.nettoyer();
    const { ordre, indices } = ranger([this.t], this.s.length);
    this.s = ordre.map((i) => this.s[i]);
    const n = this.s.length;
    if (n > 65535) throw new Error("trop de sommets");
    const lo = ["x", "y", "z"].map((k) => Math.min(...this.s.map((s) => s.p[k])));
    const hi = ["x", "y", "z"].map((k) => Math.max(...this.s.map((s) => s.p[k])));
    const pas = Math.max(...hi.map((h, k) => h - lo[k])) / 65535;
    const P = new Uint16Array(n * 3);
    const N = new Int8Array(n * 3);
    const U = new Int16Array(n * 2);
    const C = new Uint8Array(n * 2); // teinte, ombre propre
    const W = new Uint8Array(n * 2); // poids du bras, de l'avant-bras
    this.s.forEach((s, i) => {
      ["x", "y", "z"].forEach((k, j) => { P[i * 3 + j] = Math.round((s.p[k] - lo[j]) / pas); N[i * 3 + j] = Math.round(s.n[k] * 127); });
      U[i * 2] = Math.round(s.u * 2048);
      U[i * 2 + 1] = Math.round(s.v * 2048);
      C[i * 2] = s.teinte ?? 0;
      C[i * 2 + 1] = Math.round((s.ombre ?? 1) * 255);
      W[i * 2] = Math.round((s.poids?.[0] ?? 0) * 255);
      W[i * 2 + 1] = Math.round((s.poids?.[1] ?? 0) * 255);
    });
    const b64 = (a) => Buffer.from(a.buffer, a.byteOffset, a.byteLength).toString("base64");
    const r = { lo: lo.map((x) => +x.toFixed(6)), pas, n, p: b64(P), no: b64(N), uv: b64(U), c: b64(C), ni: this.t.length * 3, i: b64(indices), ...extra };
    if (this.s.some((s) => s.poids)) r.w = b64(W);
    return r;
  }
}

// Empiècement : nappe `trace(u, v)` plaquée à l'épaisseur `e`, dont le
// pourtour descend à `pied` (sous la peau, sauf avis contraire). `decrire(p, n)`
// complète chaque sommet.
export function empiecement(peau, o, trace, e, nu, nv, decrire, pied = -0.0005) {
  const serrer = (i, n) => (i === 0 ? 0 : i === n ? 1 : 0.025 + (0.95 * (i - 1)) / (n - 2));
  const grille = [];
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
    const bord = i === 0 || j === 0 || i === nu || j === nv;
    const p = o.plaquer(new THREE.Vector3(...trace(serrer(i, nu), serrer(j, nv))), bord ? pied : e, 8);
    const n = o.normale(p, new THREE.Vector3());
    grille.push(peau.sommet({ p, n, ...decrire(p, n) }));
  }
  const at = (i, j) => grille[j * (nu + 1) + i];
  const s = (k) => peau.s[k].p;
  const c = [at(nu >> 1, nv >> 1), at((nu >> 1) + 1, nv >> 1), at(nu >> 1, (nv >> 1) + 1)];
  const direct = s(c[1]).clone().sub(s(c[0])).cross(s(c[2]).clone().sub(s(c[0]))).dot(peau.s[c[0]].n) > 0;
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
    const [a, b, d, f] = [at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)];
    if (direct) { peau.triangle(a, b, d); peau.triangle(a, d, f); } else { peau.triangle(a, d, b); peau.triangle(a, f, d); }
  }
}

// Couture : bourrelet qui suit une ligne de la surface ; seule sa moitié
// visible est construite.
export function couture(peau, o, points, rayon, n, decrire) {
  const pose = (p, t = 6) => o.plaquer(p, 0, t);
  const brut = new THREE.CatmullRomCurve3(points.map((p) => pose(new THREE.Vector3(...p))));
  const ligne = new THREE.CatmullRomCurve3(brut.getSpacedPoints(n).map((p) => pose(p)));
  const rangs = [];
  for (let k = 0; k <= n; k++) {
    const p = pose(ligne.getPointAt(k / n));
    const t = ligne.getTangentAt(k / n);
    const nn = o.normale(p, new THREE.Vector3());
    const b = new THREE.Vector3().crossVectors(nn, t).normalize();
    const r = k === 0 || k === n ? rayon * 0.3 : rayon;
    rangs.push([-1.15, -0.45, 0.45, 1.15].map((a) => {
      const dir = b.clone().multiplyScalar(Math.sin(a)).addScaledVector(nn, Math.cos(a));
      const q = p.clone().addScaledVector(dir, r);
      if (Math.abs(a) > 1) q.addScaledVector(nn, -r * 0.6);
      return peau.sommet({ p: q, n: dir, ...decrire(q, dir) });
    }));
  }
  for (let k = 0; k < n; k++) for (let a = 0; a < 3; a++) {
    const [x, y, z, w] = [rangs[k][a], rangs[k][a + 1], rangs[k + 1][a + 1], rangs[k + 1][a]];
    peau.triangle(x, z, y);
    peau.triangle(x, w, z);
  }
}
