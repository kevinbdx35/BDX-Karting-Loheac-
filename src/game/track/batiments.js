// Bâtiments du site. Les emprises au sol sont réelles (OpenStreetMap) ; les
// hauteurs, les matériaux, les portes et les fenêtres sont imaginés.
//
// Tout tient dans trois maillages : bardage, pièces unies (soubassement,
// bandeau de toit, descentes d'eau, toiture) et ouvertures.

import * as THREE from "three";
import { DIMENSIONS as D } from "./dimensions.js";
import { dansPolygone } from "./track.js";
import { hasard } from "../render/textures.js";

const LARGEUR_MOTIF = 6; // mètres de façade couverts par l'image
const SOUBASSEMENT = 0.45;
const BANDEAU = 0.3;

function toile(l, h) {
  const c = document.createElement("canvas");
  c.width = l;
  c.height = h;
  return [c, c.getContext("2d")];
}

function texture(canvas, anisotropie) {
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = anisotropie;
  return t;
}

// Bardage nervuré, du soubassement au bandeau : la teinte vient du bâtiment.
function textureBardage(anisotropie) {
  const rnd = hasard(4102);
  const [c, x] = toile(768, 256);
  const pas = 32; // une nervure tous les 25 cm
  for (let px = 0; px < 768; px += pas) {
    const g = x.createLinearGradient(px, 0, px + pas, 0);
    for (const [p, v] of [[0, 236], [0.5, 240], [0.58, 250], [0.64, 186], [0.9, 178], [0.96, 212], [1, 236]]) g.addColorStop(p, `rgb(${v},${v},${v})`);
    x.fillStyle = g;
    x.fillRect(px, 0, pas, 256);
  }
  // Recouvrement des tôles, tous les mètres ou presque, et vis de fixation.
  for (let px = 0; px < 768; px += pas * 4) {
    x.fillStyle = "rgba(0,0,0,0.22)";
    x.fillRect(px, 0, 1.5, 256);
  }
  x.fillStyle = "rgba(40,40,40,0.5)";
  for (const py of [14, 128, 240]) for (let px = 8; px < 768; px += pas) x.fillRect(px, py, 2, 2);
  // Coulures depuis le toit, salissures et mousse au pied.
  for (let i = 0; i < 150; i++) {
    const l = 30 + rnd() * 190;
    const g = x.createLinearGradient(0, 0, 0, l);
    g.addColorStop(0, `rgba(78,72,60,${0.06 + rnd() * 0.16})`);
    g.addColorStop(1, "rgba(78,72,60,0)");
    x.fillStyle = g;
    x.fillRect(rnd() * 768, 0, 1 + rnd() * 6, l);
  }
  const ombre = x.createLinearGradient(0, 0, 0, 26);
  ombre.addColorStop(0, "rgba(0,0,0,0.42)");
  ombre.addColorStop(1, "rgba(0,0,0,0)");
  x.fillStyle = ombre;
  x.fillRect(0, 0, 768, 26);
  const pied = x.createLinearGradient(0, 256, 0, 190);
  pied.addColorStop(0, "rgba(92,92,62,0.42)");
  pied.addColorStop(1, "rgba(92,92,62,0)");
  x.fillStyle = pied;
  x.fillRect(0, 190, 768, 66);
  const t = texture(c, anisotropie);
  t.wrapS = THREE.RepeatWrapping;
  return t;
}

