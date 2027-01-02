// Volant : jante gainée de cuir cousu, platine en aluminium brossé, moyeu anodisé
// noir, visserie et boîtier du tableau de bord avec ses boutons. Formes génériques,
// sans modèle précis.
//
// Repère du volant : x vers la droite, y vers le haut, z vers le pilote ; la
// jante est un cercle de 15 cm dans le plan z = 0.

import * as THREE from "three";
import { toCreasedNormals } from "three/addons/utils/BufferGeometryUtils.js";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { V, boulon, entre, profiler, reunir, souple, tourner } from "./outils.js";

const T = Math.PI * 2;
const ECRAN_Y = 0.04; // centre de l'écran

// Contour fermé dont chaque angle est arrondi : [x, y, rayon].
function arrondi(points, Forme = THREE.Shape) {
  const f = new Forme();
  const n = points.length;
  points.forEach(([x, y, r], i) => {
    const vers = ([u, v]) => {
      const l = Math.hypot(u - x, v - y);
      return [x + ((u - x) * r) / l, y + ((v - y) * r) / l];
    };
    const a = vers(points[(i + n - 1) % n]);
    const b = vers(points[(i + 1) % n]);
    if (i) f.lineTo(...a);
    else f.moveTo(...a);
    f.quadraticCurveTo(x, y, ...b);
  });
  f.closePath();
  return f;
}
const rectangle = (l, h, r, Forme) => arrondi([[-l / 2, -h / 2, r], [l / 2, -h / 2, r], [l / 2, h / 2, r], [-l / 2, h / 2, r]], Forme);

// Brossage : fines stries horizontales, traces de doigts et rayures. Sert de
// teinte et de rugosité (canal vert).
function brossage() {
  let graine = 4177;
  const rnd = () => (graine = (graine * 16807) % 2147483647) / 2147483647;
  const c = document.createElement("canvas");
  c.width = c.height = 512;
  const x = c.getContext("2d");
  x.fillStyle = "#cfcfcf";
  x.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 3200; i++) {
    const v = rnd() < 0.5 ? 255 : 120;
    x.fillStyle = `rgba(${v},${v},${v},${0.05 + rnd() * 0.13})`;
    x.fillRect(rnd() * 512 - 120, rnd() * 512, 80 + rnd() * 260, 0.6 + rnd() * 0.9);
  }
  for (let i = 0; i < 46; i++) {
    const px = rnd() * 512;
    const py = rnd() * 512;
    const r = 14 + rnd() * 44;
    const d = x.createRadialGradient(px, py, 0, px, py, r);
    d.addColorStop(0, `rgba(${rnd() < 0.6 ? "120,118,114" : "250,250,250"},${0.1 + rnd() * 0.16})`);
    d.addColorStop(1, "rgba(160,160,160,0)");
    x.fillStyle = d;
    x.fillRect(px - r, py - r, 2 * r, 2 * r);
  }
  x.lineWidth = 0.8;
  for (let i = 0; i < 34; i++) {
    x.strokeStyle = `rgba(${rnd() < 0.5 ? "90,90,90" : "255,255,255"},${0.2 + rnd() * 0.3})`;
    const px = rnd() * 512;
    const py = rnd() * 512;
    x.beginPath();
    x.moveTo(px, py);
    x.lineTo(px + (rnd() - 0.5) * 70, py + (rnd() - 0.5) * 50);
    x.stroke();
  }
  // Les coordonnées de texture de la platine sont des mètres.
  const texture = (couleur) => {
    const t = new THREE.CanvasTexture(c);
    if (couleur) t.colorSpace = THREE.SRGBColorSpace;
    t.repeat.set(1 / 0.29, 1 / 0.29);
    t.offset.set(0.5, 0.58);
    t.anisotropy = 4;
    return t;
  };
  return { map: texture(true), roughnessMap: texture(false) };
}

// Vis à tête bombée et empreinte six pans. L'empreinte est une pièce sombre,
// légèrement en creux sous le bord de la tête.
function vis(r, x, y, z) {
  const creux = r * 0.5;
  const tete = new THREE.LatheGeometry([[r, 0], [r, r * 0.22], [r * 0.86, r * 0.5], [r * 0.62, r * 0.62], [creux, r * 0.62], [creux, r * 0.2]].map(([a, b]) => new THREE.Vector2(a, b)), 14);
  const fond = new THREE.CylinderGeometry(creux * 1.02, creux * 1.02, r * 0.3, 6);
  return [tete, fond].map((g) => g.rotateX(Math.PI / 2).translate(x, y, z));
}

