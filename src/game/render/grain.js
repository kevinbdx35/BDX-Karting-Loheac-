// Reliefs fins, calculés par le code : cuir du volant et des gants, tissu
// plissé de la combinaison, gomme usée des pneus, dents des vibreurs. Chaque
// relief est une carte de normales raccordable, tirée d'une fonction de hauteur.

import * as THREE from "three";
import { hasard } from "./textures.js";

const TAU = Math.PI * 2;

// `hauteur(u, v)` doit être périodique sur [0, 1[ ; `force` règle la pente.
function relief(largeur, haut, force, hauteur) {
  const h = new Float32Array(largeur * haut);
  for (let y = 0; y < haut; y++) for (let x = 0; x < largeur; x++) h[y * largeur + x] = hauteur(x / largeur, y / haut);
  const donnees = new Uint8Array(largeur * haut * 4);
  for (let y = 0; y < haut; y++) {
    for (let x = 0; x < largeur; x++) {
      const dx = (h[y * largeur + ((x + largeur - 1) % largeur)] - h[y * largeur + ((x + 1) % largeur)]) * force;
      const dy = (h[((y + haut - 1) % haut) * largeur + x] - h[((y + 1) % haut) * largeur + x]) * force;
      const l = Math.hypot(dx, dy, 1);
      donnees.set([(dx / l) * 127.5 + 127.5, (dy / l) * 127.5 + 127.5, 127.5 / l + 127.5, 255], (y * largeur + x) * 4);
    }
  }
  const t = new THREE.DataTexture(donnees, largeur, haut);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}

// Cuir grainé : petites bosses irrégulières serrées les unes contre les autres.
export function reliefCuir() {
  const rnd = hasard(811);
  const N = 12;
  const germes = Array.from({ length: N * N }, () => [0.2 + rnd() * 0.6, 0.2 + rnd() * 0.6]);
  return relief(128, 128, 2.2, (u, v) => {
    const cx = Math.floor(u * N);
    const cy = Math.floor(v * N);
    let d1 = 9;
    let d2 = 9;
    for (let j = -1; j <= 1; j++) {
      for (let i = -1; i <= 1; i++) {
        const g = germes[((cy + j + N) % N) * N + ((cx + i + N) % N)];
        const d = Math.hypot(cx + i + g[0] - u * N, cy + j + g[1] - v * N);
        if (d < d1) [d1, d2] = [d, d1];
        else if (d < d2) d2 = d;
      }
    }
    return Math.min(1, (d2 - d1) * 2.2); // sillons entre les bosses
  });
}

// Toile épaisse : trame fine et plis souples en travers du membre.
export function reliefTissu() {
  return relief(256, 256, 3, (u, v) => {
    const trame = Math.sin(u * 64 * TAU) * Math.sin(v * 64 * TAU) * 0.05;
    const onde = v * 3 + 0.13 * Math.sin(u * TAU + 0.6) + 0.06 * Math.sin(u * 3 * TAU + v * TAU);
    const pli = Math.pow(0.5 + 0.5 * Math.sin(onde * TAU), 3);
    const pli2 = Math.pow(0.5 + 0.5 * Math.sin((v * 5 - u + 0.1 * Math.sin(u * 2 * TAU)) * TAU), 5);
    return trame + pli * 3.4 * (0.6 + 0.4 * Math.sin(u * TAU)) + pli2 * 2 * (0.5 + 0.5 * Math.sin(u * TAU + 2));
  });
}

const marche = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

// Vibreur : quatre dents par répétition, calées sur les crêtes de la peinture.
export function reliefVibreur() {
  const rnd = hasard(606);
  const eclats = Array.from({ length: 32 * 64 }, () => (rnd() < 0.12 ? rnd() : 0));
  return relief(64, 256, 2, (u, v) => {
    const s = ((1 - v) * 4) % 1;
    const dent = marche(0, 0.22, s) * (1 - marche(0.6, 1, s));
    return dent * 1.15 - 0.16 * eclats[Math.floor(v * 64) * 32 + Math.floor(u * 32)];
  });
}

