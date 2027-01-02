// Outils de fabrication communs aux pièces du kart : tubes cintrés, cordons de
// soudure, tôles percées, boulons, et salissure des surfaces.
//
// Toutes les fonctions rendent des géométries, sans matériau, dans le repère de
// celui qui les appelle (kart : x vers l'avant, y vers le haut, z vers la droite).

import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

export const V = (x, y, z) => new THREE.Vector3(x, y, z);
const T = Math.PI * 2;
const { smoothstep, lerp } = THREE.MathUtils;

// Réunit des géométries de toute provenance en une seule, sans texture.
export function reunir(liste) {
  return mergeGeometries(liste.map((g) => {
    const n = g.index ? g.toNonIndexed() : g;
    n.deleteAttribute("uv");
    return n;
  }));
}

// Ligne brisée [x, y, z] dont chaque angle est cintré au rayon donné.
export function cintrer(points, rayon = 0.03, pas = 5) {
  const p = points.map((q) => (q.isVector3 ? q : V(...q)));
  const sortie = [p[0].clone()];
  for (let i = 1; i < p.length - 1; i++) {
    const avant = p[i - 1].clone().sub(p[i]);
    const apres = p[i + 1].clone().sub(p[i]);
    const r = Math.min(rayon, avant.length() * 0.49, apres.length() * 0.49);
    const a = p[i].clone().addScaledVector(avant.normalize(), r);
    const b = p[i].clone().addScaledVector(apres.normalize(), r);
    for (let k = 0; k <= pas; k++) {
      const t = k / pas;
      sortie.push(a.clone().multiplyScalar((1 - t) ** 2).addScaledVector(p[i], 2 * t * (1 - t)).addScaledVector(b, t * t));
    }
  }
  sortie.push(p.at(-1).clone());
  return sortie;
}

// Courbe souple passant par les points : gaines et durites.
export const souple = (points, n = 40) => new THREE.CatmullRomCurve3(points.map((q) => (q.isVector3 ? q : V(...q))), false, "centripetal").getPoints(n);

// Tube de rayon `r` le long d'une suite de points, fermé aux deux bouts. Les
// parties droites ne coûtent que deux anneaux.
export function profiler(points, r, cotes = 14, { boucle = false } = {}) {
  const n = points.length;
  const pos = [];
  const idx = [];
  const nor = [];
  const t = V(0, 0, 0);
  const u = V(0, 0, 0);
  const v = V(0, 0, 0);
  const tangente = (i) => {
    const a = boucle ? points[(i + n - 1) % n] : points[Math.max(0, i - 1)];
    const b = boucle ? points[(i + 1) % n] : points[Math.min(n - 1, i + 1)];
    return t.copy(points[i]).sub(a).normalize().add(v.copy(b).sub(points[i]).normalize()).normalize();
  };
  tangente(0);
  u.set(0, 1, 0);
  if (Math.abs(t.y) > 0.9) u.set(1, 0, 0);
  const anneaux = boucle ? n + 1 : n;
  for (let i = 0; i < anneaux; i++) {
    tangente(i % n);
    u.addScaledVector(t, -u.dot(t)).normalize();
    const w = V(0, 0, 0).crossVectors(t, u);
    for (let k = 0; k < cotes; k++) {
      const a = (k / cotes) * T;
      const e = u.clone().multiplyScalar(Math.cos(a)).addScaledVector(w, Math.sin(a));
      const c = points[i % n];
      pos.push(c.x + e.x * r, c.y + e.y * r, c.z + e.z * r);
      nor.push(e.x, e.y, e.z);
      if (i) {
        const j = (k + 1) % cotes;
        const [b0, b1, h0, h1] = [(i - 1) * cotes + k, (i - 1) * cotes + j, i * cotes + k, i * cotes + j];
        idx.push(b0, b1, h0, b1, h1, h0);
      }
    }
  }
  if (!boucle) for (const [i, sens] of [[0, -1], [n - 1, 1]]) {
    tangente(i);
    const c = pos.length / 3;
    for (let k = 0; k < cotes; k++) {
      pos.push(...pos.slice((i * cotes + k) * 3, (i * cotes + k) * 3 + 3));
      nor.push(t.x * sens, t.y * sens, t.z * sens);
    }
    for (let k = 1; k < cotes - 1; k++) idx.push(...(sens > 0 ? [c, c + k, c + k + 1] : [c, c + k + 1, c + k]));
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  g.setIndex(idx);
  return g;
}

// Cylindre tendu entre deux points.
export function entre(a, b, r, cotes = 12, r2 = r, ouvert = false) {
  const d = b.clone().sub(a);
  return new THREE.CylinderGeometry(r2, r, d.length(), cotes, 1, ouvert).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.clone().normalize())).translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
}