// Jante : tore de 15 cm de rayon et 4,3 cm de section, gainé de cuir noir et rouge.
// Les angles sont comptés depuis 3 h, dans le sens inverse des aiguilles.
const RAYON = 0.15;
const SECTION = 0.0215;
export function construireJante(volant, M) {
  const ajouter = (geo, mat) => volant.add(new THREE.Mesh(geo, mat));
  const rouges = [[0.105 * T, 0.165 * T], [0.335 * T, 0.395 * T], [0.58 * T, 0.92 * T]];
  const arc = (debut, fin, mat) => {
    const g = new THREE.TorusGeometry(RAYON, SECTION, 16, Math.max(8, Math.round((fin - debut) * 17)), fin - debut);
    // Grain du cuir à la même échelle sur tous les arcs (motif de 2 cm).
    const uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * (fin - debut) * RAYON) / 0.02, Math.round(uv.getY(i) * 16) * (7 / 16));
    ajouter(g.rotateZ(debut), mat);
  };
  let curseur = rouges.at(-1)[1] - T;
  const plis = [];
  for (const [debut, fin] of rouges) {
    arc(curseur, debut, M.cuir);
    arc(debut, fin, M.grip);
    // Raccord des deux cuirs : bourrelet rempli, entre deux piqûres.
    for (const a of [debut, fin]) plis.push(new THREE.TorusGeometry(SECTION - 0.0002, 0.0011, 5, 20).rotateX(Math.PI / 2).translate(RAYON, 0, 0).rotateZ(a));
    curseur = fin;
  }
  // Couture de fermeture, sur l'intérieur de la jante, un peu vers le pilote : points
  // croisés en fil gris, au-dessus d'un léger sillon.
  const coutures = [];
  const N = 150;
  const face = 2.55; // angle dans la section, 0 vers l'extérieur
  const surJante = (a, f, h = 0) => {
    const r = RAYON + Math.cos(f) * (SECTION + h);
    return V(Math.cos(a) * r, Math.sin(a) * r, Math.sin(f) * (SECTION + h));
  };
  // Un point : ruban de fil de 0,9 mm, tourné vers `dehors`.
  const point = (p, q, dehors) => {
    const n = dehors.sub(p).normalize();
    const l = q.clone().sub(p).cross(n).setLength(0.00045);
    const coins = [p.clone().add(l), q.clone().add(l), q.clone().sub(l), p.clone().add(l), q.clone().sub(l), p.clone().sub(l)];
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(coins.flatMap((v) => v.toArray()), 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(coins.flatMap(() => n.toArray()), 3));
    return g;
  };
  for (let k = 0; k < N; k++) {
    const a = (k / N) * T;
    for (const c of [-1, 1]) coutures.push(point(surJante(a - 0.0125, face - 0.075 * c, 0.0005), surJante(a + 0.0125, face + 0.075 * c, 0.0005), surJante(a, face, 1)));
  }
  ajouter(reunir([...plis, new THREE.TorusGeometry(RAYON + Math.cos(face) * (SECTION - 0.0004), 0.0009, 4, 64).translate(0, 0, Math.sin(face) * (SECTION - 0.0004))]), M.plastique);
  ajouter(reunir(coutures), M.fil);
}

