// Nappe paramétrée, lisse et fermée : sert au casque et au baquet.

import * as THREE from "three";

// Maillage d'une surface paramétrée `point(u, v, cible)`, u et v de 0 à 1. Les
// normales viennent de la surface `lisse` : pas de couture visible.
export function nappe(point, nu, nv, mat, uv = [1, 1], lisse = point) {
  const pos = [];
  const nor = [];
  const uvs = [];
  const idx = [];
  const p = new THREE.Vector3();
  const du = new THREE.Vector3();
  const dv = new THREE.Vector3();
  const q = new THREE.Vector3();
  const h = 1e-3;
  for (let j = 0; j <= nv; j++) {
    for (let i = 0; i <= nu; i++) {
      const u = i / nu;
      const v = j / nv;
      // Aux deux bouts, la dérivée se prend juste à côté : un pôle n'en a pas.
      const vn = THREE.MathUtils.clamp(v, 0.004, 0.996);
      du.copy(lisse(u + h, vn, p)).sub(lisse(u - h, vn, q));
      dv.copy(lisse(u, vn + h, p)).sub(lisse(u, vn - h, q));
      du.cross(dv).normalize();
      point(u, v, p);
      pos.push(p.x, p.y, p.z);
      nor.push(du.x, du.y, du.z);
      uvs.push(u * uv[0], v * uv[1]);
      if (i < nu && j < nv) {
        const a = j * (nu + 1) + i;
        idx.push(a, a + 1, a + nu + 2, a, a + nu + 2, a + nu + 1);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  g.setIndex(idx);
  return new THREE.Mesh(g, mat);
}
