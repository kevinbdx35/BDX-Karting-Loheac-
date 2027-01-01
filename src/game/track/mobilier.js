// Mobilier de piste : piles de pneus et portique de départ. Formes et textures
// originales, dessinées par le code.

import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { hasard } from "../render/textures.js";

function toile(l, h) {
  const c = document.createElement("canvas");
  c.width = l;
  c.height = h;
  return [c, c.getContext("2d")];
}

function texture(canvas, anisotropie = 4) {
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = anisotropie;
  return t;
}

// --- Pile de trois pneus : bande de roulement plate, épaules arrondies, creux
// entre deux pneus et trou central. Chaque pneu compte quatre points de profil.
const ETAGES = 3;
const PAS = 0.2; // hauteur d'un pneu couché
const PROFIL = [
  [0.222, 0.004],
  [0.286, 0.052],
  [0.286, 0.148],
  [0.222, 0.196],
];

export function pileDePneus(facettes) {
  const points = [];
  for (let e = 0; e < ETAGES; e++) for (const [r, y] of PROFIL) points.push(new THREE.Vector2(r, e * PAS + y));
  points.push(new THREE.Vector2(0.15, ETAGES * PAS - 0.012), new THREE.Vector2(0.135, ETAGES * PAS - 0.16));
  return new THREE.LatheGeometry(points, facettes);
}

// Gomme vue de côté, en gris : la teinte de chaque pile la colore. Sur la
// hauteur, l'image suit les segments du profil ci-dessus.
export function texturePile() {
  const rnd = hasard(61);
  const segments = ETAGES * PROFIL.length + 1;
  const pas = 24; // pixels par segment
  const H = segments * pas;
  const [c, x] = toile(512, H);
  const bande = (segment, hauteur = 1) => [H - (segment + hauteur) * pas, hauteur * pas];
  x.fillStyle = "#c4c2be";
  x.fillRect(0, 0, 512, H);
  for (let e = 0; e < ETAGES; e++) {
    const s = e * PROFIL.length;
    // Flancs : assombris vers le creux.
    for (const [seg, versLeBas] of [[s, true], [s + 2, false]]) {
      const [y, h] = bande(seg);
      const g = x.createLinearGradient(0, y, 0, y + h);
      g.addColorStop(versLeBas ? 1 : 0, "rgba(0,0,0,0.72)");
      g.addColorStop(versLeBas ? 0 : 1, "rgba(0,0,0,0.05)");
      x.fillStyle = g;
      x.fillRect(0, y, 512, h);
    }
    // Bande de roulement : trois rainures et des entailles en biais.
    const [y, h] = bande(s + 1);
    x.fillStyle = "rgba(0,0,0,0.5)";
    for (const f of [0.22, 0.5, 0.78]) x.fillRect(0, y + h * f - 1, 512, 2);
    x.strokeStyle = "rgba(0,0,0,0.42)";
    x.lineWidth = 2;
    const decalage = rnd() * 16;
    for (let i = -1; i < 33; i++) {
      x.beginPath();
      x.moveTo(i * 16 + decalage, y);
      x.lineTo(i * 16 + decalage + 5, y + h * 0.4);
      x.moveTo(i * 16 + decalage + 5, y + h * 0.6);
      x.lineTo(i * 16 + decalage, y + h);
      x.stroke();
    }
    // Creux entre deux pneus (ou trou central pour le dernier).
    if (e < ETAGES - 1) {
      const [yc, hc] = bande(s + 3);
      x.fillStyle = "rgba(0,0,0,0.9)";
      x.fillRect(0, yc, 512, hc);
    }
  }
  // Dessus du dernier pneu puis intérieur, presque noir.
  const [yh, hh] = bande(segments - 1);
  x.fillStyle = "rgba(0,0,0,0.88)";
  x.fillRect(0, yh, 512, hh);
  // Usure : zones frottées, plus claires ou plus sombres.
  for (let i = 0; i < 46; i++) {
    const px = rnd() * 512;
    const py = rnd() * H;
    const r = 8 + rnd() * 34;
    const clair = rnd() < 0.45;
    const g = x.createRadialGradient(px, py, 0, px, py, r);
    g.addColorStop(0, clair ? "rgba(214,206,190,0.22)" : "rgba(30,28,26,0.34)");
    g.addColorStop(1, "rgba(90,85,78,0)");
    x.fillStyle = g;
    x.fillRect(px - r, py - r, r * 2, r * 2);
  }
  // Terre projetée au pied de la pile.
  const terre = x.createLinearGradient(0, H, 0, H - pas * 4);
  terre.addColorStop(0, "rgba(128,108,76,0.75)");
  terre.addColorStop(1, "rgba(128,108,76,0)");
  x.fillStyle = terre;
  x.fillRect(0, H - pas * 4, 512, pas * 4);
  const t = texture(c);
  t.wrapS = THREE.RepeatWrapping;
  return t;
}