// Ajoute le centre du volant à `volant` ; `texture` est l'image de l'écran.
// Renvoie la dalle de l'écran.
export function construireCentreVolant(volant, M, texture) {
  const ajouter = (geo, mat) => {
    const m = new THREE.Mesh(geo, mat);
    volant.add(m);
    return m;
  };

  // Platine à trois branches, chanfreinée. Ses bras entrent dans la jante.
  const contour = arrondi([
    [-0.138, 0.03, 0.002], [-0.07, 0.034, 0.02], [0.07, 0.034, 0.02], [0.138, 0.03, 0.002], [0.138, -0.012, 0.002], [0.078, -0.026, 0.027], [0.036, -0.052, 0.02],
    [0.024, -0.138, 0.002], [-0.024, -0.138, 0.002], [-0.036, -0.052, 0.02], [-0.078, -0.026, 0.027], [-0.138, -0.012, 0.002],
  ]);
  for (const [x, y, r] of [[-0.09, -0.006, 0.0095], [0.09, -0.006, 0.0095], [0, -0.112, 0.008], [0, -0.087, 0.0095], [0, -0.06, 0.011]]) contour.holes.push(new THREE.Path().absarc(x, y, r, 0, T, true));
  const platine = new THREE.ExtrudeGeometry(contour, { depth: 0.0026, bevelEnabled: true, bevelThickness: 0.0012, bevelSize: 0.0014, bevelOffset: -0.0014, bevelSegments: 2, curveSegments: 9 }).translate(0, 0, -0.0048);
  // Aluminium brossé : le reflet s'étire en travers des stries, il change donc
  // quand le volant tourne.
  const alu = new THREE.MeshPhysicalMaterial({ color: 0xbfc2c5, metalness: 1, roughness: 0.52, anisotropy: 0.75, ...brossage() });
  alu.name = "platine";
  ajouter(platine, alu);

  // Moyeu : bride, fût et collier de serrage sur la colonne.
  const tour = (profil, n) => new THREE.LatheGeometry(profil.map(([r, z]) => new THREE.Vector2(r, z)), n).rotateX(Math.PI / 2);
  // Vis de pincement du collier, en travers de la colonne.
  const serrage = [boulon(V(0.0215, 0.006, -0.05), V(1, 0, 0), 0.0052, { rondelle: 0.0066 }), boulon(V(-0.0215, 0.006, -0.05), V(-1, 0, 0), 0.0052, { rondelle: 0.0066, filet: 0.003 })];
  ajouter(tour([[0.0145, -0.062], [0.022, -0.062], [0.0235, -0.06], [0.0235, -0.03], [0.026, -0.022], [0.039, -0.015], [0.0405, -0.0135], [0.0405, -0.007], [0.039, -0.006], [0.0145, -0.006]], 28), M.moteur);

  // Trois vis de moyeu, deux vis de support d'écran.
  const claires = [];
  const sombres = [];
  const visser = (...p) => {
    const [tete, fond] = vis(...p);
    claires.push(tete);
    sombres.push(fond);
  };
  for (const a of [90, -30, -150]) visser(0.0062, Math.cos((a * Math.PI) / 180) * 0.0315, Math.sin((a * Math.PI) / 180) * 0.0315, -0.0011);
  const px = 0.0965;
  const py = 0.0185;
  for (const c of [-1, 1]) visser(0.0042, c * px, py, 0.0022);
  ajouter(reunir([...claires, ...serrage]), M.acier);

  // Boîtier de l'écran : coque arrière, façade saillante autour de la dalle, pattes
  // vissées sur la platine. Deux boutons de chaque côté, avec leur collerette.
  const LARGE = 0.172;
  const cadre = rectangle(LARGE, 0.086, 0.014);
  cadre.holes.push(rectangle(0.133, 0.067, 0.004, THREE.Path));
  const facade = toCreasedNormals(new THREE.ExtrudeGeometry(cadre, { depth: 0.003, bevelEnabled: true, bevelThickness: 0.0016, bevelSize: 0.0016, bevelSegments: 3, curveSegments: 6 }), 0.7).translate(0, ECRAN_Y, 0.0225);
  const coque = new RoundedBoxGeometry(LARGE - 0.004, 0.083, 0.024, 3, 0.009).translate(0, ECRAN_Y, 0.0125);
  const pattes = [-1, 1].map((c) => new RoundedBoxGeometry(0.03, 0.019, 0.0034, 1, 0.0015).translate(c * 0.0895, py, 0.0006));
  const boutons = [];
  const anneaux = [];
  const reperesBoutons = [];
  for (const c of [-1, 1]) {
    const x = c * 0.0768;
    for (const dy of [-0.013, 0.013]) {
      const y = ECRAN_Y + dy;
      anneaux.push(tourner([[0.0063, 0], [0.0063, 0.0009], [0.0058, 0.0014], [0.0052, 0.0014], [0.005, 0.0004]], 16).translate(x, y, 0.0271));
      boutons.push(tourner([[0.0047, 0], [0.0047, 0.0024], [0.004, 0.0032], [0.0015, 0.0036], [0, 0.0036]], 14).translate(x, y, 0.0271));
    }
    for (const dy of [-0.035, 0.035]) {
      const [tete, fond] = vis(0.0024, c * 0.0775, ECRAN_Y + dy, 0.0268);
      reperesBoutons.push(tete);
      boutons.push(fond);
    }
  }
  ajouter(reunir(reperesBoutons), M.acier);
  // Joint d'étanchéité entre la coque et la façade, et câble de mesure qui rejoint la colonne.
  const cable = profiler(souple([[0.02, 0.05, 0.001], [0.024, 0.053, -0.014], [0.022, 0.038, -0.036], [0.0165, 0.016, -0.055]], 20), 0.0019, 7);
  const embase = tourner([[0.0042, -0.002], [0.0042, 0.004], [0.003, 0.006], [0.0019, 0.006]], 14).rotateX(Math.PI).translate(0.02, 0.05, 0.001);
  ajouter(reunir([facade, coque, ...pattes, ...sombres, ...boutons, cable, embase]), M.plastique);
  ajouter(reunir(anneaux), M.moteur);
  return ajouter(new THREE.PlaneGeometry(0.134, 0.068).translate(0, ECRAN_Y, 0.0247), new THREE.MeshBasicMaterial({ map: texture, toneMapped: false }));
}