// Porte sectionnelle, porte de service et fenêtre, sur une même image.
const OUVERTURES = {
  sectionnelle: { l: 3, h: 2.9, y: 0.02, uv: [0, 0, 0.5, 1] },
  service: { l: 1, h: 2.15, y: 0.02, uv: [0.5, 0, 0.6875, 1] },
  fenetre: { l: 1.9, h: 1.05, y: 1.3, uv: [0.6875, 0, 1, 1] },
};
function textureOuvertures(anisotropie) {
  const [c, x] = toile(1024, 512);
  const cadre = (px, l, teinte, e) => {
    x.fillStyle = teinte;
    x.fillRect(px, 0, l, 512);
    x.fillStyle = "rgba(0,0,0,0.5)"; // tableau à l'ombre, en haut et à gauche
    x.fillRect(px + e, e, l - 2 * e, 9);
    x.fillRect(px + e, e, 6, 512 - e);
  };
  // Porte sectionnelle : cinq panneaux, hublots au quatrième.
  cadre(0, 512, "#6d7074", 14);
  for (let i = 0; i < 5; i++) {
    const y = 20 + i * 98;
    const g = x.createLinearGradient(0, y, 0, y + 98);
    g.addColorStop(0, "#c9ccce");
    g.addColorStop(0.93, "#b3b7ba");
    g.addColorStop(1, "#5d6164");
    x.fillStyle = g;
    x.fillRect(20, y, 472, 97);
    x.fillStyle = "rgba(0,0,0,0.07)";
    for (let k = 1; k < 4; k++) x.fillRect(20, y + k * 24, 472, 3);
    if (i === 1) for (let k = 0; k < 4; k++) vitre(x, 52 + k * 108, y + 20, 84, 52);
  }
  x.fillStyle = "#1d1e20";
  x.fillRect(20, 504, 472, 8);
  // Porte de service.
  cadre(512, 192, "#85888a", 14);
  x.fillStyle = "#4d565e";
  x.fillRect(532, 20, 152, 492);
  vitre(x, 560, 60, 96, 130);
  x.fillStyle = "#c8cacb";
  x.fillRect(654, 270, 20, 8);
  // Fenêtre à deux vantaux, avec appui.
  cadre(704, 320, "#dcdcd6", 22);
  vitre(x, 734, 34, 122, 428);
  vitre(x, 872, 34, 122, 428);
  x.fillStyle = "#9c9a92";
  x.fillRect(704, 484, 320, 28);
  return texture(c, anisotropie);
}

// Vitre : intérieur sombre et reflet du ciel en haut.
function vitre(x, px, py, l, h) {
  const g = x.createLinearGradient(px, py, px + l * 0.4, py + h);
  g.addColorStop(0, "#8b9dae");
  g.addColorStop(0.42, "#56646f");
  g.addColorStop(0.46, "#2c3339");
  g.addColorStop(1, "#1a1e21");
  x.fillStyle = g;
  x.fillRect(px, py, l, h);
  x.strokeStyle = "rgba(0,0,0,0.55)";
  x.lineWidth = 3;
  x.strokeRect(px, py, l, h);
}

// Accumulateur de rectangles et de triangles, avec normale, couleur et UV.
function lot() {
  const pos = [], nor = [], coul = [], uv = [], idx = [];
  return {
    quad(points, n, c, uvs = [0, 0, 1, 0, 1, 1, 0, 1]) {
      const b = pos.length / 3;
      for (const p of points) {
        pos.push(...p);
        nor.push(...n);
        coul.push(c.r, c.g, c.b);
      }
      uv.push(...uvs);
      idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
    },
    triangles(points, faces, n, c) {
      const b = pos.length / 3;
      for (const p of points) {
        pos.push(...p);
        nor.push(...n);
        coul.push(c.r, c.g, c.b);
        uv.push(0, 0);
      }
      for (const f of faces) idx.push(...f.map((i) => b + i));
    },
    maillage(materiau, nom, ombres) {
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
      g.setAttribute("color", new THREE.Float32BufferAttribute(coul, 3));
      g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
      g.setIndex(idx);
      const m = new THREE.Mesh(g, materiau);
      m.name = nom;
      m.castShadow = ombres && nom !== "ouvertures";
      m.receiveShadow = ombres;
      return m;
    },
  };
}