// Cordon de soudure d'un tube de rayon `r`, parti de `a` vers `b`, à l'endroit où
// il sort d'un tube de rayon `R` passant par `c` dans la direction `d`. Le cordon
// suit la vraie intersection des deux tubes, avec ses écailles.
export function soudure(a, b, r, c, d, R, gros = 0.0026) {
  const axe = b.clone().sub(a).normalize();
  const dir = d.clone().normalize();
  const e1 = Math.abs(axe.y) < 0.9 ? V(0, 1, 0).cross(axe).normalize() : V(1, 0, 0).cross(axe).normalize();
  const e2 = axe.clone().cross(e1);
  const ortho = (v) => v.addScaledVector(dir, -v.dot(dir));
  const ad = ortho(axe.clone());
  const pos = [];
  const idx = [];
  const N = 16;
  const C = 3;
  for (let i = 0; i < N; i++) {
    const t = (i / N) * T;
    const e = e1.clone().multiplyScalar(Math.cos(t)).addScaledVector(e2, Math.sin(t));
    const p = a.clone().addScaledVector(e, r);
    const o = ortho(p.clone().sub(c));
    const k2 = ad.lengthSq() || 1e-9;
    const k1 = o.dot(ad);
    const sortie = (-k1 + Math.sqrt(Math.max(0, k1 * k1 - k2 * (o.lengthSq() - R * R)))) / k2;
    p.addScaledVector(axe, sortie);
    const q = gros * (i % 2 ? 1.14 : 0.9);
    for (let k = 0; k < C; k++) {
      const f = (k / C) * T;
      pos.push(p.x + (e.x * Math.cos(f) + axe.x * Math.sin(f)) * q, p.y + (e.y * Math.cos(f) + axe.y * Math.sin(f)) * q, p.z + (e.z * Math.cos(f) + axe.z * Math.sin(f)) * q);
      const [i2, k3] = [(i + 1) % N, (k + 1) % C];
      idx.push(i * C + k, i2 * C + k, i * C + k3, i2 * C + k, i2 * C + k3, i * C + k3);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

// Symétrie d'une pièce : les faces restent tournées vers l'extérieur.
export function refleter(g, sx, sy, sz) {
  const n = (g.index ? g.toNonIndexed() : g).scale(sx, sy, sz);
  if (sx * sy * sz > 0) return n;
  for (const a of Object.values(n.attributes)) {
    const t = a.itemSize;
    for (let i = 0; i < a.count; i += 3) for (let k = 0; k < t; k++) {
      const [p, q] = [(i + 1) * t + k, (i + 2) * t + k];
      [a.array[p], a.array[q]] = [a.array[q], a.array[p]];
    }
  }
  return n;
}

// Repère posé sur une surface : z suit la normale, x reste proche de `vers`.
export function repere(origine, normale, vers = V(1, 0, 0)) {
  const z = normale.clone().normalize();
  const x = vers.clone().addScaledVector(z, -vers.dot(z));
  if (x.lengthSq() < 1e-6) x.set(0, 0, 1).addScaledVector(z, -z.z);
  x.normalize();
  return new THREE.Matrix4().makeBasis(x, z.clone().cross(x), z).setPosition(origine);
}

// Tôle découpée, chanfreinée, percée : contour [x, y], trous [x, y, rayon].
// Elle est posée dans le plan z = 0, épaisseur vers +z.
export function tole(contour, epaisseur, trous = [], coin = 0.004) {
  const f = new THREE.Shape();
  const n = contour.length;
  contour.forEach(([x, y], i) => {
    const vers = ([p, q]) => {
      const l = Math.hypot(p - x, q - y);
      const c = Math.min(coin, l * 0.45);
      return [x + ((p - x) * c) / l, y + ((q - y) * c) / l];
    };
    const a = vers(contour[(i + n - 1) % n]);
    if (i) f.lineTo(...a);
    else f.moveTo(...a);
    f.quadraticCurveTo(x, y, ...vers(contour[(i + 1) % n]));
  });
  f.closePath();
  for (const [x, y, r] of trous) f.holes.push(new THREE.Path().absarc(x, y, r, 0, T, true));
  const c = Math.min(0.0008, epaisseur * 0.25);
  return new THREE.ExtrudeGeometry(f, { depth: epaisseur - 2 * c, bevelEnabled: true, bevelThickness: c, bevelSize: c, bevelOffset: -c, bevelSegments: 1, curveSegments: trous.some(([, , r]) => r > 0.009) ? 12 : 5 }).translate(0, 0, c);
}
export const rectangle = (l, h) => [[-l / 2, -h / 2], [l / 2, -h / 2], [l / 2, h / 2], [-l / 2, h / 2]];

// Solide de révolution d'axe z, à facettes franches si `net`. Le profil [rayon, z]
// monte par l'extérieur puis revient vers l'axe.
export function tourner(profil, n = 20, net = false) {
  const g = new THREE.LatheGeometry(profil.map(([r, z]) => new THREE.Vector2(r, z)), n).rotateX(Math.PI / 2);
  if (!net) return g;
  const f = g.toNonIndexed();
  f.computeVertexNormals();
  return f;
}

// Boulon posé en `p`, tête vers `normale`. `r` : demi-largeur de la tête.
// `rondelle` : rayon de la rondelle plate ; `filet` : bout de vis qui dépasse.
export function boulon(p, normale, r, { rondelle = r * 1.5, filet = 0 } = {}) {
  const h = r * 1.05;
  const e = rondelle ? r * 0.3 : 0;
  const pieces = [tourner([[r, e], [r, e + h * 0.78], [r * 0.8, e + h], [0, e + h]], 6, true)];
  if (rondelle) pieces.push(tourner([[rondelle, -0.0004], [rondelle * 0.97, e], [r * 0.5, e]], 10));
  if (filet) pieces.push(tourner([[r * 0.52, e + h * 0.9], [r * 0.52, e + h + filet * 0.7], [r * 0.42, e + h + filet], [0, e + h + filet]], 6));
  return reunir(pieces).applyMatrix4(repere(p, normale));
}

// Coordonnées de texture en mètres : chaque triangle est projeté selon l'axe dont
// il est le plus proche. Sert aux salissures, dont les raccords ne se voient pas.
// `tourne` : pièce de révolution autour de z, déroulée autour de son axe au lieu d'être
// projetée, sinon des raccords droits courent sur toute sa longueur.
export function projeter(g, echelle = 0.25, tourne = false) {
  const n = g.index ? g.toNonIndexed() : g;
  const p = n.attributes.position;
  const uv = new Float32Array(p.count * 2);
  const [a, b, c] = [V(0, 0, 0), V(0, 0, 0), V(0, 0, 0)];
  for (let t = 0; t < p.count; t += 3) {
    [a, b, c].forEach((v, k) => v.fromBufferAttribute(p, t + k));
    const f = b.clone().sub(a).cross(c.clone().sub(a));
    const [nx, ny, nz] = [Math.abs(f.x), Math.abs(f.y), Math.abs(f.z)];
    const a0 = Math.atan2(a.y, a.x);
    [a, b, c].forEach((v, k) => {
      if (tourne && nz < nx + ny) {
        let d = Math.atan2(v.y, v.x);
        d += Math.round((a0 - d) / T) * T;
        return uv.set([d / T, v.z / echelle], (t + k) * 2);
      }
      const [x, y] = nz > nx && nz > ny ? [v.x, v.y + 0.37] : ny >= nx ? [v.x + 0.11, v.z] : [v.z + 0.23, v.y + 0.71];
      uv.set([x / echelle, y / echelle], (t + k) * 2);
    });
  }
  n.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  return n;
}

// Salissure et occlusion portées par les sommets. Un cadre de kart vit à sept
// centimètres du sol : le dessous ne voit pas le ciel, le bas est poussiéreux et
// gras, le centre est caché par le pilote et le baquet.
// `auSol` : pièce fixe du châssis, dont la position dit la hauteur.
export function salir(g, auSol) {
  const p = g.attributes.position;
  const n = g.attributes.normal;
  const couleur = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    let [r, v, b] = [1, 1, 1];
    if (auSol) {
      const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
      const ny = n.getY(i);
      const ciel = lerp(0.3, 1, smoothstep(ny, -0.75, 0.55));
      const hauteur = lerp(0.68, 1, smoothstep(y, 0.05, 0.22));
      const abri = 1 - 0.5 * (1 - smoothstep(Math.abs(z), 0.16, 0.3)) * smoothstep(x, -0.42, -0.25) * (1 - smoothstep(x, 0.05, 0.4)) * (1 - smoothstep(y, 0.12, 0.3));
      const k = ciel * hauteur * abri;
      const poussiere = 0.5 * smoothstep(ny, 0.2, 0.9) * (1 - smoothstep(y, 0.08, 0.3));
      [r, v, b] = [k * (1 - 0.1 * poussiere), k * (1 - 0.2 * poussiere), k * (1 - 0.36 * poussiere)];
    }
    couleur.set([r, v, b], i * 3);
  }
  g.setAttribute("color", new THREE.BufferAttribute(couleur, 3));
  return g;
}
