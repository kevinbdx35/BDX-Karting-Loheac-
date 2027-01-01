// Herbe en volume, le long de la piste et au pied des barrières.
//
// Chaque touffe est un petit bouquet de brins triangulaires, instancié. Les
// touffes sont rangées par tronçons de piste ; seuls ceux qui entourent le
// kart sont dessinés. Dans un tronçon leur ordre est tiré au hasard : en
// n'affichant que les premières, l'herbe s'éclaircit avec la distance, sans
// limite visible.

import * as THREE from "three";
import { SURFACE } from "./track.js";
import { teinteHerbe } from "../render/bruit.js";
import { hasard } from "../render/textures.js";

const TRONCON = 10; // échantillons de piste (1 m) par tronçon
const BANDE = 5.4; // largeur plantée depuis le bord, en mètres
const PRES = 12; // distance jusqu'à laquelle toutes les touffes sont là

// Bouquet de brins. Chaque brin a deux faces, avec la même normale tournée
// vers le haut : l'herbe reçoit la même lumière que le sol qui la porte.
function touffe(rnd, brins) {
  const pos = [];
  const nor = [];
  const coul = [];
  const idx = [];
  for (let k = 0; k < brins; k++) {
    const a = ((k + rnd() * 0.8) / brins) * Math.PI * 2;
    const r = 0.01 + rnd() * 0.085;
    const h = 0.55 + rnd() * 0.45;
    const penche = 0.03 + rnd() * 0.07;
    const px = Math.cos(a) * r;
    const pz = Math.sin(a) * r;
    const t = a + Math.PI / 2 + (rnd() - 0.5) * 1.6; // largeur du brin
    const l = 0.0045 + rnd() * 0.0045;
    const A = [px - Math.cos(t) * l, -0.15, pz - Math.sin(t) * l];
    const B = [px + Math.cos(t) * l, -0.15, pz + Math.sin(t) * l];
    const C = [px + Math.cos(a) * penche, h, pz + Math.sin(a) * penche];
    const clair = 0.88 + rnd() * 0.3;
    idx.push(k * 3, k * 3 + 1, k * 3 + 2, k * 3 + 1, k * 3, k * 3 + 2);
    for (const p of [A, B, C]) {
      pos.push(...p);
      nor.push(Math.cos(a) * 0.2, 0.96, Math.sin(a) * 0.2);
      const c = (p === C ? 1.18 : 0.62) * clair;
      coul.push(c, c, p === C ? c * 0.92 : c);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(coul, 3));
  g.setIndex(idx);
  return g;
}

export function planterHerbe(piste, { densite, portee }, ombres, bruit) {
  const groupe = new THREE.Group();
  groupe.name = "herbe-volume";
  const rnd = hasard(2024);
  const geometrie = touffe(rnd, 9);
  const materiau = new THREE.MeshLambertMaterial({ vertexColors: true });
  const { n, x, z, tx, tz, demiLargeur } = piste;
  const routes = piste.donnees.site.routes.flatMap((r) => r.points);
  const surRoute = (px, pz) => routes.some((p) => (p[0] - px) ** 2 + (p[1] - pz) ** 2 < 9);

  const matrice = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const haut = new THREE.Vector3(0, 1, 0);
  const p = new THREE.Vector3();
  const e = new THREE.Vector3();
  const couleur = new THREE.Color();
  const troncons = [];

  // Un point est plantable s'il n'est ni sur une piste, ni sur un vibreur, ni
  // dans un bac, ni sur une route.
  const plantable = (px, pz) => {
    const proche = piste.plusProche(px, pz);
    if (Math.sqrt(proche.d2) < demiLargeur[proche.i] + 0.12) return false;
    const cote = (px - x[proche.i]) * -tz[proche.i] + (pz - z[proche.i]) * tx[proche.i];
    return piste.surface(proche.i, cote, px, pz) === SURFACE.HERBE && !surRoute(px, pz);
  };
  // Ce contrôle est coûteux. On sonde d'abord la bande tous les mètres : là où
  // tout est en herbe, les touffes se posent sans autre vérification.
  const sonde = [1, -1].map((cote) =>
    Uint8Array.from({ length: n }, (_, i) => {
      for (let d = demiLargeur[i] + 0.2; d < Math.min(demiLargeur[i] + BANDE + 1, piste.limite(i, cote)); d += 1) {
        if (!plantable(x[i] - tz[i] * cote * d, z[i] + tx[i] * cote * d)) return 0;
      }
      return 1;
    }),
  );
  const degage = [0, 1].map((c) => Uint8Array.from({ length: n }, (_, i) => sonde[c][(i + n - 1) % n] & sonde[c][i] & sonde[c][(i + 1) % n] & sonde[c][(i + 2) % n]));

  for (let debut = 0; debut < n; debut += TRONCON) {
    const plants = []; // [x, z, hauteur, ampleur]
    const poser = (i, d, hauteur, ampleur) => {
      const f = rnd();
      const j = (i + 1) % n;
      const px = x[i] + (x[j] - x[i]) * f - tz[i] * d;
      const pz = z[i] + (z[j] - z[i]) * f + tx[i] * d;
      if (!degage[d > 0 ? 0 : 1][i] && !plantable(px, pz)) return;
      plants.push([px, pz, hauteur, ampleur]);
    };
    for (let i = debut; i < Math.min(n, debut + TRONCON); i++) {
      for (const cote of [1, -1]) {
        const limite = piste.limite(i, cote);
        const large = Math.min(BANDE, limite - demiLargeur[i] - 0.1);
        // Plus serré près de la piste, là où le regard passe.
        const nombre = Math.round(72 * densite);
        for (let k = 0; k < nombre; k++) {
          const t = Math.pow(rnd(), 1.9);
          poser(i, cote * (demiLargeur[i] + 0.15 + t * large), 0.045 + 0.05 * rnd() + 0.02 * t, 0.9 + rnd() * 0.7);
        }
        // Pied de barrière : la tondeuse n'y passe pas.
        if (limite < Infinity) for (let k = 0; k < 7 * densite; k++) poser(i, cote * (limite - 0.03 - rnd() * 0.16), 0.11 + rnd() * 0.14, 1 + rnd() * 0.8);
      }
    }
    if (!plants.length) continue;
    for (let i = plants.length - 1; i > 0; i--) {
      const j = Math.floor(rnd() * (i + 1));
      [plants[i], plants[j]] = [plants[j], plants[i]];
    }
    const m = new THREE.InstancedMesh(geometrie, materiau, plants.length);
    plants.forEach(([px, pz, h, a], i) => {
      q.setFromAxisAngle(haut, rnd() * Math.PI * 2);
      m.setMatrixAt(i, matrice.compose(p.set(px, -0.012, pz), q, e.set(a, h, a)));
      // Surtout du vert de la pelouse, quelques touffes sèches.
      const seche = rnd() < 0.07;
      couleur.setRGB(seche ? 0.6 : 0.47, seche ? 0.61 : 0.585, seche ? 0.4 : 0.3, THREE.SRGBColorSpace).multiplyScalar(0.85 + rnd() * 0.35);
      // Même variation que le sol sous la touffe.
      const [r, v, b] = teinteHerbe(bruit, px, pz);
      couleur.setRGB(couleur.r * r, couleur.g * v, couleur.b * b);
      m.setColorAt(i, couleur);
    });
    m.computeBoundingSphere();
    m.receiveShadow = ombres;
    m.visible = false;
    groupe.add(m);
    troncons.push({ m, total: plants.length, x: m.boundingSphere.center.x, z: m.boundingSphere.center.z });
  }

  return {
    groupe,
    nombre: troncons.reduce((s, t) => s + t.total, 0),
    suivre(px, pz) {
      for (const t of troncons) {
        const d = Math.hypot(t.x - px, t.z - pz);
        // Au carré : les touffes lointaines, vues de profil, se couvrent déjà.
        const reste = Math.min(1, Math.max(0, (portee - d) / (portee - PRES)));
        const part = reste * reste;
        t.m.visible = part > 0;
        if (part > 0) t.m.count = Math.ceil(t.total * part);
      }
    },
  };
}