export function construireBatiments(batiments, { ombres, anisotropie = 8 }) {
  const groupe = new THREE.Group();
  groupe.name = "batiments";
  const rnd = hasard(713);
  const murs = lot();
  const unis = lot();
  const ouvertures = lot();
  const TEINTES = [0xd8d4c8, 0xc9cdd0, 0xe2ddd0, 0xb9bec2].map((t) => new THREE.Color(t));
  const BETON = new THREE.Color(0x8f8c84);
  const TOIT = new THREE.Color(0x4c5560);
  const BORDS = [0x3c444c, 0x5a5f63, 0x6b3a33].map((t) => new THREE.Color(t));
  const BLANC = new THREE.Color(0xffffff);

  const contours = batiments.map((b) => b.points.slice(0, -1));
  contours.forEach((brut, k) => {
    if (brut.length < 3) return;
    let aire = 0;
    brut.forEach((p, i) => {
      const s = brut[(i + 1) % brut.length];
      aire += (p[0] * s[1] - s[0] * p[1]) / 2;
    });
    // Sens de parcours : chaque mur va de gauche à droite, vu du dehors.
    const pts = aire > 0 ? brut.slice().reverse() : brut;
    const hauteur = D.hauteurBatiment * (0.8 + ((k * 37) % 10) / 20);
    const teinte = TEINTES[k % TEINTES.length];
    const bord = BORDS[k % BORDS.length];
    const voisins = contours.filter((c) => c !== brut);

    const cotes = pts.map((a, i) => {
      const b = pts[(i + 1) % pts.length];
      const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const t = [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
      const n = [-t[1], t[0]];
      const cx = (a[0] + b[0]) / 2 + n[0];
      const cz = (a[1] + b[1]) / 2 + n[1];
      return { a, l, t, n, degage: !voisins.some((v) => dansPolygone(cx, cz, v)) };
    });
    const facade = cotes.filter((c) => c.degage).sort((p, q) => q.l - p.l)[0];

    for (const cote of cotes) {
      const { a, l, t, n, degage } = cote;
      if (!(l > 0.05)) continue;
      // Rectangle sur le mur : de s0 à s1 le long, y0 à y1 en hauteur, `e` en saillie.
      const rect = (s0, s1, y0, y1, e) =>
        [[s0, y0], [s1, y0], [s1, y1], [s0, y1]].map(([s, y]) => [a[0] + t[0] * s + n[0] * e, y, a[1] + t[1] * s + n[1] * e]);
      const face = [n[0], 0, n[1]];
      const u0 = rnd();
      const u1 = u0 + l / LARGEUR_MOTIF;
      murs.quad(rect(0, l, 0, hauteur, 0), face, teinte, [u0, 0, u1, 0, u1, 1, u0, 1]);
      unis.quad(rect(-0.03, l + 0.03, 0, SOUBASSEMENT, 0.03), face, BETON);
      const dessus = (s0, s1, y, e0, e1) => [rect(s0, s1, y, y, e1)[0], rect(s0, s1, y, y, e1)[1], rect(s0, s1, y, y, e0)[1], rect(s0, s1, y, y, e0)[0]];
      unis.quad(dessus(-0.03, l + 0.03, SOUBASSEMENT, 0, 0.03), [0, 1, 0], BETON);
      // Bandeau de toit en légère saillie.
      unis.quad(rect(-0.08, l + 0.08, hauteur - BANDEAU, hauteur + 0.08, 0.08), face, bord);
      unis.quad(dessus(-0.08, l + 0.08, hauteur + 0.08, -0.2, 0.08), [0, 1, 0], bord);
      if (!degage) continue;
      // Descente d'eau près de l'angle : trois faces suffisent.
      if (l > 6) {
        const s = 0.35;
        unis.quad(rect(s, s + 0.1, 0.1, hauteur - BANDEAU, 0.12), face, bord);
        for (const [x, sens] of [[s, -1], [s + 0.1, 1]]) {
          const bas = rect(x, x, 0.1, hauteur - BANDEAU, sens < 0 ? 0 : 0.12);
          const haut = rect(x, x, 0.1, hauteur - BANDEAU, sens < 0 ? 0.12 : 0);
          unis.quad([bas[0], haut[0], haut[2], bas[2]], [t[0] * sens, 0, t[1] * sens], bord);
        }
      }
      // Portes et fenêtres, réparties sur les façades dégagées.
      const places = Math.floor((l - 1.6) / 4.2);
      for (let i = 0; i < places; i++) {
        const milieu = 0.8 + ((i + 0.5) * (l - 1.6)) / places;
        let genre = null;
        if (cote === facade) genre = i === 0 ? "service" : Math.abs(aire) > 110 && i % 2 ? "sectionnelle" : "fenetre";
        else if (rnd() < 0.5) genre = "fenetre";
        if (!genre) continue;
        const o = OUVERTURES[genre];
        const [ua, va, ub, vb] = o.uv;
        ouvertures.quad(rect(milieu - o.l / 2, milieu + o.l / 2, o.y, o.y + o.h, 0.05), face, BLANC, [ua, va, ub, va, ub, vb, ua, vb]);
      }
    }
    // Toiture plate, au ras du bandeau.
    const plan = pts.map((p) => new THREE.Vector2(p[0], -p[1]));
    const faces = THREE.ShapeUtils.triangulateShape(plan, []);
    if (THREE.ShapeUtils.isClockWise(plan)) faces.forEach((f) => f.reverse());
    unis.triangles(pts.map((p) => [p[0], hauteur, p[1]]), faces, [0, 1, 0], TOIT);
  });

  groupe.add(
    murs.maillage(new THREE.MeshStandardMaterial({ map: textureBardage(anisotropie), vertexColors: true, roughness: 0.68, metalness: 0.05 }), "bardage", ombres),
    unis.maillage(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82 }), "pieces", ombres),
    ouvertures.maillage(new THREE.MeshStandardMaterial({ map: textureOuvertures(anisotropie), roughness: 0.4 }), "ouvertures", ombres),
  );
  return groupe;
}