// --- Portique : poutre en treillis d'aluminium, sur deux pieds lestés.
function barre(a, b, rayon) {
  const g = new THREE.CylinderGeometry(rayon, rayon, a.distanceTo(b), 6, 1, true);
  const sens = new THREE.Vector3().subVectors(b, a).normalize();
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), sens));
  return g.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
}

// Treillis de section carrée, de `a` à `b` ; `u` et `v` portent la section.
function treillis(a, b, u, v, cote) {
  const pieces = [];
  const coin = (t, k) =>
    a.clone().lerp(b, t).addScaledVector(u, (k === 0 || k === 3 ? -0.5 : 0.5) * cote).addScaledVector(v, (k < 2 ? -0.5 : 0.5) * cote);
  const n = Math.max(2, Math.round(a.distanceTo(b) / 0.55));
  for (let k = 0; k < 4; k++) {
    pieces.push(barre(coin(0, k), coin(1, k), 0.026));
    const k2 = (k + 1) % 4;
    for (let i = 0; i < n; i++) pieces.push(barre(coin(i / n, i % 2 ? k2 : k), coin((i + 1) / n, i % 2 ? k : k2), 0.011));
  }
  return pieces;
}

function textureBanderole(longueur, hauteur) {
  const rnd = hasard(8);
  const H = 128;
  const L = Math.min(2048, Math.round((longueur / hauteur) * H));
  const [c, x] = toile(L, H);
  x.fillStyle = "#e2562c";
  x.fillRect(0, 0, L, H);
  x.fillStyle = "#f4f2ec";
  x.font = `800 ${H * 0.62}px "Bricolage Grotesque", Geist, sans-serif`;
  x.textAlign = "center";
  x.textBaseline = "middle";
  x.fillText("BDX KARTING LOHÉAC", L / 2, H * 0.54, L * 0.9);
  // Toile tendue : plis légers, œillets, bas un peu sali.
  for (let i = 0; i < 26; i++) {
    const px = rnd() * L;
    const l = 14 + rnd() * 50;
    const g = x.createLinearGradient(px, 0, px + l, 0);
    const v = rnd() < 0.5 ? "0,0,0" : "255,255,255";
    g.addColorStop(0, `rgba(${v},0)`);
    g.addColorStop(0.5, `rgba(${v},${0.04 + rnd() * 0.07})`);
    g.addColorStop(1, `rgba(${v},0)`);
    x.fillStyle = g;
    x.fillRect(px, 0, l, H);
  }
  x.fillStyle = "rgba(40,30,20,0.55)";
  for (let px = 20; px < L; px += 110) for (const y of [7, H - 7]) x.fillRect(px - 2, y - 2, 5, 5);
  const bas = x.createLinearGradient(0, H * 0.7, 0, H);
  bas.addColorStop(0, "rgba(60,45,30,0)");
  bas.addColorStop(1, "rgba(60,45,30,0.25)");
  x.fillStyle = bas;
  x.fillRect(0, 0, L, H);
  return texture(c, 8);
}

// Repère local : x dans le sens de la marche, z vers la droite.
export function construirePortique(demi, ombres) {
  const groupe = new THREE.Group();
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  const COTE = 0.34;
  const HAUT = 4.55;
  const pieces = treillis(V(0, HAUT, -demi - COTE / 2), V(0, HAUT, demi + COTE / 2), V(1, 0, 0), V(0, 1, 0), COTE);
  for (const c of [-1, 1]) pieces.push(...treillis(V(0, 0.12, c * demi), V(0, HAUT - COTE / 2, c * demi), V(1, 0, 0), V(0, 0, 1), COTE));
  const acier = new THREE.Mesh(mergeGeometries(pieces), new THREE.MeshStandardMaterial({ color: 0xa9adb1, roughness: 0.45, metalness: 0.35 }));
  pieces.forEach((g) => g.dispose());
  acier.castShadow = ombres;
  acier.receiveShadow = ombres;
  groupe.add(acier);

  const lests = mergeGeometries([-1, 1].map((c) => new THREE.BoxGeometry(0.9, 0.24, 0.62).translate(0, 0.12, c * demi)));
  const beton = new THREE.Mesh(lests, new THREE.MeshStandardMaterial({ color: 0x96938b, roughness: 0.95 }));
  beton.castShadow = ombres;
  beton.receiveShadow = ombres;
  groupe.add(beton);

  // Banderole lisible des deux côtés.
  const longueur = demi * 1.6;
  const hauteur = 0.62;
  const matToile = new THREE.MeshStandardMaterial({ map: textureBanderole(longueur, hauteur), roughness: 0.75 });
  for (const sens of [-1, 1]) {
    const face = new THREE.Mesh(new THREE.PlaneGeometry(longueur, hauteur), matToile);
    face.rotation.y = (sens * Math.PI) / 2;
    face.position.set(sens * (COTE / 2 + 0.035), HAUT, 0);
    face.castShadow = ombres && sens < 0;
    groupe.add(face);
  }
  return groupe;
}
