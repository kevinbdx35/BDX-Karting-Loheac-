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

  // Asphalte : enrobé gris, granulats fins, plaques de bitume plus sombres
  // ou plus claires, traînées dans le sens du roulage.
  const T = 1024;
  const [ca, a] = toile(T, T);
  a.fillStyle = "#505254";
  a.fillRect(0, 0, T, T);
  a.globalAlpha = 0.16;
  for (let i = 0; i < 46; i++) {
    a.fillStyle = rnd() > 0.55 ? "#3b3d3f" : "#65676a";
    const r = 40 + rnd() * 150;
    const px = rnd() * T;
    const py = rnd() * T;
    // Dessinées aussi de l'autre côté des bords, pour que la texture se répète sans couture.
    for (const dx of [-T, 0, T]) {
      for (const dy of [-T, 0, T]) {
        a.beginPath();
        a.ellipse(px + dx, py + dy, r, r * (0.5 + rnd() * 0.9), rnd() * 3, 0, Math.PI * 2);
        a.fill();
      }
    }
  }
  a.globalAlpha = 1;
  moucheter(a, T, rnd, 52000, ["#606264", "#47494b", "#6b6d6f", "#3f4143", "#585a5c", "#77797a", "#343638"], 1.15);
  moucheter(a, T, rnd, 1400, ["#8a8c8d", "#2a2b2c", "#7d7a72"], 1.9);
  a.globalAlpha = 0.045;
  for (let i = 0; i < 90; i++) {
    a.fillStyle = rnd() > 0.5 ? "#1f2021" : "#8a8c8e";
    a.fillRect(rnd() * T, 0, 3 + rnd() * 26, T);
  }
  a.globalAlpha = 1;
  const asphalte = finir(ca, { anisotropie });

  // Gomme déposée sur la trajectoire : deux bandes sombres (les roues) aux
  // bords fondus, irrégulières dans la longueur. Sert de masque d'opacité.
  const [cg, g2] = toile(128, 512);
  g2.fillStyle = "#000";
  g2.fillRect(0, 0, 128, 512);
  for (let y = 0; y < 512; y += 2) {
    const force = 0.5 + 0.5 * Math.sin(y * 0.049) * Math.sin(y * 0.0123 + 1) + (rnd() - 0.5) * 0.25;
    for (const centre of [38, 90]) {
      const l = 26 + rnd() * 5;
      const d = g2.createLinearGradient(centre - l, 0, centre + l, 0);
      const v = Math.round(255 * Math.max(0.12, Math.min(1, 0.45 + 0.5 * force)));
      d.addColorStop(0, "rgba(0,0,0,0)");
      d.addColorStop(0.5, `rgb(${v},${v},${v})`);
      d.addColorStop(1, "rgba(0,0,0,0)");
      g2.fillStyle = d;
      g2.fillRect(centre - l, y, l * 2, 2);
    }
  }
  const gomme = finir(cg, { anisotropie });
  gomme.colorSpace = THREE.NoColorSpace;

  // Peinture routière usée : masque d'opacité (blanc = peinture, noir =
  // asphalte à nu). Écaillures, bords mangés, passages de roues en travers.
  const [cp, p2] = toile(64, 1024);
  p2.fillStyle = "#e2e2e2";
  p2.fillRect(0, 0, 64, 1024);
  for (let i = 0; i < 2600; i++) {
    const v = Math.floor(rnd() * 130);
    p2.fillStyle = `rgba(${v},${v},${v},${0.25 + rnd() * 0.5})`;
    p2.fillRect(rnd() * 64, rnd() * 1024, 1 + rnd() * 3, 1 + rnd() * 4);
  }
  for (let i = 0; i < 16; i++) {
    const y = rnd() * 1024;
    const l = 14 + rnd() * 50;
    const usee = p2.createLinearGradient(0, y - l, 0, y + l);
    usee.addColorStop(0, "rgba(40,40,40,0)");
    usee.addColorStop(0.5, `rgba(40,40,40,${0.25 + rnd() * 0.35})`);
    usee.addColorStop(1, "rgba(40,40,40,0)");
    p2.fillStyle = usee;
    p2.fillRect(0, y - l, 64, l * 2);
  }
  for (let y = 0; y < 1024; y += 3) {
    p2.fillStyle = "rgba(0,0,0,0.85)";
    p2.fillRect(0, y, 1 + rnd() * 5, 3);
    p2.fillRect(63 - rnd() * 5, y, 6, 3);
  }
  const peinture = finir(cp, { anisotropie });
  peinture.colorSpace = THREE.NoColorSpace;

  // Vibreur : quatre dents par répétition (crête claire, creux sali), chacune
  // usée différemment. Multipliée par la couleur rouge ou blanche du bloc.
  const [cv, v2] = toile(128, 256);
  for (let k = 0; k < 4; k++) {
    const dent = v2.createLinearGradient(0, k * 64, 0, k * 64 + 64);
    dent.addColorStop(0, "#8f8f8f");
    dent.addColorStop(0.2, "#f4f4f4");
    dent.addColorStop(0.62, "#e9e9e9");
    dent.addColorStop(1, "#7b7b7b");
    v2.fillStyle = dent;
    v2.fillRect(0, k * 64, 128, 64);
  }
  for (let i = 0; i < 1500; i++) {
    v2.fillStyle = ["rgba(60,60,60,0.35)", "rgba(255,255,255,0.3)", "rgba(40,40,40,0.25)"][Math.floor(rnd() * 3)];
    v2.fillRect(rnd() * 128, rnd() * 256, 0.6 + rnd() * 2.2, 0.6 + rnd() * 2.2);
  }
  // Éclats de peinture : plaques irrégulières où le béton sali apparaît.
  for (let i = 0; i < 26; i++) {
    const cx = Math.pow(rnd(), 1.5) * 128;
    const cy = rnd() * 256;
    v2.fillStyle = `rgba(95,92,88,${0.3 + rnd() * 0.35})`;
    for (let k = 0; k < 9; k++) v2.fillRect(cx + (rnd() - 0.5) * 16, cy + (rnd() - 0.5) * 11, 2 + rnd() * 6, 1 + rnd() * 4);
  }
  // Le passage des roues salit surtout la partie proche de la piste.
  const usure = v2.createLinearGradient(0, 0, 128, 0);
  usure.addColorStop(0, "rgba(35,35,35,0.5)");
  usure.addColorStop(0.55, "rgba(35,35,35,0.16)");
  usure.addColorStop(1, "rgba(35,35,35,0)");
  v2.fillStyle = usure;
  v2.fillRect(0, 0, 128, 256);
  const vibreur = finir(cv, { anisotropie });

  // Grillage : mailles en losange sur fond transparent.
  const [cm, m2] = toile(64, 64);
  m2.strokeStyle = "rgba(150,156,160,0.95)";
  m2.lineWidth = 3.2;
  for (const sens of [1, -1]) {
    for (let k = -2; k <= 2; k++) {
      m2.beginPath();
      m2.moveTo(k * 32 - 32, sens > 0 ? -32 : 96);
      m2.lineTo(k * 32 + 96, sens > 0 ? 96 : -32);
      m2.stroke();
    }
  }
  const grillage = finir(cm, { anisotropie });

  // Bardage métallique des bâtiments : nervures verticales.
  const [cr, r2] = toile(64, 64);
  r2.fillStyle = "#e6e6e6";
  r2.fillRect(0, 0, 64, 64);
  for (let x = 0; x < 64; x += 16) {
    const d = r2.createLinearGradient(x, 0, x + 16, 0);
    d.addColorStop(0, "rgba(0,0,0,0.28)");
    d.addColorStop(0.18, "rgba(255,255,255,0.2)");
    d.addColorStop(0.6, "rgba(0,0,0,0)");
    d.addColorStop(1, "rgba(0,0,0,0.2)");
    r2.fillStyle = d;
    r2.fillRect(x, 0, 16, 64);
  }
  moucheter(r2, 64, rnd, 60, ["rgba(90,80,70,0.12)"], 2.5);
  const bardage = finir(cr, { anisotropie });

  // Horizon lointain : ligne de bocage aux cimes irrégulières, transparente au-dessus.
  const [cl, l2] = toile(2048, 128);
  for (const [base, teinte, amplitude] of [[70, "#7d9490", 30], [88, "#5f7c66", 24], [104, "#4a6a4a", 16]]) {
    l2.fillStyle = teinte;
    l2.beginPath();
    l2.moveTo(0, 128);
    const depart = base - rnd() * amplitude;
    let y = depart;
    for (let x = 0; x <= 2048; x += 6) {
      y += (rnd() - 0.5) * 7;
      y = Math.max(base - amplitude, Math.min(base, y));
      // Raccord : les derniers pas reviennent à la hauteur de départ.
      const fin = x > 1900 ? (x - 1900) / 148 : 0;
      l2.lineTo(x, y * (1 - fin) + depart * fin);
    }
    l2.lineTo(2048, 128);
    l2.fill();
  }
  const lointain = finir(cl, { anisotropie: 2 });
  lointain.wrapT = THREE.ClampToEdgeWrapping;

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

  // Barrière en éléments de plastique rouges et blancs d'un mètre. L'image
  // couvre 8 m, pour que les traces d'usure ne se répètent pas à vue d'œil.
  const M = 128; // pixels par mètre
  const [cb, b] = toile(8 * M, 96);
  for (let i = 0; i < 8; i++) {
    const px = i * M;
    // Plastique passé au soleil : chaque élément a vieilli à sa façon.
    b.fillStyle = i % 2 ? `hsl(45, 9%, ${79 + rnd() * 7}%)` : `hsl(${3 + rnd() * 4}, ${56 + rnd() * 8}%, ${37 + rnd() * 6}%)`;
    b.fillRect(px, 0, M, 96);
    // Renfoncement moulé : arête haute à l'ombre, arête basse éclairée.
    b.fillStyle = "rgba(0,0,0,0.1)";
    b.fillRect(px + 16, 22, M - 32, 40);
    b.fillStyle = "rgba(0,0,0,0.3)";
    b.fillRect(px + 16, 22, M - 32, 3);
    b.fillRect(px + 16, 22, 2, 40);
    b.fillStyle = "rgba(255,255,255,0.28)";
    b.fillRect(px + 16, 60, M - 32, 2);
    b.fillRect(px + 2, 0, M - 4, 2);
    // Joint entre deux éléments.
    b.fillStyle = "rgba(12,10,9,0.8)";
    b.fillRect(px - 1, 0, 3, 96);
  }
  // Traces de gomme et rayures laissées par les contacts.
  for (let i = 0; i < 34; i++) {
    const px = rnd() * 8 * M;
    const py = 34 + rnd() * 48;
    const l = 20 + rnd() * 110;
    b.strokeStyle = rnd() < 0.7 ? `rgba(24,22,21,${0.12 + rnd() * 0.3})` : `rgba(235,230,220,${0.15 + rnd() * 0.25})`;
    b.lineWidth = 0.8 + rnd() * 3.4;
    b.beginPath();
    b.moveTo(px, py);
    b.quadraticCurveTo(px + l / 2, py + (rnd() - 0.5) * 9, px + l, py + (rnd() - 0.5) * 12);
    b.stroke();
  }
  // Coulures sous le rebord, et terre projetée en bas.
  for (let i = 0; i < 90; i++) {
    b.fillStyle = `rgba(70,62,48,${0.03 + rnd() * 0.09})`;
    b.fillRect(rnd() * 8 * M, 0, 1 + rnd() * 4, 14 + rnd() * 60);
  }
  const boue = b.createLinearGradient(0, 96, 0, 50);
  boue.addColorStop(0, "rgba(88,76,54,0.8)");
  boue.addColorStop(0.35, "rgba(96,84,60,0.34)");
  boue.addColorStop(1, "rgba(96,84,60,0)");
  b.fillStyle = boue;
  b.fillRect(0, 50, 8 * M, 46);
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

  return { asphalte, herbe, barriere, damier, ciel, gomme, peinture, vibreur, grillage, bardage, lointain, couleurHorizon: 0xd3dfe6, photos: {} };
}
