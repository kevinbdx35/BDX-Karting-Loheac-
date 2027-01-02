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

// Plastique orange du nez, des pontons et du carénage, un mètre par répétition :
// micro-rayures de nettoyage, griffures, gomme et poussière. Les bords se raccordent.
// Rend la teinte et, deux fois moins fine, la rugosité : 0,48 pour le plastique,
// plus forte sous la poussière, les griffures et surtout la gomme.
export function textureCoque() {
  const rnd = hasard(2741);
  const N = 1024;
  const [toile, mate] = [N, N / 2].map((n) => {
    const c = document.createElement("canvas");
    c.width = c.height = n;
    return c;
  });
  const [x, m] = [toile, mate].map((c) => c.getContext("2d"));
  m.scale(0.5, 0.5);
  x.fillStyle = "#ce5206";
  m.fillStyle = "rgb(122,122,122)";
  for (const k of [x, m]) k.fillRect(0, 0, N, N);
  // Dessine neuf fois la même marque, décalée d'une toile, si elle touche un bord.
  // `dessin` reçoit la toile et la teinte à y employer.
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
  const voile = (r, rvb, part, etire = 1) => {
    const a = rnd() * 0.6;
    partout(rnd() * N, rnd() * N, r, [rvb, gris(190)], (k, t) => {
      k.rotate(a);
      k.scale(1, etire);
      const g = k.createRadialGradient(0, 0, 0, 0, 0, r);
      g.addColorStop(0, `rgba(${t},${part})`);
      g.addColorStop(1, `rgba(${t},0)`);
      k.fillStyle = g;
      k.fillRect(-r, -r, r * 2, r * 2);
    });
  };
  // Arc effilé de longueur `l`, tourné de `a`, creusé de `f` ; `v` : rugosité.
  const griffe = (px, py, l, a, f, epais, rvb, part, v) => partout(px, py, l, [rvb, gris(v)], (k, t) => {
    k.rotate(a);
    k.fillStyle = `rgba(${t},${part})`;
    k.beginPath();
    k.moveTo(-l / 2, 0);
    k.quadraticCurveTo(0, f - epais, l / 2, 0);
    k.quadraticCurveTo(0, f + epais, -l / 2, 0);
    k.fill();
  });
  for (let i = 0; i < 26; i++) voile(70 + rnd() * 130, "150,104,70", 0.05 + rnd() * 0.1, 0.6);
  // Micro-rayures, dans tous les sens.
  for (let i = 0; i < 900; i++) griffe(rnd() * N, rnd() * N, 10 + rnd() * 46, rnd() * Math.PI, (rnd() - 0.5) * 8, 0.4 + rnd() * 0.3, "238,150,92", 0.08 + rnd() * 0.2, 180);
  // Griffures franches, plutôt dans le sens de la marche.
  for (let i = 0; i < 70; i++) griffe(rnd() * N, rnd() * N, 24 + rnd() ** 2 * 170, (rnd() - 0.5) * 1.1, (rnd() - 0.5) * 14, 0.5 + rnd() * 0.9, "246,190,146", 0.25 + rnd() * 0.45, 200);
  // Traînées de gomme, groupées.
  for (let i = 0; i < 7; i++) {
    const px = rnd() * N;
    const py = rnd() * N;
    const a = (rnd() - 0.5) * 0.9;
    for (let k = 0; k < 8; k++) griffe(px + (rnd() - 0.5) * 26, py + (rnd() - 0.5) * 20, 26 + rnd() * 60, a + (rnd() - 0.5) * 0.2, (rnd() - 0.5) * 5, 0.8 + rnd() * 1.6, "52,38,32", 0.1 + rnd() * 0.22, 250);
  }
  const [teinte, rugosite] = [toile, mate].map((c) => {
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 8;
    return t;
  });
  teinte.colorSpace = THREE.SRGBColorSpace;
  return { teinte, rugosite };
}
