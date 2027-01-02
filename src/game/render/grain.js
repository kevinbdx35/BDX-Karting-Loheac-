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

// Pneu slick. En travers (v), le profil du modèle place la bande de roulement entre
// 0,41 et 0,59 et les flancs de part et d'autre. La toile couvre la circonférence.
// Les inscriptions des flancs sont génériques : type de pneu, sans marque.
const PNEU = { l: 1024, h: 384 };
const FLANC_PNEU = "TUBELESS   •   SLICK   •   KART   •   ";
export function texturePneu() {
  const rnd = hasard(2207);
  const c = document.createElement("canvas");
  c.width = PNEU.l;
  c.height = PNEU.h;
  const x = c.getContext("2d");
  const { l, h } = PNEU;
  const ligne = (px, py, long, ep, teinte) => {
    x.fillStyle = teinte;
    for (const d of [0, -l]) x.fillRect(px + d, py, long, ep);
  };
  // Flancs noirs, épaules plus claires, bande de roulement grise et usée.
  const d = x.createLinearGradient(0, 0, 0, h);
  for (const [v, t] of [[0, "#4d4c4b"], [0.1, "#585756"], [0.27, "#5d5c5a"], [0.34, "#73716e"], [0.385, "#a19e99"], [0.5, "#aaa7a1"]]) {
    d.addColorStop(v, t);
    d.addColorStop(1 - v, t);
  }
  x.fillStyle = d;
  x.fillRect(0, 0, l, h);
  // Traces de roulage : sillons sombres de gomme et stries claires du bitume.
  for (let i = 0; i < 520; i++) {
    const sombre = rnd() < 0.55;
    ligne(rnd() * l, h * (0.37 + rnd() * 0.26), 30 + rnd() * 240, 0.8 + rnd() * 1.8, sombre ? `rgba(44,43,42,${0.05 + rnd() * 0.17})` : `rgba(214,209,200,${0.04 + rnd() * 0.13})`);
  }
  // Grainage : rides courtes en travers, surtout aux épaules.
  for (let i = 0; i < 420; i++) {
    const cote = rnd() < 0.5 ? -1 : 1;
    const py = h * (0.5 + cote * (0.065 + rnd() * 0.06));
    x.strokeStyle = `rgba(36,35,34,${0.05 + rnd() * 0.13})`;
    x.lineWidth = 0.8 + rnd();
    const px = rnd() * l;
    x.beginPath();
    x.moveTo(px, py);
    x.quadraticCurveTo(px + 2 + rnd() * 3, py + 3, px + (rnd() - 0.5) * 3, py + 5 + rnd() * 6);
    x.stroke();
  }
  // Boulettes de gomme ramassées au bord de la trajectoire.
  for (let i = 0; i < 34; i++) {
    const cote = rnd() < 0.5 ? -1 : 1;
    x.fillStyle = `rgba(26,25,25,${0.14 + rnd() * 0.2})`;
    x.beginPath();
    x.ellipse(rnd() * l, h * (0.5 + cote * (0.1 + rnd() * 0.035)), 8 + rnd() * 16, 0.9 + rnd() * 1.2, (rnd() - 0.5) * 0.1, 0, TAU);
    x.fill();
  }
  // Poussière de piste sur les flancs.
  for (let i = 0; i < 60; i++) {
    const haut = rnd() < 0.5;
    const r = 20 + rnd() * 70;
    const [px, py] = [r + rnd() * (l - 2 * r), h * (haut ? 0.2 : 0.8)];
    const g = x.createRadialGradient(px, py, 0, px, py, r);
    g.addColorStop(0, `rgba(150,138,120,${0.05 + rnd() * 0.1})`);
    g.addColorStop(1, "rgba(150,138,120,0)");
    x.fillStyle = g;
    x.fillRect(px - r, py - 40, 2 * r, 80);
  }
  // Chaque flanc se lit depuis son côté de la roue.
  x.fillStyle = "rgba(178,176,172,0.62)";
  x.font = "700 21px system-ui, sans-serif";
  x.textBaseline = "middle";
  for (const sens of [1, -1]) {
    x.save();
    x.translate(0, sens > 0 ? 0 : h);
    x.scale(-1, sens);
    for (const d of [24 - l, 24 - l / 2]) x.fillText(FLANC_PNEU, d, h * 0.19, l / 2 - 20);
    x.restore();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}

// Relief du pneu : nervures moulées des flancs, rides de grainage, bourrelets de
// gomme roulée aux épaules.
export function reliefPneu() {
  const rnd = hasard(2208);
  const N = 256;
  const bruit = Float32Array.from({ length: N }, () => rnd());
  const lisse = (u) => {
    const k = u * N;
    const i = Math.floor(k);
    const f = k - i;
    return bruit[i % N] * (1 - f) + bruit[(i + 1) % N] * f;
  };
  const cran = (v, centre, large) => Math.max(0, 1 - Math.abs(v - centre) / large);
  return relief(512, 192, 1.4, (u, v) => {
    const w = Math.min(v, 1 - v);
    const nervures = [0.115, 0.255, 0.285].reduce((s, c) => s + marche(0, 0.6, cran(w, c, 0.011)), 0);
    const epaule = marche(0.34, 0.375, w) * (1 - marche(0.42, 0.46, w));
    const ride = Math.sin((u * 210 + 5 * lisse((u * 3) % 1) + 9 * w + 3 * lisse((w * 7) % 1)) * TAU) * epaule * (0.3 + lisse((u * 2 + 0.3) % 1));
    const bourrelet = cran(w, 0.362, 0.014) * Math.max(0, lisse((u * 0.5 + w) % 1) * 2.2 - 0.9);
    return nervures * 0.9 + ride * 0.1 + bourrelet * 0.18 + (w > 0.38 ? lisse((v * 11) % 1) * 0.5 : 0);
  });
}

// Plastique rayé de la ceinture, et ses marques de frottement. La toile couvre un
// demi-tour : la ceinture a la même forme à 180°, les angles tombent donc au même
// endroit de la toile pour l'avant et pour l'arrière.
// En abscisse : face 0 à 0,313, angle jusqu'à 0,422, flanc jusqu'à 0,89, angle.
// En ordonnée, part de la section faite depuis le bas de la face intérieure : voir
// SECTION dans ceinture.js.
// La toile porte la teinte finale (matériau blanc) : une rayure claire ne serait pas
// visible si le matériau assombrissait tout.
export function textureCeinture() {
  const rnd = hasard(5309);
  const L = 2048;
  const H = 256;
  const c = document.createElement("canvas");
  c.width = L;
  c.height = H;
  const x = c.getContext("2d");
  x.fillStyle = "#1f1f20";
  x.fillRect(0, 0, L, H);
  for (let i = 0; i < 16000; i++) {
    const v = 22 + Math.floor(rnd() * 20);
    x.fillStyle = `rgba(${v},${v},${v},0.5)`;
    x.fillRect(rnd() * L, rnd() * H, 1 + rnd(), 1);
  }
  const ligne = (v) => (1 - v) * H;
  // Abscisse tirée près des angles et du milieu des flancs, là où l'on touche.
  const contact = () => {
    const t = rnd();
    const [centre, large] = t < 0.34 ? [0.368, 0.075] : t < 0.68 ? [0.945, 0.075] : t < 0.84 ? [0.156, 0.16] : [0.656, 0.2];
    return (centre + (rnd() + rnd() - 1) * large) * L;
  };
  // Rayure effilée aux deux bouts. À cheval sur le bord de la toile, elle est
  // reprise de l'autre côté.
  const trait = (px, py, long, pente, teinte, epais) => {
    x.fillStyle = teinte;
    for (const d of [-L, 0, L]) {
      if (px + long + d < 0 || px + d > L) continue;
      const milieu = px + d + long * 0.4;
      x.beginPath();
      x.moveTo(px + d, py);
      x.quadraticCurveTo(milieu, py + pente * 0.4 - epais, px + long + d, py + pente);
      x.quadraticCurveTo(milieu, py + pente * 0.4 + epais, px + d, py);
      x.fill();
    }
  };
  const voile = (px, py, r, teinte, part) => {
    for (const d of [-L, 0, L]) {
      x.save();
      x.translate(px + d, py);
      x.scale(1, 0.16);
      const g = x.createRadialGradient(0, 0, 0, 0, 0, r);
      g.addColorStop(0, `rgba(${teinte},${part})`);
      g.addColorStop(1, `rgba(${teinte},0)`);
      x.fillStyle = g;
      x.fillRect(-r, -r, r * 2, r * 2);
      x.restore();
    }
  };
  // Rayures légères, partout.
  for (let i = 0; i < 190; i++) {
    const clair = rnd() < 0.7;
    trait(rnd() * L, rnd() * H, 14 + rnd() * 90, (rnd() - 0.5) * 12, clair ? `rgba(150,148,144,${0.08 + rnd() * 0.22})` : `rgba(8,8,8,${0.2 + rnd() * 0.3})`, 0.5 + rnd() * 0.8);
  }
  // Les deux bourrelets de la face touchent en premier : plastique blanchi, puis
  // faisceaux de rayures dans le sens de la marche.
  const BOURRELETS = [[0.52, 0.586], [0.779, 0.832]];
  for (const [v0, v1] of BOURRELETS) {
    for (let i = 0; i < 30; i++) voile(contact(), ligne(v0 + rnd() * (v1 - v0)), 30 + rnd() * 110, "104,102,98", 0.07 + rnd() * 0.13);
    for (let i = 0; i < 60; i++) {
      const px = contact();
      const py = ligne(v0 + rnd() * (v1 - v0));
      const long = 25 + rnd() * 170;
      const n = 2 + Math.floor(rnd() * 6);
      for (let k = 0; k < n; k++) trait(px + (rnd() - 0.5) * 40, py + (rnd() - 0.5) * 9, long * (0.4 + rnd() * 0.6), (rnd() - 0.5) * 2.5, `rgba(168,165,159,${0.08 + rnd() ** 2 * 0.42})`, 0.4 + rnd() * 0.9);
    }
  }
  // Dessus, seule partie vue du cockpit : poussière déposée et rayures de côté.
  for (let i = 0; i < 60; i++) voile(rnd() * L, ligne(0.4 + rnd() * 0.06), 30 + rnd() * 120, "128,116,98", 0.12 + rnd() * 0.16);
  for (let i = 0; i < 260; i++) trait(rnd() < 0.5 ? contact() : rnd() * L, ligne(0.398 + rnd() * 0.065), 8 + rnd() ** 2 * 90, (rnd() - 0.5) * 7, `rgba(172,168,160,${0.1 + rnd() * 0.36})`, 0.4 + rnd() * 0.6);
  // Face intérieure : quelques traces seulement.
  for (let i = 0; i < 90; i++) trait(rnd() * L, ligne(0.05 + rnd() * 0.32), 10 + rnd() * 60, (rnd() - 0.5) * 14, `rgba(120,117,111,${0.1 + rnd() * 0.25})`, 0.4 + rnd() * 0.5);
  // Arête du haut : blanchie par endroits.
  for (let i = 0; i < 40; i++) trait(contact(), ligne(0.478 + rnd() * 0.02), 20 + rnd() * 120, 0, `rgba(140,138,133,${0.1 + rnd() * 0.25})`, 1 + rnd() * 1.6);
  // Peinture rouge et blanche laissée par les blocs du bord de piste.
  for (let i = 0; i < 9; i++) {
    const rouge = i % 3 === 0;
    const [v0, v1] = BOURRELETS[i % 2];
    const px = contact();
    const py = ligne((v0 + v1) / 2);
    for (let k = 0; k < 7; k++) trait(px + rnd() * 30, py + (rnd() - 0.5) * 11, 20 + rnd() * 70, (rnd() - 0.5) * 2, rouge ? `rgba(120,42,34,${0.12 + rnd() * 0.26})` : `rgba(200,198,192,${0.12 + rnd() * 0.26})`, 0.6 + rnd() * 1.2);
  }
  // Poussière de piste, en bas de la face extérieure.
  const sol = x.createLinearGradient(0, ligne(0.8), 0, ligne(0.91));
  sol.addColorStop(0, "rgba(96,86,72,0)");
  sol.addColorStop(1, "rgba(96,86,72,0.4)");
  x.fillStyle = sol;
  x.fillRect(0, ligne(0.91), L, ligne(0.8) - ligne(0.91));
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(2, 1);
  t.anisotropy = 8;
  return t;
}

// Bandes de couleur de la ceinture : rayures où le plastique a blanchi ou noirci,
// multipliées par la couleur du matériau.
export function textureBande() {
  const rnd = hasard(8117);
  const c = document.createElement("canvas");
  c.width = 1024;
  c.height = 64;
  const x = c.getContext("2d");
  x.fillStyle = "#f4f4f4";
  x.fillRect(0, 0, 1024, 64);
  // Surtout des griffures fines et courtes, claires ou grises, en biais léger ; quelques
  // frottements larges laissés par les autres karts.
  const griffe = (px, py, long, pente, teinte, epais) => {
    x.strokeStyle = teinte;
    x.lineWidth = epais;
    for (const d of [0, -1024]) {
      x.beginPath();
      x.moveTo(px + d, py);
      x.lineTo(px + long + d, py + pente);
      x.stroke();
    }
  };
  for (let i = 0; i < 90; i++) griffe(rnd() * 1024, rnd() * 64, 6 + rnd() ** 2 * 50, (rnd() - 0.5) * 22, rnd() < 0.5 ? `rgba(255,255,255,${0.2 + rnd() * 0.5})` : `rgba(110,100,94,${0.1 + rnd() * 0.2})`, 0.4 + rnd() * 0.6);
  for (let i = 0; i < 9; i++) {
    const px = rnd() * 1024;
    const py = 6 + rnd() * 52;
    for (let k = 0; k < 9; k++) griffe(px + rnd() * 24, py + (rnd() - 0.5) * 9, 8 + rnd() * 30, -5 + rnd() * 4, `rgba(40,38,37,${0.08 + rnd() * 0.16})`, 0.8 + rnd() * 1.6);
  }
  // Poussière au bas de la bande, qui lit le haut de la toile.
  const sol = x.createLinearGradient(0, 0, 0, 28);
  sol.addColorStop(0, "rgba(120,104,86,0.22)");
  sol.addColorStop(1, "rgba(120,104,86,0)");
  x.fillStyle = sol;
  x.fillRect(0, 0, 1024, 28);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping;
  t.repeat.set(4, 1);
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

// Toile carrelable de côté N : `partout` dessine une marque autant de fois qu'elle
// touche un bord, pour que les bords se raccordent. Chaque marque va sur la teinte et,
// deux fois moins fine, sur la rugosité.
function carreau(N, fondTeinte, fondRugosite) {
  const toiles = [N, N / 2].map((n) => {
    const c = document.createElement("canvas");
    c.width = c.height = n;
    return c;
  });
  const [x, m] = toiles.map((c) => c.getContext("2d"));
  m.scale(0.5, 0.5);
  [[x, fondTeinte], [m, `rgb(${fondRugosite},${fondRugosite},${fondRugosite})`]].forEach(([k, t]) => {
    k.fillStyle = t;
    k.fillRect(0, 0, N, N);
  });
  const partout = (px, py, r, teintes, dessin) => {
    for (const dx of [-N, 0, N]) {
      for (const dy of [-N, 0, N]) {
        if (px + dx + r < 0 || px + dx - r > N || py + dy + r < 0 || py + dy - r > N) continue;
        [x, m].forEach((k, i) => {
          k.save();
          k.translate(px + dx, py + dy);
          dessin(k, teintes[i]);
          k.restore();
        });
      }
    }
  };
  const gris = (v) => `${v},${v},${v}`;
  return {
    voile(px, py, r, rvb, part, v, etire = 1, a = 0) {
      partout(px, py, r, [rvb, gris(v)], (k, t) => {
        k.rotate(a);
        k.scale(1, etire);
        const g = k.createRadialGradient(0, 0, 0, 0, 0, r);
        g.addColorStop(0, `rgba(${t},${part})`);
        g.addColorStop(0.5, `rgba(${t},${part * 0.55})`);
        g.addColorStop(1, `rgba(${t},0)`);
        k.fillStyle = g;
        k.fillRect(-r, -r, r * 2, r * 2);
      });
    },
    // Arc effilé de longueur `l`, tourné de `a`, creusé de `f`. Les traits fins
    // gardent au moins un pixel et demi de large : c'est l'opacité qui les allège.
    griffe(px, py, l, a, f, epais, rvb, part, v) {
      partout(px, py, l, [rvb, gris(v)], (k, t) => {
        k.rotate(a);
        k.fillStyle = `rgba(${t},${part})`;
        k.beginPath();
        k.moveTo(-l / 2, 0);
        k.quadraticCurveTo(0, f - epais, l / 2, 0);
        k.quadraticCurveTo(0, f + epais, -l / 2, 0);
        k.fill();
      });
    },
    eclat(px, py, r, rvb, part, v, rnd) {
      const pans = Array.from({ length: 7 }, (_, i) => [(i / 7) * TAU, r * (0.5 + rnd() * 0.5)]);
      partout(px, py, r, [rvb, gris(v)], (k, t) => {
        k.fillStyle = `rgba(${t},${part})`;
        k.beginPath();
        for (const [a, d] of pans) k.lineTo(Math.cos(a) * d, Math.sin(a) * d);
        k.fill();
      });
    },
    rendre(metres = 1) {
      const [teinte, rugosite] = toiles.map((c) => {
        const t = new THREE.CanvasTexture(c);
        t.wrapS = t.wrapT = THREE.RepeatWrapping;
        t.repeat.set(1 / metres, 1 / metres);
        t.anisotropy = 4;
        return t;
      });
      teinte.colorSpace = THREE.SRGBColorSpace;
      return { teinte, rugosite };
    },
  };
}

// Plastique orange du nez, des pontons et du carénage, 60 cm par répétition : voile de
// poussière et micro-rayures de nettoyage seulement. L'usure franche est posée là où
// elle se produit, sur les arêtes et autour des vis (voir textureDecor).
export function textureCoque() {
  const rnd = hasard(2741);
  const N = 1024;
  const t = carreau(N, "#c84a04", 118);
  const px = () => rnd() * N;
  for (let i = 0; i < 20; i++) t.voile(px(), px(), 130 + rnd() * 220, "136,92,60", 0.05 + rnd() * 0.09, 175, 0.6, rnd() * 0.6);
  // Le plein des panneaux reste presque net : l'usure est aux arêtes (voir textureDecor).
  for (let i = 0; i < 110; i++) t.griffe(px(), px(), 14 + rnd() * 40, (rnd() - 0.5) * 0.9, (rnd() - 0.5) * 4, 1.5, "236,140,80", 0.04 + rnd() * 0.07, 150);
  for (let i = 0; i < 5; i++) t.griffe(px(), px(), 30 + rnd() ** 2 * 120, (rnd() - 0.5) * 0.8, (rnd() - 0.5) * 16, 1.6 + rnd() * 0.8, "242,176,126", 0.14 + rnd() * 0.22, 190);
  for (let i = 0; i < 4; i++) {
    const [ox, oy, a] = [px(), px(), (rnd() - 0.5) * 0.9];
    for (let k = 0; k < 9; k++) t.griffe(ox + (rnd() - 0.5) * 40, oy + (rnd() - 0.5) * 34, 40 + rnd() * 110, a + (rnd() - 0.5) * 0.2, (rnd() - 0.5) * 8, 1.8 + rnd() * 2.6, "56,38,30", 0.07 + rnd() * 0.14, 240);
  }
  return t.rendre(0.6);
}

// Métaux : toile claire qui multiplie la teinte du matériau. Graisse projetée par la
// chaîne, poussière collée, piqûres de rouille, fines rayures. 25 cm par répétition.
export function textureMetal() {
  const rnd = hasard(5077);
  const N = 512;
  const t = carreau(N, "#e2e1df", 138);
  const px = () => rnd() * N;
  for (let i = 0; i < 34; i++) t.voile(px(), px(), 20 + rnd() * 90, rnd() < 0.55 ? "92,80,66" : "58,54,50", 0.1 + rnd() * 0.28, 225, 0.4 + rnd() * 0.6, rnd() * 3);
  for (let i = 0; i < 260; i++) t.griffe(px(), px(), 8 + rnd() * 46, rnd() * Math.PI, (rnd() - 0.5) * 6, 1.1, rnd() < 0.6 ? "255,255,255" : "84,78,72", 0.12 + rnd() * 0.3, rnd() < 0.5 ? 90 : 200);
  for (let i = 0; i < 90; i++) t.eclat(px(), px(), 0.8 + rnd() * 2.2, rnd() < 0.5 ? "122,74,42" : "52,46,42", 0.3 + rnd() * 0.45, 235, rnd);
  for (let i = 0; i < 16; i++) t.voile(px(), px(), 3 + rnd() * 9, "26,23,21", 0.35 + rnd() * 0.4, 95);
  return t.rendre();
}

// Peinture époxy du cadre : teinte finale, éclats de gravillons jusqu'au métal.
export function textureCadre() {
  const rnd = hasard(6113);
  const N = 512;
  const t = carreau(N, "#3c4046", 74);
  const px = () => rnd() * N;
  for (let i = 0; i < 24; i++) t.voile(px(), px(), 30 + rnd() * 100, "112,98,80", 0.08 + rnd() * 0.2, 210, 0.5, rnd() * 3);
  for (let i = 0; i < 90; i++) t.griffe(px(), px(), 8 + rnd() * 40, rnd() * Math.PI, (rnd() - 0.5) * 5, 1.2, "168,168,166", 0.1 + rnd() * 0.3, 120);
  for (let i = 0; i < 70; i++) {
    const [ox, oy, r] = [px(), px(), 1 + rnd() ** 3 * 5];
    t.eclat(ox, oy, r * 1.35, "88,58,40", 0.55, 190, rnd);
    t.eclat(ox, oy, r, "172,170,165", 0.85, 110, rnd);
  }
  return t.rendre();
}

// Baquet moulé, teinte finale : noir brillant terni par les combinaisons.
export function textureBaquet() {
  const rnd = hasard(1889);
  const N = 512;
  const t = carreau(N, "#1b1c1e", 96);
  const px = () => rnd() * N;
  for (let i = 0; i < 22; i++) t.voile(px(), px(), 40 + rnd() * 120, "74,70,64", 0.06 + rnd() * 0.14, 170, 0.5, rnd() * 3);
  for (let i = 0; i < 60; i++) t.griffe(px(), px(), 8 + rnd() * 36, Math.PI / 2 + (rnd() - 0.5) * 0.8, (rnd() - 0.5) * 3, 1.2, "112,110,106", 0.04 + rnd() * 0.09, 160);
  // Un frottement par endroit : traits courts et parallèles, non des poils épars.
  for (let i = 0; i < 3; i++) {
    const [ox, oy, a] = [px(), px(), Math.PI / 2 + (rnd() - 0.5) * 0.7];
    for (let k = 0; k < 8; k++) t.griffe(ox + (rnd() - 0.5) * 24, oy + (rnd() - 0.5) * 30, 14 + rnd() * 34, a + (rnd() - 0.5) * 0.1, 0, 1.3, "150,147,142", 0.06 + rnd() * 0.1, 190);
  }
  return t.rendre();
}

// Réservoir en polyéthylène : l'ordonnée est la hauteur, de bas en haut. Sous le
// niveau, le carburant se devine, à peine plus jaune, à travers la paroi laiteuse.
// L'abscisse 0,97 est une bande unie, pour les pièces sans niveau.
export const NIVEAU = 0.46;
export function textureReservoir() {
  const rnd = hasard(911);
  const c = document.createElement("canvas");
  c.width = c.height = 256;
  const x = c.getContext("2d");
  const d = x.createLinearGradient(0, 256, 0, 0);
  const n = NIVEAU;
  for (const [v, t] of [[0, "#bfb18a"], [0.1, "#cfc3a0"], [n - 0.05, "#d6ccae"], [n - 0.01, "#d2c7a6"], [n + 0.035, "#e6e2d5"], [n + 0.12, "#ebe8df"], [0.85, "#efede6"], [1, "#f1efe9"]]) d.addColorStop(v, t);
  x.fillStyle = d;
  x.fillRect(0, 0, 256, 256);
  // Doigts sales autour du bouchon, poussière en pied, rayures.
  for (let i = 0; i < 26; i++) {
    const [px, py, r] = [rnd() * 230, rnd() < 0.5 ? rnd() * 50 : 200 + rnd() * 50, 8 + rnd() * 34];
    const g = x.createRadialGradient(px, py, 0, px, py, r);
    g.addColorStop(0, `rgba(66,56,44,${0.03 + rnd() * 0.08})`);
    g.addColorStop(1, "rgba(66,56,44,0)");
    x.fillStyle = g;
    x.fillRect(px - r, py - r, 2 * r, 2 * r);
  }
  for (let i = 0; i < 60; i++) {
    x.strokeStyle = rnd() < 0.5 ? `rgba(255,255,255,${0.1 + rnd() * 0.25})` : `rgba(84,72,56,${0.08 + rnd() * 0.2})`;
    x.lineWidth = 1;
    const [px, py] = [rnd() * 230, rnd() * 256];
    x.beginPath();
    x.moveTo(px, py);
    x.lineTo(px + (rnd() - 0.5) * 40, py + (rnd() - 0.5) * 24);
    x.stroke();
  }
  x.fillStyle = "#d8cfb4";
  x.fillRect(240, 0, 16, 256);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

// Autocollants et usure localisée, sur une seule toile transparente de 1024 pixels :
// numéro et filets du carénage, décor du nez et des pontons, bande d'usure des arêtes,
// auréoles de vis, traces de semelles, étiquette du moteur. `ZONES` donne la place de
// chacun en pixels [x, y, largeur, hauteur].
export const ZONES = {
  carenage: [0, 0, 1024, 400],
  nez: [0, 408, 1024, 192],
  pontonD: [0, 608, 508, 164],
  pontonG: [516, 608, 508, 164],
  arete: [0, 782, 1024, 84],
  vis: [0, 874, 146, 146],
  vis2: [150, 874, 146, 146],
  semelle: [300, 874, 300, 146],
  etiquette: [608, 874, 250, 92],
  plaque: [866, 874, 158, 92],
  jauge: [608, 970, 412, 50],
};
export function textureDecor() {
  const rnd = hasard(3571);
  const N = 1024;
  // Couleurs et opacité sont dessinées à part, puis réunies : ainsi les bords des
  // autocollants ne se frangent pas de noir quand la texture est réduite.
  const [x, a] = [0, 1].map(() => {
    const c = document.createElement("canvas");
    c.width = c.height = N;
    return c.getContext("2d");
  });
  x.fillStyle = "#8d8a85";
  x.fillRect(0, 0, N, N);
  a.fillStyle = "#000";
  a.fillRect(0, 0, N, N);
  const NOIR = "#17191c";
  const BLANC = "#dedcd6";
  const ORANGE = "#c84a04";
  // `dans` : dessine dans une zone, sans en sortir.
  const dans = (nom, f) => {
    const [zx, zy, l, h] = ZONES[nom];
    for (const k of [x, a]) {
      k.save();
      k.beginPath();
      k.rect(zx, zy, l, h);
      k.clip();
      k.translate(zx, zy);
    }
    f(l, h);
    for (const k of [x, a]) k.restore();
  };
  const deux = (f) => [x, a].forEach((k, i) => f(k, i === 1));
  // Film adhésif : polygone plein ; la couleur déborde d'un pixel sous l'opacité.
  const film = (points, teinte, coin = 0) => deux((k, opacite) => {
    k.fillStyle = k.strokeStyle = opacite ? "#fff" : teinte;
    k.lineJoin = "round";
    k.lineWidth = opacite ? Math.max(0.01, coin) : coin + 3;
    k.beginPath();
    points.forEach(([px, py], i) => (i ? k.lineTo(px, py) : k.moveTo(px, py)));
    k.closePath();
    k.fill();
    if (!opacite || coin) k.stroke();
  });
  const texte = (mot, px, py, taille, teinte, angle = 0, italique = false, etroit = 1) => {
    x.save();
    x.translate(px, py);
    x.rotate(angle);
    x.scale(etroit, 1);
    x.fillStyle = teinte;
    x.textAlign = "center";
    x.textBaseline = "middle";
    x.font = `${italique ? "italic " : ""}800 ${taille}px system-ui, sans-serif`;
    x.fillText(mot, 0, 0);
    x.restore();
  };
  const griffe = (px, py, l, ang, f, ep, teinte, part, opacite = null) => deux((k, o) => {
    if (o && opacite === null) return;
    k.save();
    k.translate(px, py);
    k.rotate(ang);
    k.globalAlpha = o ? opacite : part;
    k.fillStyle = o ? (opacite === 0 ? "#000" : "#fff") : teinte;
    if (o && opacite === 0) k.globalAlpha = part;
    k.beginPath();
    k.moveTo(-l / 2, 0);
    k.quadraticCurveTo(0, f - ep, l / 2, 0);
    k.quadraticCurveTo(0, f + ep, -l / 2, 0);
    k.fill();
    k.restore();
  });
  // Vieillissement d'un décor : voile de poussière, griffures claires ou arrachant le
  // film, plus serrées près de `bord(rnd)`, qui tire un point là où l'on frotte.
  const vieillir = (l, h, n, bord) => {
    for (let i = 0; i < 14; i++) {
      const [px, py, r] = [rnd() * l, rnd() * h, 40 + rnd() * 120];
      const g = x.createRadialGradient(px, py, 0, px, py, r);
      g.addColorStop(0, `rgba(126,110,88,${0.05 + rnd() * 0.12})`);
      g.addColorStop(1, "rgba(126,110,88,0)");
      x.fillStyle = g;
      x.fillRect(px - r, py - r, 2 * r, 2 * r);
    }
    for (let i = 0; i < n; i++) {
      const [px, py] = rnd() < 0.85 ? bord() : [rnd() * l, rnd() * h];
      const long = 6 + rnd() ** 2 * 56;
      const ang = (rnd() - 0.5) * 0.9;
      if (rnd() < 0.16) griffe(px, py, long * 0.45, ang, rnd() * 2, 0.9 + rnd() * 0.9, "#6b4a35", 0.4 + rnd() * 0.5, 0);
      else griffe(px, py, long, ang, rnd() * 3, 0.8 + rnd() * 0.7, rnd() < 0.55 ? "#a8a399" : "#57524b", 0.1 + rnd() * 0.26);
    }
  };
  // Petit éclat au bord d'un film : long de `r`, mince, aux bords déchirés.
  const ecaille = (px, py, r) => {
    a.fillStyle = "#000";
    a.beginPath();
    for (let i = 0; i < 13; i++) {
      const d = 0.35 + rnd() * 0.65;
      a.lineTo(px + Math.cos((i / 13) * TAU) * r * d, py + Math.sin((i / 13) * TAU) * r * 0.45 * d);
    }
    a.fill();
  };
  // Mot en lettres bâton droites, tracées : B, D et X ne se confondent pas avec 8 et O
  // même vus de loin. `etire` compense la toile, plus serrée en hauteur qu'en largeur.
  const LETTRES = {
    B: [[[0, 0], [0.5, 0], "q", [0.94, 0], [0.94, 0.25], "q", [0.94, 0.48], [0.5, 0.48], [0, 0.48]], [[0.5, 0.48], "q", [1, 0.48], [1, 0.74], "q", [1, 1], [0.5, 1], [0, 1], [0, 0], [0.1, 0]]],
    D: [[[0, 0], [0.42, 0], "q", [1, 0], [1, 0.36], [1, 0.64], "q", [1, 1], [0.42, 1], [0, 1], [0, 0], [0.1, 0]]],
    X: [[[0.02, 0], [0.98, 1]], [[0.98, 0], [0.02, 1]]],
  };
  const baton = (mot, px, py, haut, teinte, etire) => {
    const [large, pas] = [haut * 0.56, haut * 0.84];
    x.save();
    x.translate(px, py - haut / 2);
    x.scale(etire, 1);
    x.strokeStyle = teinte;
    x.lineWidth = haut * 0.15;
    x.lineJoin = "miter";
    [...mot].forEach((l, i) => {
      const x0 = (i - mot.length / 2) * pas + (pas - large) / 2;
      const p = ([u, v]) => [x0 + u * large, v * haut];
      for (const trait of LETTRES[l]) {
        x.beginPath();
        for (let k = 0; k < trait.length; k++) {
          if (trait[k] === "q") x.quadraticCurveTo(...p(trait[++k]), ...p(trait[++k]));
          else if (k) x.lineTo(...p(trait[k]));
          else x.moveTo(...p(trait[k]));
        }
        x.stroke();
      }
    });
    x.restore();
  };

  // Carénage : l'abscisse descend du haut de l'écran vers le nez, l'ordonnée va de
  // gauche à droite du kart (20 cm de part et d'autre de l'axe).
  dans("carenage", (l, h) => {
    const m = h / 2;
    const mm = h / 300; // pixels par millimètre en travers
    const sym = (pts) => [...pts.map(([px, py]) => [px, m - py * mm]), ...[...pts].reverse().map(([px, py]) => [px, m + py * mm])];
    // Flancs noirs qui descendent en pointe, filet blanc, puis fond du numéro.
    for (const s of [-1, 1]) {
      film([[30, m + s * 104 * mm], [290, m + s * 108 * mm], [470, m + s * 88 * mm], [700, m + s * 62 * mm], [960, m + s * 58 * mm], [960, m + s * 90 * mm], [700, m + s * 104 * mm], [470, m + s * 150 * mm], [30, m + s * 150 * mm]], NOIR);
      film([[318, m + s * 66 * mm], [470, m + s * 62 * mm], [720, m + s * 40 * mm], [935, m + s * 37 * mm], [935, m + s * 47 * mm], [715, m + s * 52 * mm], [470, m + s * 78 * mm], [318, m + s * 84 * mm]], BLANC);
    }
    film(sym([[34, 78], [62, 94], [272, 97], [318, 58], [330, 0]]), BLANC, 6);
    film(sym([[44, 74], [68, 88], [266, 90], [306, 54], [316, 0]]), NOIR, 6);
    texte("35", 166, m, 246, BLANC, -Math.PI / 2, false, 0.9);
    film(sym([[366, 0], [390, 29], [566, 21], [596, 0]]), NOIR);
    texte("BDX", 462, m, 31, BLANC, -Math.PI / 2, true);
    for (const px of [640, 690, 740]) film(sym([[px, 0], [px + 26, 22], [px + 44, 22], [px + 18, 0]]), NOIR);
    vieillir(l, h, 190, () => (rnd() < 0.5 ? [20 + rnd() * 40, m + (rnd() - 0.5) * 240] : [rnd() * l, m + (rnd() < 0.5 ? -1 : 1) * (80 + rnd() * 60)]));
    ecaille(212, m + 139, 5);
  });

  // Nez, lu depuis l'avant : 1,25 m de large, le bord arrière en haut.
  dans("nez", (l, h) => {
    const m = l / 2;
    for (const s of [-1, 1]) {
      const P = (pts) => pts.map(([px, py]) => [m + s * px * 0.81, py * h]);
      film(P([[0, -0.1], [150, -0.1], [118, 1.1], [0, 1.1]]), NOIR);
      film(P([[162, -0.1], [226, -0.1], [330, 1.1], [132, 1.1]]), BLANC);
      film(P([[238, -0.1], [262, -0.1], [372, 1.1], [344, 1.1]]), NOIR);
      film(P([[420, -0.1], [486, -0.1], [556, 1.1], [486, 1.1]]), NOIR);
      film(P([[404, -0.1], [412, -0.1], [478, 1.1], [468, 1.1]]), BLANC);
    }
    texte("LOHÉAC", m, h * 0.725, 35, BLANC, 0, true);
    vieillir(l, h, 170, () => [rnd() * l, h * (0.72 + rnd() * 0.28)]);
  });

  // Pontons, lus depuis l'extérieur : bord intérieur en haut. Le dessin est retourné
  // d'un côté pour que les pointes visent toujours l'avant.
  for (const [nom, s] of [["pontonD", 1], ["pontonG", -1]]) {
    dans(nom, (l, h) => {
      const P = (pts) => pts.map(([px, py]) => [s > 0 ? px * l : (1 - px) * l, py * h]);
      film(P([[-0.1, -0.1], [0.5, -0.1], [0.66, 0.5], [0.58, 1.1], [-0.1, 1.1]]), NOIR);
      film(P([[0.53, -0.1], [0.585, -0.1], [0.745, 0.5], [0.665, 1.1], [0.61, 1.1], [0.69, 0.5]]), BLANC);
      film(P([[0.64, -0.1], [0.67, -0.1], [0.83, 0.5], [0.75, 1.1], [0.72, 1.1], [0.8, 0.5]]), NOIR);
      baton("BDX", (s > 0 ? 0.27 : 0.73) * l, h * 0.46, 64, BLANC, 1.3);
      texte("KARTING", (s > 0 ? 0.27 : 0.73) * l, h * 0.83, 29, ORANGE);
      vieillir(l, h, 120, () => [rnd() * l, h * (rnd() < 0.7 ? 0.8 + rnd() * 0.2 : rnd() * 0.15)]);
      if (s > 0) ecaille(0.41 * l, h - 1, 7);
      else for (const [px, r] of [[0.86, 5], [0.89, 3]]) ecaille(px * l, h - 1, r);
    });
  }

  // Usure d'arête : plastique blanchi et rayé, plus dense au milieu de la bande. Elle
  // se répète dans la longueur.
  dans("arete", (l, h) => {
    const marque = (px, long, py, ep, teinte, part, ang) => {
      for (const d of [-l, 0, l]) griffe(px + d, py, long, ang, 0, ep, teinte, 1, part);
    };
    const pres = () => h * (0.5 + (rnd() + rnd() + rnd() - 1.5) * 0.3);
    for (let i = 0; i < 420; i++) marque(rnd() * l, 10 + rnd() ** 2 * 120, pres(), 0.9 + rnd() * 1.5, rnd() < 0.78 ? "#d9c3b0" : "#4a3f38", 0.14 + rnd() * 0.4, (rnd() - 0.5) * 0.22);
    for (let i = 0; i < 70; i++) marque(rnd() * l, 24 + rnd() * 110, h * (0.5 + (rnd() - 0.5) * 0.1), 1.4 + rnd() * 2.2, "#e0cdbc", 0.35 + rnd() * 0.4, (rnd() - 0.5) * 0.03);
    for (let i = 0; i < 60; i++) marque(rnd() * l, 8 + rnd() * 26, pres(), 1 + rnd(), "#d9c3b0", 0.3, (rnd() - 0.5) * 2.4);
  });
  // Auréole de vis : crasse contre la rondelle, plastique marqué par la clé.
  for (const nom of ["vis", "vis2"]) {
    dans(nom, (l, h) => {
      for (let i = 0; i < 46; i++) {
        const t = rnd() * TAU;
        const d = 31 + rnd() ** 2 * 32;
        griffe(l / 2 + Math.cos(t) * d, h / 2 + Math.sin(t) * d, 8 + rnd() * 22, t + Math.PI / 2 + (rnd() - 0.5) * 0.8, -3, 0.9 + rnd(), rnd() < 0.5 ? "#dcc5b1" : "#3a322c", 1, 0.2 + rnd() * 0.4);
      }
      const g = a.createRadialGradient(l / 2, h / 2, 20, l / 2, h / 2, 50);
      g.addColorStop(0, "rgba(255,255,255,0.75)");
      g.addColorStop(1, "rgba(255,255,255,0)");
      const k = x.createRadialGradient(l / 2, h / 2, 26, l / 2, h / 2, 54);
      k.addColorStop(0, "rgba(48,38,31,1)");
      k.addColorStop(1, "rgba(48,38,31,0)");
      x.fillStyle = k;
      x.fillRect(0, 0, l, h);
      a.fillStyle = g;
      a.fillRect(0, 0, l, h);
    });
  }
  // Semelles : plancher poli et rayé d'avant en arrière, terre sèche.
  dans("semelle", (l, h) => {
    x.fillStyle = "#4f4a42";
    x.fillRect(0, 0, l, h);
    for (let i = 0; i < 12; i++) {
      const [px, py, r] = [l * (0.25 + rnd() * 0.5), h * (0.3 + rnd() * 0.4), 24 + rnd() * 46];
      // Taches étirées dans le sens où le pied glisse.
      a.save();
      a.translate(px, py);
      a.rotate((rnd() - 0.5) * 0.5);
      a.scale(1.9, 0.45);
      const g = a.createRadialGradient(0, 0, 0, 0, 0, r);
      g.addColorStop(0, `rgba(255,255,255,${0.06 + rnd() * 0.09})`);
      g.addColorStop(1, "rgba(255,255,255,0)");
      a.fillStyle = g;
      a.fillRect(-r, -r, 2 * r, 2 * r);
      a.restore();
    }
    // Frottements larges et presque parallèles : la semelle glisse d'avant en arrière.
    for (let i = 0; i < 46; i++) griffe(l * (0.5 + (rnd() + rnd() - 1) * 0.36), h * (0.5 + (rnd() + rnd() - 1) * 0.4), 30 + rnd() * 70, (rnd() - 0.5) * 0.16, 0, 2.5 + rnd() * 4.5, rnd() < 0.5 ? "#6c6760" : "#4d463d", 1, 0.04 + rnd() * 0.07);
  });
  // Jauge du réservoir : 41,2 cm de toile pour 18,2 cm, un trait par litre d'après le
  // volume de la forme, un demi-trait entre deux.
  dans("jauge", (l, h) => {
    x.fillStyle = "#4b4538";
    x.fillRect(0, 0, l, h);
    const litres = [0.026, 0.052, 0.078, 0.105, 0.134, 0.168].map((y) => ((y - 0.0125) / 0.182) * l);
    a.fillStyle = "#e2e2e2";
    litres.forEach((px, i) => {
      a.fillRect(px - 1.8, 2, 3.6, 22);
      if (i) a.fillRect((px + litres[i - 1]) / 2 - 1.2, 2, 2.4, 11);
      a.save();
      a.translate(px, 37);
      a.rotate(Math.PI / 2);
      a.textAlign = "center";
      a.textBaseline = "middle";
      a.font = "700 21px system-ui, sans-serif";
      a.fillText(String(i + 1), 0, 1);
      a.restore();
    });
  });
  // Étiquette de consigne du moteur et plaque du cadre, sans marque.
  dans("etiquette", (l, h) => {
    film([[4, 4], [l - 4, 4], [l - 4, h - 4], [4, h - 4]], "#c9c6be", 4);
    film([[8, 8], [70, 8], [70, h - 8], [8, h - 8]], "#c79a12");
    texte("!", 39, h / 2 + 2, 58, "#1a1a1a");
    texte("MOTEUR CHAUD", 158, 26, 20, "#1a1a1a");
    for (const [i, lg] of [[0, 150], [1, 132], [2, 144]]) {
      x.fillStyle = "#55534f";
      x.fillRect(84, 44 + i * 13, lg, 4);
    }
    vieillir(l, h, 30, () => [rnd() * l, rnd() * h]);
  });
  dans("plaque", (l, h) => {
    film([[4, 4], [l - 4, 4], [l - 4, h - 4], [4, h - 4]], "#a9a8a4", 8);
    texte("N° 35", l / 2, 30, 30, "#2a2a2a");
    texte("DÉCOUVERTE", l / 2, 64, 19, "#2a2a2a");
    vieillir(l, h, 24, () => [rnd() * l, rnd() * h]);
  });

  const rvb = x.getImageData(0, 0, N, N).data;
  const part = a.getImageData(0, 0, N, N).data;
  // Image de bas en haut, comme l'attend WebGL pour un tableau de données.
  const donnees = new Uint8Array(N * N * 4);
  for (let y = 0; y < N; y++) {
    for (let i = 0; i < N; i++) {
      const o = (y * N + i) * 4;
      const d = ((N - 1 - y) * N + i) * 4;
      donnees[d] = rvb[o];
      donnees[d + 1] = rvb[o + 1];
      donnees[d + 2] = rvb[o + 2];
      donnees[d + 3] = part[o];
    }
  }
  const t = new THREE.DataTexture(donnees, N, N);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 8;
  t.needsUpdate = true;
  return t;
}

// Décor peint du casque, déplié : l'avant au milieu, la nuque aux deux bords, le
// cou en bas. Dessin d'origine, symétrique.
export function textureCasque() {
  const rnd = hasard(351);
  const [L, H] = [1536, 768];
  const c = document.createElement("canvas");
  c.width = L;
  c.height = H;
  const x = c.getContext("2d");
  x.fillStyle = "#e9ecec";
  x.fillRect(0, 0, L, H);
  // Forme donnée à droite par [angle depuis l'avant, rang de la coupe], lissée
  // puis recopiée à gauche.
  const forme = (points, teinte) => {
    for (const cote of [-1, 1]) {
      const p = points.map(([az, v]) => [L / 2 + (cote * az * L) / (Math.PI * 2), (1 - v) * H]);
      const milieu = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      x.fillStyle = teinte;
      x.beginPath();
      x.moveTo(...milieu(p.at(-1), p[0]));
      p.forEach((q, i) => x.quadraticCurveTo(...q, ...milieu(q, p[(i + 1) % p.length])));
      x.fill();
    }
  };
  const NUIT = "#1b2430";
  const ORANGE = "#d2570a";
  const GRIS = "#9aa3aa";
  // Calotte sombre qui descend en pointe vers la nuque, liseré orange. Ses bords
  // passent au-dessus des prises d'air et sous l'aileron : un motif qui traverse
  // une pièce en relief se décale dès qu'on le regarde de biais.
  forme([[-0.3, 1.1], [-0.3, 0.835], [0.1, 0.83], [0.5, 0.84], [1.0, 0.85], [1.5, 0.79], [1.85, 0.53], [2.6, 0.45], [3.4, 0.34], [3.4, 1.1]], ORANGE);
  forme([[-0.3, 1.1], [-0.3, 0.868], [0.1, 0.863], [0.5, 0.873], [1.05, 0.883], [1.62, 0.82], [1.95, 0.585], [2.65, 0.515], [3.4, 0.41], [3.4, 1.1]], NUIT);
  x.fillStyle = NUIT;
  x.fillRect(0, 0, L, H * 0.06); // le sommet, où toutes les colonnes se rejoignent
  forme([[1.0, 0.94], [1.7, 0.9], [2.5, 0.72], [3.3, 0.6], [3.3, 0.64], [2.5, 0.765], [1.7, 0.925]], ORANGE);
  // Flèche des joues, du pivot de visière vers la nuque.
  forme([[0.3, 0.13], [0.9, 0.16], [1.7, 0.3], [2.3, 0.42], [3.3, 0.24], [3.3, 0.12], [2.2, 0.22], [1.4, 0.13], [0.8, 0.08]], NUIT);
  forme([[0.42, 0.2], [1.0, 0.235], [1.75, 0.375], [2.25, 0.465], [1.9, 0.36], [1.1, 0.195]], ORANGE);
  forme([[1.62, 0.44], [2.0, 0.53], [2.5, 0.43], [3.3, 0.285], [3.3, 0.265], [2.45, 0.4], [2.0, 0.495]], GRIS);
  // Bas de coque noir, comme un jonc peint.
  x.fillStyle = "#15181c";
  x.fillRect(0, H * 0.95, L, H * 0.05);
  // Vie du casque : impacts de gravillons devant, micro-rayures partout.
  for (let i = 0; i < 90; i++) {
    const px = L / 2 + (rnd() + rnd() - 1) * L * 0.22;
    const py = H * (0.25 + rnd() * 0.62);
    x.fillStyle = `rgba(60,58,56,${0.15 + rnd() * 0.35})`;
    x.beginPath();
    x.ellipse(px, py, 0.5 + rnd() * 1.1, 0.5 + rnd() * 0.8, rnd() * 3, 0, Math.PI * 2);
    x.fill();
  }
  for (let i = 0; i < 160; i++) {
    const px = rnd() * L;
    const py = H * (0.2 + rnd() * 0.73);
    const a = rnd() * Math.PI;
    const l = 8 + rnd() * 34;
    x.strokeStyle = `rgba(${rnd() < 0.5 ? "255,255,255" : "90,92,96"},${0.05 + rnd() * 0.12})`;
    x.lineWidth = 0.8;
    x.beginPath();
    x.moveTo(px, py);
    x.lineTo(px + Math.cos(a) * l, py + Math.sin(a) * l);
    x.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}
