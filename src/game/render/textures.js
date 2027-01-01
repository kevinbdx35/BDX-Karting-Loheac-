// Textures générées dans le navigateur : aucune image à télécharger, aucun
// droit d'auteur à vérifier.

import * as THREE from "three";

// Générateur pseudo-aléatoire reproductible.
export function hasard(graine) {
  let a = graine >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function toile(largeur, hauteur) {
  const c = document.createElement("canvas");
  c.width = largeur;
  c.height = hauteur;
  return [c, c.getContext("2d")];
}

function finir(canvas, { repeter = true, anisotropie = 8 } = {}) {
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  if (repeter) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = anisotropie;
  return t;
}

// Mouchetis : petits points clairs et sombres sur un fond uni.
function moucheter(ctx, taille, rnd, nombre, couleurs, rayonMax) {
  for (let i = 0; i < nombre; i++) {
    ctx.fillStyle = couleurs[Math.floor(rnd() * couleurs.length)];
    const r = 0.4 + rnd() * rayonMax;
    ctx.beginPath();
    ctx.arc(rnd() * taille, rnd() * taille, r, 0, Math.PI * 2);
    ctx.fill();
  }
}

export function creerTextures(anisotropie) {
  const rnd = hasard(35550);

  // Asphalte : gris moyen, granulats, quelques traces plus sombres.
  const [ca, a] = toile(512, 512);
  a.fillStyle = "#56585a";
  a.fillRect(0, 0, 512, 512);
  moucheter(a, 512, rnd, 9000, ["#636567", "#4b4d4f", "#6d6f70", "#444648", "#5d5f61"], 1.3);
  a.globalAlpha = 0.05;
  for (let i = 0; i < 40; i++) {
    a.fillStyle = rnd() > 0.5 ? "#2c2d2e" : "#808284";
    a.fillRect(rnd() * 512, 0, 6 + rnd() * 30, 512);
  }
  a.globalAlpha = 1;
  const asphalte = finir(ca, { anisotropie });

  // Herbe : deux tons de vert, brins clairs.
  const [ch, h] = toile(512, 512);
  h.fillStyle = "#4f7a35";
  h.fillRect(0, 0, 512, 512);
  h.globalAlpha = 0.35;
  for (let i = 0; i < 60; i++) {
    h.fillStyle = rnd() > 0.5 ? "#5e8a3c" : "#456d30";
    h.beginPath();
    h.arc(rnd() * 512, rnd() * 512, 20 + rnd() * 60, 0, Math.PI * 2);
    h.fill();
  }
  h.globalAlpha = 1;
  moucheter(h, 512, rnd, 12000, ["#5f8f3d", "#446b2e", "#6b9a45", "#3d6229", "#587f3a"], 1.1);
  const herbe = finir(ch, { anisotropie });

  // Barrière en éléments rouges et blancs (un motif de 2 m).
  const [cb, b] = toile(128, 32);
  b.fillStyle = "#c9352b";
  b.fillRect(0, 0, 64, 32);
  b.fillStyle = "#ecebe6";
  b.fillRect(64, 0, 64, 32);
  b.fillStyle = "rgba(0,0,0,0.22)";
  b.fillRect(0, 26, 128, 6);
  b.fillRect(62, 0, 2, 32);
  b.fillRect(126, 0, 2, 32);
  const barriere = finir(cb, { anisotropie });

  // Damier de la ligne de départ.
  const [cd, d] = toile(64, 32);
  for (let i = 0; i < 8; i++) {
    for (let j = 0; j < 4; j++) {
      d.fillStyle = (i + j) % 2 ? "#f1f1ee" : "#161718";
      d.fillRect(i * 8, j * 8, 8, 8);
    }
  }
  const damier = finir(cd, { anisotropie });
  damier.magFilter = THREE.NearestFilter;

  // Ciel breton : bleu pâle, voile clair à l'horizon, nuages épars.
  const [cc, c] = toile(2048, 1024);
  const degrade = c.createLinearGradient(0, 0, 0, 1024);
  degrade.addColorStop(0, "#3f77b8");
  degrade.addColorStop(0.32, "#7fabd6");
  degrade.addColorStop(0.47, "#c3d8e8");
  degrade.addColorStop(0.5, "#d9e4ea");
  degrade.addColorStop(0.51, "#a9b9a6");
  degrade.addColorStop(1, "#6d7f63");
  c.fillStyle = degrade;
  c.fillRect(0, 0, 2048, 1024);
  for (let i = 0; i < 70; i++) {
    const x = rnd() * 2048;
    const y = 150 + rnd() * 300;
    const l = 90 + rnd() * 220;
    const echelle = 0.25 + (y / 450) * 0.3;
    for (let k = 0; k < 7; k++) {
      const px = x + (rnd() - 0.5) * l;
      const py = y + (rnd() - 0.5) * l * 0.12;
      const r = l * (0.18 + rnd() * 0.22);
      const g = c.createRadialGradient(px, py, 0, px, py, r);
      g.addColorStop(0, "rgba(255,255,255,0.55)");
      g.addColorStop(1, "rgba(255,255,255,0)");
      c.fillStyle = g;
      c.save();
      c.translate(px, py);
      c.scale(1, echelle);
      c.translate(-px, -py);
      c.beginPath();
      c.arc(px, py, r, 0, Math.PI * 2);
      c.fill();
      c.restore();
    }
  }
  const ciel = finir(cc, { repeter: false, anisotropie: 1 });
  ciel.mapping = THREE.EquirectangularReflectionMapping;

  return { asphalte, herbe, barriere, damier, ciel, couleurHorizon: 0xd3dfe6 };
}
