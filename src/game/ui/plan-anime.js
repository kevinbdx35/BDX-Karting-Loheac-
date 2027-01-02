// Faisceau lumineux qui parcourt le plan du circuit, sur la page d'accueil : les
// deux bords de la piste s'allument au passage et s'éteignent peu à peu.
//
// Seule la portion allumée est tracée. Le halo est une file de taches de lumière
// peintes d'avance : aucun flou à calculer pendant l'animation.

const TOUR = 6.5; // durée d'un tour (s)
const ATTENTE = 1; // le tracé finit d'abord de se dessiner (s)
const TRAINEE = 0.19; // part du tour encore éclairée derrière l'avant
const FRONT = 0.009; // part du tour en blanc, tout à l'avant
const MARGE = 28; // débord du halo autour du plan (px)
// Largeurs en mètres, à l'échelle du plan : celle de la chaussée et celle qui
// en éclaire les deux bords.
const CHAUSSEE = 9;
const BORDS = 12.5;
const TEINTE = 0.24; // couleur laissée sur la chaussée
const RAYON = 17; // portée du halo

// `temps` : part du temps écoulé à chaque part égale du tour (voir allure.js).
export function animerPlan(figure, temps) {
  const svg = figure.querySelector("svg");
  const canvas = figure.querySelector("canvas");
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  // Un point sur trois suffit : un tous les six mètres environ.
  const points = (svg.querySelector("path").getAttribute("d").match(/-?[\d.]+ -?[\d.]+/g) ?? []).map((p) => p.split(" ").map(Number)).filter((_, i) => i % 3 === 0);
  const n = points.length;
  const style = getComputedStyle(document.documentElement);
  const accent = style.getPropertyValue("--accent").trim();
  const clair = style.getPropertyValue("--text").trim();
  const calme = window.matchMedia("(prefers-reduced-motion: reduce)");

  // Tache de lumière : dégradé rond, vif au centre, nul au bord.
  const tache = document.createElement("canvas");
  tache.width = tache.height = 64;
  {
    const c = tache.getContext("2d");
    const d = c.createRadialGradient(32, 32, 0, 32, 32, 32);
    for (let k = 0; k <= 8; k++) d.addColorStop(k / 8, `rgb(0 0 0 / ${Math.pow(1 - (k / 8) ** 2, 2)})`);
    c.fillStyle = d;
    c.fillRect(0, 0, 64, 64);
    c.globalCompositeOperation = "source-in";
    c.fillStyle = accent;
    c.fillRect(0, 0, 64, 64);
  }

  let visible = false;
  let image = 0;
  let avant = 0;
  let horloge = 0;

  function cadrer() {
    const l = svg.clientWidth || svg.getBoundingClientRect().width;
    const h = svg.clientHeight || svg.getBoundingClientRect().height;
    if (!l || !h) return;
    const densite = Math.min(2, window.devicePixelRatio || 1);
    canvas.style.width = `${l + 2 * MARGE}px`;
    canvas.style.height = `${h + 2 * MARGE}px`;
    canvas.width = Math.round((l + 2 * MARGE) * densite);
    canvas.height = Math.round((h + 2 * MARGE) * densite);
    // Même cadrage que le SVG : tracé entier, centré.
    const v = svg.viewBox.baseVal;
    const e = Math.min(l / v.width, h / v.height);
    ctx.setTransform(e * densite, 0, 0, e * densite, (MARGE + (l - v.width * e) / 2 - v.x * e) * densite, (MARGE + (h - v.height * e) / 2 - v.y * e) * densite);
    ctx.lineJoin = "round";
  }

  // Position sur le tour (0 à 1) pour une part `t` du temps.
  function position(t) {
    let k = 1;
    while (k < temps.length - 1 && temps[k] < t) k++;
    return (k - 1 + (t - temps[k - 1]) / (temps[k] - temps[k - 1])) / (temps.length - 1);
  }
  function point(s) {
    const f = (((s % 1) + 1) % 1) * n;
    const i = Math.floor(f) % n;
    const a = points[i];
    const b = points[(i + 1) % n];
    const k = f - Math.floor(f);
    return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];
  }
  function tracer(de, a, largeur, opacite) {
    ctx.globalAlpha = opacite;
    ctx.lineWidth = largeur;
    ctx.beginPath();
    ctx.moveTo(...point(de));
    for (let i = Math.floor(de * n) + 1; i < a * n; i++) ctx.lineTo(...points[((i % n) + n) % n]);
    ctx.lineTo(...point(a));
    ctx.stroke();
  }

  function dessiner(tete) {
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.restore();
    const taches = 60;
    for (let k = 1; k <= taches; k++) {
      const [x, y] = point(tete - TRAINEE * (1 - k / taches));
      ctx.globalAlpha = 0.13 * Math.pow(k / taches, 1.6);
      ctx.drawImage(tache, x - RAYON, y - RAYON, 2 * RAYON, 2 * RAYON);
    }
    // Les bords : traits entiers superposés, de plus en plus courts et tous
    // arrêtés à l'avant. Le dégradé se fait sans raccord.
    const couches = 16;
    ctx.strokeStyle = accent;
    for (let k = 1; k <= couches; k++) tracer(tete - TRAINEE * (k / couches), tete, BORDS, 0.17);
    // La chaussée reste sombre, à peine teintée.
    ctx.globalCompositeOperation = "destination-out";
    tracer(tete - TRAINEE, tete, CHAUSSEE, 1 - TEINTE);
    // L'avant, en blanc sur les deux bords.
    ctx.globalCompositeOperation = "source-over";
    ctx.strokeStyle = clair;
    tracer(tete - FRONT, tete, BORDS + 0.5, 1);
    ctx.globalCompositeOperation = "destination-out";
    tracer(tete - FRONT, tete, CHAUSSEE, 1);
    ctx.globalCompositeOperation = "source-over";
    ctx.strokeStyle = accent;
    tracer(tete - FRONT, tete, CHAUSSEE, TEINTE);
    ctx.globalAlpha = 1;
  }

  function boucle(t) {
    horloge += Math.min(0.1, (t - avant) / 1000);
    avant = t;
    if (horloge > ATTENTE) {
      canvas.style.opacity = String(Math.min(1, (horloge - ATTENTE) / 0.4));
      dessiner(position(((horloge - ATTENTE) / TOUR) % 1));
    }
    image = requestAnimationFrame(boucle);
  }
  function actualiser() {
    cancelAnimationFrame(image);
    image = 0;
    canvas.hidden = calme.matches;
    if (!visible || calme.matches) return;
    avant = performance.now();
    image = requestAnimationFrame(boucle);
  }

  new ResizeObserver(cadrer).observe(svg);
  cadrer();
  // Rien ne tourne quand le plan est hors écran, ni en jeu (accueil masqué).
  new IntersectionObserver(([vue]) => {
    visible = vue.isIntersecting;
    figure.toggleAttribute("data-arret", !visible);
    actualiser();
  }).observe(svg);
  calme.addEventListener("change", actualiser);
}