// Pneu. En travers (v), le profil du modèle place la bande de roulement entre
// 3/7 et 4/7 : elle est grise, usée et poussiéreuse ; les flancs sont sombres.
export function texturePneu() {
  const rnd = hasard(2207);
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 224;
  const x = c.getContext("2d");
  x.fillStyle = "#6f6f6f";
  x.fillRect(0, 0, 512, 224);
  x.fillStyle = "#a5a4a2";
  x.fillRect(0, 88, 512, 48);
  for (const [y, s] of [[74, 1], [150, -1]]) {
    const d = x.createLinearGradient(0, y, 0, y + s * 16);
    d.addColorStop(0, "#6f6f6f");
    d.addColorStop(1, "#a5a4a2");
    x.fillStyle = d;
    x.fillRect(0, Math.min(y, y + s * 16), 512, 16);
  }
  // Usure dans le sens du roulage, boulettes de gomme, poussière.
  for (let i = 0; i < 260; i++) {
    x.fillStyle = rnd() < 0.55 ? `rgba(50,50,50,${0.1 + rnd() * 0.25})` : `rgba(205,202,196,${0.08 + rnd() * 0.2})`;
    x.fillRect(rnd() * 512, 78 + rnd() * 68, 12 + rnd() * 70, 0.8 + rnd() * 1.6);
  }
  for (let i = 0; i < 420; i++) {
    x.fillStyle = `rgba(45,45,45,${0.08 + rnd() * 0.2})`;
    x.fillRect(rnd() * 512, 74 + rnd() * 76, 1 + rnd() * 3, 0.7 + rnd());
  }
  // Nervures moulées des flancs.
  for (const y of [40, 52, 172, 184]) {
    x.fillStyle = "rgba(190,190,190,0.5)";
    x.fillRect(0, y, 512, 1.5);
    x.fillStyle = "rgba(20,20,20,0.6)";
    x.fillRect(0, y + 1.5, 512, 1.5);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}

// Ceinture de protection : polyéthylène noir grainé, rayé par les contacts,
// en modules séparés par un joint (un joint par répétition). En travers (v),
// la poussière se dépose sur le dessus.
export function textureCeinture() {
  const rnd = hasard(5309);
  const c = document.createElement("canvas");
  c.width = 1024;
  c.height = 128;
  const x = c.getContext("2d");
  x.fillStyle = "#8c8c8c";
  x.fillRect(0, 0, 1024, 128);
  for (let i = 0; i < 5000; i++) {
    const v = 110 + Math.floor(rnd() * 70);
    x.fillStyle = `rgba(${v},${v},${v},0.35)`;
    x.fillRect(rnd() * 1024, rnd() * 128, 1 + rnd() * 1.5, 1 + rnd() * 1.5);
  }
  // Rayures, surtout dans le sens de la longueur, et frottements plus larges.
  for (let i = 0; i < 90; i++) {
    const clair = rnd() < 0.7;
    x.strokeStyle = clair ? `rgba(205,203,198,${0.1 + rnd() * 0.3})` : `rgba(40,40,40,${0.15 + rnd() * 0.3})`;
    x.lineWidth = 0.5 + rnd() * 1.1;
    const px = rnd() * 1024;
    const py = rnd() * 128;
    x.beginPath();
    x.moveTo(px, py);
    x.lineTo(px + 20 + rnd() * 130, py + (rnd() - 0.5) * 14);
    x.stroke();
  }
  for (let i = 0; i < 14; i++) {
    const px = rnd() * 1024;
    const py = rnd() * 128;
    const r = 10 + rnd() * 26;
    const d = x.createRadialGradient(px, py, 0, px, py, r);
    d.addColorStop(0, `rgba(190,184,172,${0.1 + rnd() * 0.14})`);
    d.addColorStop(1, "rgba(190,184,172,0)");
    x.fillStyle = d;
    x.fillRect(px - r, py - r, r * 2, r * 2);
  }
  x.fillStyle = "rgba(12,12,12,0.95)";
  x.fillRect(0, 0, 4, 128);
  x.fillStyle = "rgba(200,200,200,0.35)";
  x.fillRect(4, 0, 3, 128);
  x.fillRect(1020, 0, 3, 128);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(6, 1);
  t.anisotropy = 8;
  return t;
}

// Grain moulé d'un plastique mat.
export function reliefPlastique() {
  const rnd = hasard(97);
  const h = Float32Array.from({ length: 64 * 64 }, () => rnd());
  const t = relief(64, 64, 0.55, (u, v) => h[Math.floor(v * 64) * 64 + Math.floor(u * 64)]);
  t.repeat.set(110, 7);
  return t;
}
