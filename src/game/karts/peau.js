// Lit les formes modelées à l'avance par tools/modeler-pilote.mjs : gants et
// corps du pilote.

import * as THREE from "three";

export function octets(b64) {
  const s = atob(b64);
  const t = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) t[i] = s.charCodeAt(i);
  return t.buffer;
}

// Indices des triangles : écart au plus grand déjà lu, sur un octet ou plus.
export function lireIndices(b64, n) {
  const t = new Uint8Array(octets(b64));
  const ix = new Uint16Array(n);
  let haut = 0;
  for (let i = 0, k = 0; i < n; i++) {
    let v = 0;
    let d = 0;
    do v |= (t[k] & 127) << d, d += 7; while (t[k++] & 128);
    ix[i] = haut - (v & 1 ? -((v + 1) >> 1) : v >> 1);
    haut = Math.max(haut, ix[i]);
  }
  return ix;
}

// `d` : données d'une forme. `teintes` : couleur de chaque matière, multipliée
// par celle du matériau. L'ombre propre des creux est portée par les sommets.
export function lirePeau(d, teintes) {
  const n = d.n;
  const P = new Uint16Array(octets(d.p));
  const N = new Int8Array(octets(d.no));
  const U = new Int16Array(octets(d.uv));
  const C = new Uint8Array(octets(d.c));
  const pos = new Float32Array(n * 3);
  const uv = new Float32Array(n * 2);
  const col = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    for (let k = 0; k < 3; k++) {
      pos[i * 3 + k] = d.lo[k] + P[i * 3 + k] * d.pas;
      col[i * 3 + k] = (teintes[C[i * 2]][k] * C[i * 2 + 1]) / 255;
    }
    uv[i * 2] = U[i * 2] / 2048;
    uv[i * 2 + 1] = U[i * 2 + 1] / 2048;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  g.setAttribute("normal", new THREE.BufferAttribute(Float32Array.from(N, (v) => v / 127), 3));
  g.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  g.setAttribute("color", new THREE.BufferAttribute(col, 3));
  g.setIndex(new THREE.BufferAttribute(lireIndices(d.i, d.ni), 1));
  return g;
}

// Retourne une géométrie en miroir selon un axe (0 : x, 2 : z).
export function miroir(source, axe) {
  const g = source.clone();
  for (const nom of ["position", "normal"]) {
    const a = g.attributes[nom];
    for (let i = axe; i < a.array.length; i += 3) a.array[i] = -a.array[i];
  }
  const ix = g.index.array;
  for (let i = 0; i < ix.length; i += 3) [ix[i + 1], ix[i + 2]] = [ix[i + 2], ix[i + 1]];
  return g;
}
