// Construit les objets 3D de la piste à partir de sa géométrie (track.js) :
// asphalte, lignes, vibreurs, barrières, ligne de départ, grille, pistes
// annexes, bacs à gravier et sol. La piste est extrudée d'un seul tenant le
// long de son axe : aucun raccord.

import * as THREE from "three";
import { hasard } from "../render/textures.js";
import { varier } from "../render/bruit.js";
import { reliefVibreur } from "../render/grain.js";
import { MOTIF } from "../render/photos.js";
import { DIMENSIONS as D } from "./dimensions.js";
import { reechantillonner } from "./track.js";
import { positionGrille } from "./grille.js";

// Ruban horizontal entre deux lignes (bord gauche, bord droit).
function ruban(gauche, droite, { y = 0, yDroite = y, ferme = false, pasUv = 4, largeurUv = 1 } = {}) {
  const n = gauche.length;
  const positions = new Float32Array(n * 6);
  const uv = new Float32Array(n * 4);
  let longueur = 0;
  for (let i = 0; i < n; i++) {
    if (i > 0) longueur += Math.hypot(gauche[i][0] - gauche[i - 1][0], gauche[i][1] - gauche[i - 1][1]);
    positions.set([gauche[i][0], y, gauche[i][1], droite[i][0], yDroite, droite[i][1]], i * 6);
    uv.set([0, longueur / pasUv, largeurUv, longueur / pasUv], i * 4);
  }
  const indices = [];
  const segments = ferme ? n : n - 1;
  for (let i = 0; i < segments; i++) {
    const a = i * 2;
    const b = ((i + 1) % n) * 2;
    indices.push(a, a + 1, b, a + 1, b + 1, b);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  g.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}

// Ruban fermé découpé en `bandes` dans sa largeur, avec une teinte par
// sommet : `lisse(i, k)` varie en douceur, `dalle(i, k)` est constante sur
// chaque dalle (bords nets, pour les réparations du revêtement).
function rubanTeinte(gauche, droite, bandes, { pasUv = 4, largeurUv = 1 }, lisse, dalle) {
  const n = gauche.length;
  const cumul = new Float32Array(n + 1);
  for (let i = 1; i <= n; i++) cumul[i] = cumul[i - 1] + Math.hypot(gauche[i % n][0] - gauche[i - 1][0], gauche[i % n][1] - gauche[i - 1][1]);
  const positions = [];
  const uv = [];
  const teinte = [];
  const indices = [];
  for (let i = 0; i < n; i++) {
    for (let k = 0; k < bandes; k++) {
      const base = positions.length / 3;
      const plus = dalle(i, k);
      for (const [di, dk] of [[0, 0], [0, 1], [1, 0], [1, 1]]) {
        const j = (i + di) % n;
        const t = (k + dk) / bandes;
        positions.push(gauche[j][0] + (droite[j][0] - gauche[j][0]) * t, 0, gauche[j][1] + (droite[j][1] - gauche[j][1]) * t);
        uv.push(largeurUv * t, cumul[i + di] / pasUv);
        const v = lisse(i + di, k + dk) * plus;
        teinte.push(v, v, v);
      }
      indices.push(base, base + 1, base + 2, base + 1, base + 3, base + 2);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute("color", new THREE.Float32BufferAttribute(teinte, 3));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}

// Plages contiguës d'un tableau circulaire de drapeaux : [[debut, longueur], ...].
function plages(drapeaux) {
  const n = drapeaux.length;
  const sortie = [];
  let depart = 0;
  while (depart < n && drapeaux[depart]) depart++;
  if (depart === n) return [[0, n]];
  for (let k = 0; k < n; ) {
    const i = (depart + k) % n;
    if (!drapeaux[i]) {
      k++;
      continue;
    }
    let l = 0;
    while (l < n && drapeaux[(i + l) % n]) l++;
    sortie.push([i, l]);
    k += l;
  }
  return sortie;
}

// Polygone horizontal (emprise au sol) posé à la hauteur y.
export function polygoneAuSol(points, y) {
  const forme = new THREE.Shape(points.map((p) => new THREE.Vector2(p[0], -p[1])));
  const g = new THREE.ShapeGeometry(forme);
  g.rotateX(-Math.PI / 2);
  g.translate(0, y, 0);
  return g;
}

export function construireMaillagePiste(piste, textures, { ombres = true } = {}) {
  const groupe = new THREE.Group();
  groupe.name = "piste";
  const { n, pas, x, z, tx, tz, demiLargeur } = piste;
  // Point de l'échantillon i décalé de d mètres vers la droite.
  const bord = (i, d) => [x[i] - tz[i] * d, z[i] + tx[i] * d];
  const tous = Array.from({ length: n }, (_, i) => i);
  const dessus = { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 };

  // Sol en herbe.
  const pasHerbe = textures.photos?.herbe ? 1800 / MOTIF.herbe : 260;
  textures.herbe.repeat.set(pasHerbe, pasHerbe);
  // De grandes plages plus claires ou plus sombres cassent l'uniformité.
  const geoSol = new THREE.PlaneGeometry(1800, 1800, 72, 72);
  const teinteSol = new Float32Array(geoSol.attributes.position.count * 3);
  for (let i = 0; i < geoSol.attributes.position.count; i++) {
    const px = geoSol.attributes.position.getX(i);
    const py = geoSol.attributes.position.getY(i);
    const ton = 0.86 + 0.14 * Math.sin(px * 0.021 + Math.sin(py * 0.017) * 2.1) * Math.cos(py * 0.024 + Math.sin(px * 0.013) * 1.7) + 0.06 * Math.sin(px * 0.09 + py * 0.071);
    teinteSol.set([ton * 1.02, ton, ton * 0.9], i * 3);
  }
  geoSol.setAttribute("color", new THREE.BufferAttribute(teinteSol, 3));
  const sol = new THREE.Mesh(geoSol, varier(new THREE.MeshLambertMaterial({ map: textures.herbe, vertexColors: true }), textures.bruit, "herbe"));
  sol.rotation.x = -Math.PI / 2;
  sol.position.y = -0.02;
  sol.receiveShadow = ombres;
  // Dessiné en dernier : l'herbe cachée par la piste n'est alors pas calculée.
  sol.renderOrder = 2;
  groupe.add(sol);

  // Champs voisins, en teintes de chaume et de terre.
  const teintes = [0xb9a76a, 0x8c9b52, 0xa89a62, 0x7f9a4e, 0xc2b27a];
  piste.donnees.site.champs.forEach((champ, k) => {
    const m = new THREE.Mesh(polygoneAuSol(champ, -0.012), new THREE.MeshLambertMaterial({ color: teintes[k % teintes.length], ...dessus }));
    groupe.add(m);
  });

  // Asphalte de la boucle. La photo couvre une surface plus petite que la
  // texture dessinée : ses UV sont resserrés pour garder un grain à l'échelle.
  const uvAsphalte = textures.photos?.asphalte ? { pasUv: MOTIF.asphalte, largeurUv: 2.6 } : { pasUv: 6, largeurUv: 1.5 };
  // Relief des granulats (profil Ultra) : seulement avec la photo, dont il
  // partage le motif.
  const relief = textures.photos?.asphalte && textures.photos?.asphalteRelief
    ? { normalMap: textures.asphalteRelief, normalScale: new THREE.Vector2(2.4, 2.4) }
    : {};
  // Rugosité réglée pour que l'enrobé blanchisse au loin, face au soleil.
  const matAsphalte = new THREE.MeshStandardMaterial({ map: textures.asphalte, vertexColors: true, roughness: 0.7, metalness: 0, ...relief, ...dessus });
  varier(matAsphalte, textures.bruit, "asphalte");
  // Un enrobé réel n'est jamais uniforme : grandes plages plus claires ou plus
  // sombres, bords poussiéreux, zones de freinage noircies avant les virages,
  // reprises de revêtement aux bords nets. Leur emplacement est tiré au sort
  // (graine fixe) : aucun relevé du site.
  const BANDES = 6;
  const virage = Float32Array.from(piste.courbure, (c) => Math.min(1, Math.abs(c) * 22));
  const freinage = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    let devant = 0;
    for (let k = 6; k <= 26; k += 2) devant = Math.max(devant, virage[(i + k) % n]);
    freinage[i] = Math.max(0, devant - virage[i] * 1.5);
  }
  const sort = hasard(3551);
  const reprises = Array.from({ length: Math.round(n / 26) }, () => {
    const k0 = Math.floor(sort() * (BANDES - 1));
    return { i0: Math.floor(sort() * n), long: 3 + Math.floor(sort() * 9), k0, k1: Math.min(BANDES - 1, k0 + 1 + Math.floor(sort() * 2)), valeur: sort() < 0.7 ? 0.74 + sort() * 0.12 : 1.07 + sort() * 0.05 };
  });
  const teinteLisse = (i, k) => {
    const bordure = Math.abs(k / BANDES - 0.5) * 2;
    const plage = 0.075 * Math.sin(i * 0.043 + 1.3) * Math.sin(i * 0.011 + k * 0.9) + 0.035 * Math.sin(i * 0.17 + k * 1.7 + 0.6);
    const frein = freinage[((i % n) + n) % n] * (1 - bordure * bordure) * 0.16;
    return 1 + plage + 0.07 * Math.pow(bordure, 3) - frein;
  };
  const teinteDalle = (i, k) => {
    let v = 1;
    for (const r of reprises) if (((i - r.i0 + n) % n) < r.long && k >= r.k0 && k <= r.k1) v = r.valeur;
    return v;
  };
  const asphalte = new THREE.Mesh(
    rubanTeinte(tous.map((i) => bord(i, -demiLargeur[i])), tous.map((i) => bord(i, demiLargeur[i])), BANDES, uvAsphalte, teinteLisse, teinteDalle),
    matAsphalte,
  );
  asphalte.receiveShadow = ombres;
  asphalte.name = "asphalte";
  groupe.add(asphalte);

  // Gomme sur la trajectoire. Le tracé de la trajectoire est une estimation
  // (extérieur, corde, extérieur, d'après la courbure) : aucun relevé.
  {
    const lisser = (t, demi) => {
      const s = new Float32Array(n);
      for (let i = 0; i < n; i++) {
        let somme = 0;
        for (let k = -demi; k <= demi; k++) somme += t[(i + k + n) % n];
        s[i] = somme / (2 * demi + 1);
      }
      return s;
    };
    const brut = Float32Array.from(piste.courbure, (c) => Math.max(-1, Math.min(1, c * 38)));
    const corde = lisser(lisser(brut, 9), 9);
    const force = lisser(Float32Array.from(piste.courbure, (c) => Math.min(1, Math.abs(c) * 22)), 14);
    const demiGomme = 1.25;
    const pos = new Float32Array(n * 6);
    const uv = new Float32Array(n * 4);
    const teinte = new Float32Array(n * 8);
    for (let i = 0; i < n; i++) {
      const centre = corde[i] * (demiLargeur[i] - demiGomme - 0.5);
      const g = bord(i, centre - demiGomme);
      const d = bord(i, centre + demiGomme);
      pos.set([g[0], 0.003, g[1], d[0], 0.003, d[1]], i * 6);
      uv.set([0, (i * pas) / 9, 1, (i * pas) / 9], i * 4);
      // Dépôt plus dense en virage et au freinage, jamais régulier.
      const irregulier = 0.88 + 0.12 * Math.sin(i * 0.37) * Math.sin(i * 0.083 + 1.1);
      const opacite = Math.min(0.85, (0.2 + 0.5 * force[i] + 0.22 * freinage[i]) * irregulier);
      teinte.set([1, 1, 1, opacite, 1, 1, 1, opacite], i * 8);
    }
    const idx = [];
    for (let i = 0; i < n; i++) {
      const a = i * 2;
      const b = ((i + 1) % n) * 2;
      idx.push(a, a + 1, b, a + 1, b + 1, b);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    geo.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
    geo.setAttribute("color", new THREE.BufferAttribute(teinte, 4));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    const gomme = new THREE.Mesh(
      geo,
      new THREE.MeshStandardMaterial({ color: 0x16171a, alphaMap: textures.gomme, vertexColors: true, transparent: true, depthWrite: false, roughness: 0.7, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }),
    );
    gomme.receiveShadow = ombres;
    gomme.name = "gomme";
    groupe.add(gomme);

    // Coups de frein et glissades : paires de traces isolées, à l'approche et
    // à la sortie des virages. Emplacements tirés au sort (graine fixe).
    const tirage = hasard(4711);
    const candidats = tous.filter((i) => freinage[i] > 0.35 || virage[i] > 0.45);
    const tPos = [];
    const tUv = [];
    const tTeinte = [];
    const tIdx = [];
    const nombre = candidats.length ? 90 : 0;
    for (let t = 0; t < nombre; t++) {
      const debut = candidats[Math.floor(tirage() * candidats.length)];
      const pasTrace = 4 + Math.floor(tirage() * 9);
      const ecart = 0.42 + tirage() * 0.16; // demi-voie du kart
      const derive = (tirage() - 0.5) * 1.6;
      const large = 0.055 + tirage() * 0.035;
      const noir = 0.35 + tirage() * 0.45;
      const depart = corde[debut] * (demiLargeur[debut] - demiGomme - 0.5) + (tirage() - 0.5) * 1.8;
      for (const roue of [-ecart, ecart]) {
        const base = tPos.length / 3;
        for (let k = 0; k <= pasTrace; k++) {
          const i = (debut + k) % n;
          const part = k / pasTrace;
          const limite = demiLargeur[i] - 0.45;
          const centre = Math.max(-limite, Math.min(limite, depart + derive * part * part + roue));
          for (const c of [-large, large]) {
            const pt = bord(i, centre + c);
            tPos.push(pt[0], 0.0035, pt[1]);
            tUv.push(c < 0 ? 0.18 : 0.42, (i * pas) / 9 + k * 0.01);
            tTeinte.push(1, 1, 1, noir * Math.sin(Math.PI * Math.min(1, 0.06 + part * 0.94)));
          }
          if (k < pasTrace) {
            const a = base + k * 2;
            tIdx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
          }
        }
      }
    }
    if (nombre) {
      const geoTraces = new THREE.BufferGeometry();
      geoTraces.setAttribute("position", new THREE.Float32BufferAttribute(tPos, 3));
      geoTraces.setAttribute("uv", new THREE.Float32BufferAttribute(tUv, 2));
      geoTraces.setAttribute("color", new THREE.Float32BufferAttribute(tTeinte, 4));
      geoTraces.setIndex(tIdx);
      geoTraces.computeVertexNormals();
      const traces = new THREE.Mesh(geoTraces, gomme.material);
      traces.receiveShadow = ombres;
      traces.name = "traces";
      groupe.add(traces);
    }
  }

  // Bas-côtés : bande de terre et d'herbe rase, de largeur irrégulière, au
  // bord de l'asphalte ou derrière les vibreurs. Elle porte la même texture
  // que l'herbe (mêmes coordonnées : aucun raccord visible), teintée terre
  // près de la piste puis fondue dans la pelouse.
  {
    const pos = [];
    const teinte = [];
    const uvs = [];
    const idx = [];
    for (const [cote, drapeaux] of [[1, piste.vibreurD], [-1, piste.vibreurG]]) {
      const base = pos.length / 3;
      for (let i = 0; i < n; i++) {
        const depart = demiLargeur[i] + (drapeaux[i] ? D.vibreurLargeur : 0) - 0.05;
        const large = 0.55 + 0.5 * Math.abs(Math.sin(i * 0.13 + cote)) + 0.4 * Math.abs(Math.sin(i * 0.047 + 2 * cote));
        const grain = 0.5 + 0.5 * Math.sin(i * 0.61 + cote * 1.7);
        const pts = [bord(i, cote * depart), bord(i, cote * (depart + large * (0.35 + 0.2 * grain))), bord(i, cote * (depart + large))];
        for (const p of pts) {
          pos.push(p[0], -0.001, p[1]);
          uvs.push(p[0] / 1800, p[1] / 1800);
        }
        // Terre poussiéreuse au bord, herbe jaunie ensuite, puis transparence.
        teinte.push(1.26, 0.84, 1.2, 1, 1.08 + 0.1 * grain, 0.84, 0.9, 0.62 + 0.3 * grain, 1, 0.92, 0.85, 0);
      }
      for (let i = 0; i < n; i++) {
        const a = base + i * 3;
        const b = base + ((i + 1) % n) * 3;
        for (const k of [0, 1]) {
          if (cote > 0) idx.push(a + k, a + k + 1, b + k, a + k + 1, b + k + 1, b + k);
          else idx.push(a + k + 1, a + k, b + k + 1, a + k, b + k, b + k + 1);
        }
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute("color", new THREE.Float32BufferAttribute(teinte, 4));
    geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    const matBasCote = new THREE.MeshLambertMaterial({ map: textures.herbe, vertexColors: true, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
    const basCote = new THREE.Mesh(geo, varier(matBasCote, textures.bruit, "herbe"));
    basCote.receiveShadow = ombres;
    basCote.name = "bas-cotes";
    groupe.add(basCote);
  }

  // Pistes annexes (piste de location, accès aux stands) : décor roulable.
  const matAnnexe = new THREE.MeshStandardMaterial({ map: textures.asphalte, color: 0xd9d9d9, roughness: 0.72, ...dessus });
  varier(matAnnexe, textures.bruit, "asphalte");
  for (const annexe of piste.donnees.autresPistes) {
    const pts = reechantillonner(annexe.points, 1.5, false).points;
    if (pts.length < 2) continue;
    const g = [];
    const d = [];
    for (let i = 0; i < pts.length; i++) {
      const a = pts[Math.max(0, i - 1)];
      const b = pts[Math.min(pts.length - 1, i + 1)];
      const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      const nx = -(b[1] - a[1]) / l;
      const nz = (b[0] - a[0]) / l;
      g.push([pts[i][0] - nx * 3.2, pts[i][1] - nz * 3.2]);
      d.push([pts[i][0] + nx * 3.2, pts[i][1] + nz * 3.2]);
    }
    const m = new THREE.Mesh(ruban(g, d, { y: -0.004, pasUv: 4, largeurUv: 1.6 }), matAnnexe);
    m.receiveShadow = ombres;
    groupe.add(m);
  }

  // Routes d'accès.
  const matRoute = new THREE.MeshLambertMaterial({ color: 0x77797a, ...dessus });
  for (const route of piste.donnees.site.routes) {
    const pts = reechantillonner(route.points, 3, false).points;
    if (pts.length < 2) continue;
    const demi = route.type === "service" ? 2 : 2.8;
    const g = [];
    const d = [];
    for (let i = 0; i < pts.length; i++) {
      const a = pts[Math.max(0, i - 1)];
      const b = pts[Math.min(pts.length - 1, i + 1)];
      const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      g.push([pts[i][0] + ((b[1] - a[1]) / l) * demi, pts[i][1] - ((b[0] - a[0]) / l) * demi]);
      d.push([pts[i][0] - ((b[1] - a[1]) / l) * demi, pts[i][1] + ((b[0] - a[0]) / l) * demi]);
    }
    groupe.add(new THREE.Mesh(ruban(g, d, { y: -0.008 }), matRoute));
  }

  // Bacs à gravier.
  const matGravier = new THREE.MeshLambertMaterial({ color: 0xc9b98f, ...dessus });
  for (const bac of piste.donnees.site.sable) {
    const m = new THREE.Mesh(polygoneAuSol(bac, -0.006), matGravier);
    m.receiveShadow = ombres;
    groupe.add(m);
  }

  // Lignes blanches de bord de piste, à la peinture écaillée : l'asphalte
  // transparaît là où elle manque.
  const PAS_PEINTURE = 7; // longueur couverte par la texture, en mètres
  const peinture = (decalage) => new THREE.MeshLambertMaterial({ color: 0xdedcd3, alphaMap: textures.peinture, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: decalage, polygonOffsetUnits: decalage });
  const matLigne = peinture(-4);
  for (const cote of [-1, 1]) {
    const interieur = tous.map((i) => bord(i, cote * (demiLargeur[i] - 0.3)));
    const exterieur = tous.map((i) => bord(i, cote * (demiLargeur[i] - 0.18)));
    const g = cote < 0 ? ruban(exterieur, interieur, { ferme: true, y: 0.004, pasUv: PAS_PEINTURE }) : ruban(interieur, exterieur, { ferme: true, y: 0.004, pasUv: PAS_PEINTURE });
    const m = new THREE.Mesh(g, matLigne);
    m.receiveShadow = ombres;
    groupe.add(m);
  }

  // Vibreurs rouges et blancs, en volume : rampe côté piste, plat, retombée
  // vers l'herbe. La texture dessine les dents et l'usure.
  const positions = [];
  const couleurs = [];
  const uvs = [];
  const rouge = new THREE.Color(0xa83a30);
  const blanc = new THREE.Color(0xd9d6cb);
  // Chaque bloc a vieilli à sa façon : plus ou moins passé, plus ou moins sale.
  const age = (bloc, graine) => { const v = Math.sin(bloc * 12.9898 + graine) * 43758.5453; return v - Math.floor(v); };
  const teinteBloc = new THREE.Color();
  const passe = new THREE.Color(0x9d8f84);
  // Profil en travers : [part de la largeur, hauteur].
  const h = D.vibreurHauteur;
  const profil = [[0, 0.004], [0.5, h * 0.8], [0.86, h], [1, 0]];
  for (const [drapeaux, cote] of [[piste.vibreurD, 1], [piste.vibreurG, -1]]) {
    for (const [debut, longueur] of plages(drapeaux)) {
      for (let k = 0; k < longueur - 1; k++) {
        const i = (debut + k) % n;
        const j = (i + 1) % n;
        const bloc = Math.floor((i * pas) / 1.2);
        const c = teinteBloc.copy(bloc % 2 ? rouge : blanc).lerp(passe, 0.32 * age(bloc, 1.7)).multiplyScalar(0.84 + 0.2 * age(bloc, 4.1));
        for (let p = 0; p < profil.length - 1; p++) {
          const [t0, y0] = profil[p];
          const [t1, y1] = profil[p + 1];
          const a0 = bord(i, cote * (demiLargeur[i] + t0 * D.vibreurLargeur));
          const a1 = bord(i, cote * (demiLargeur[i] + t1 * D.vibreurLargeur));
          const b0 = bord(j, cote * (demiLargeur[j] + t0 * D.vibreurLargeur));
          const b1 = bord(j, cote * (demiLargeur[j] + t1 * D.vibreurLargeur));
          const vi = (i * pas) / 1.68; // quatre dents de 42 cm
          const vj = vi + pas / 1.68;
          // [point, hauteur, u, v] ; l'ordre des sommets dépend du côté.
          const quad = cote > 0
            ? [[a0, y0, t0, vi], [a1, y1, t1, vi], [b0, y0, t0, vj], [a1, y1, t1, vi], [b1, y1, t1, vj], [b0, y0, t0, vj]]
            : [[a1, y1, t1, vi], [a0, y0, t0, vi], [b1, y1, t1, vj], [a0, y0, t0, vi], [b0, y0, t0, vj], [b1, y1, t1, vj]];
          for (const [pt, y, u, v] of quad) {
            positions.push(pt[0], y, pt[1]);
            uvs.push(u, v);
            couleurs.push(c.r, c.g, c.b);
          }
        }
      }
    }
  }
  const geoVibreurs = new THREE.BufferGeometry();
  geoVibreurs.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geoVibreurs.setAttribute("color", new THREE.Float32BufferAttribute(couleurs, 3));
  geoVibreurs.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geoVibreurs.computeVertexNormals();
  const vibreurs = new THREE.Mesh(
    geoVibreurs,
    new THREE.MeshStandardMaterial({ vertexColors: true, map: textures.vibreur, normalMap: reliefVibreur(), roughness: 0.72, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }),
  );
  vibreurs.receiveShadow = ombres;
  vibreurs.name = "vibreurs";
  groupe.add(vibreurs);

  // Barrières du pourtour : face côté piste, dessus, face arrière.
  textures.barriere.repeat.set(0.25, 1); // l'image couvre 8 m
  const matBarriere = new THREE.MeshStandardMaterial({ map: textures.barriere, roughness: 0.6, side: THREE.DoubleSide });
  const matDessus = new THREE.MeshStandardMaterial({ color: 0xb7b6b0, roughness: 0.7, side: THREE.DoubleSide });
  const epaisseur = 0.4;
  const mur = (ligne, hauteur) => {
    const m = ligne.length;
    const pos = new Float32Array(m * 6);
    const uv = new Float32Array(m * 4);
    let l = 0;
    for (let i = 0; i < m; i++) {
      if (i > 0) l += Math.hypot(ligne[i][0] - ligne[i - 1][0], ligne[i][1] - ligne[i - 1][1]);
      pos.set([ligne[i][0], 0, ligne[i][1], ligne[i][0], hauteur, ligne[i][1]], i * 6);
      uv.set([l / 2, 0, l / 2, 1], i * 4);
    }
    const idx = [];
    for (let i = 0; i < m - 1; i++) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    g.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  };
  for (let c = 0; c < 2; c++) {
    const cote = c === 0 ? 1 : -1;
    const drapeaux = Array.from(piste.barriere[c], (v) => (v < Infinity ? 1 : 0));
    for (const [debut, longueur] of plages(drapeaux)) {
      const avant = [];
      const arriere = [];
      for (let k = 0; k < longueur; k++) {
        const i = (debut + k) % n;
        avant.push(bord(i, cote * piste.barriere[c][i]));
        arriere.push(bord(i, cote * (piste.barriere[c][i] + epaisseur)));
      }
      if (longueur === n) {
        avant.push(avant[0]);
        arriere.push(arriere[0]);
      }
      for (const ligne of [avant, arriere]) {
        const m = new THREE.Mesh(mur(ligne, D.barriereHauteur), matBarriere);
        m.castShadow = ombres;
        m.receiveShadow = ombres;
        groupe.add(m);
      }
      groupe.add(new THREE.Mesh(ruban(avant, arriere, { y: D.barriereHauteur }), matDessus));
    }
  }

  // Ligne de départ en damier.
  const hw0 = demiLargeur[0];
  const ligneDepart = new THREE.Mesh(new THREE.PlaneGeometry(hw0 * 2 - 0.7, 0.8), new THREE.MeshLambertMaterial({ map: textures.damier, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -5 }));
  textures.damier.repeat.set(Math.round((hw0 * 2 - 0.7) / 1.6), 1);
  ligneDepart.rotation.set(-Math.PI / 2, 0, 0);
  const pivotLigne = new THREE.Group();
  pivotLigne.position.set(x[0], 0.006, z[0]);
  pivotLigne.rotation.y = -Math.atan2(tz[0], tx[0]) + Math.PI / 2;
  pivotLigne.add(ligneDepart);
  groupe.add(pivotLigne);

  // Grille de départ : deux files décalées, derrière la ligne. Toutes les
  // marques tiennent dans un seul maillage.
  {
    const pos = [];
    const uv = [];
    const idx = [];
    for (let place = 0; place < D.grillePlaces; place++) {
      const p = positionGrille(piste, place);
      const c = Math.cos(p.cap);
      const s = Math.sin(p.cap);
      // Rectangles [centre avant, centre droite, longueur, largeur] dans le repère de la place.
      for (const [cx, cz, lx, lz] of [[1.15, 0, 0.12, 1.5], [0.8, -0.75, 0.7, 0.1], [0.8, 0.75, 0.7, 0.1]]) {
        const base = pos.length / 3;
        const long = Math.max(lx, lz) / PAS_PEINTURE;
        const v0 = (place * 0.37 + cz * 0.21 + cx) % 1;
        for (const [fx, fz] of [[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]]) {
          const lxp = cx + fx * lx;
          const lzp = cz + fz * lz;
          pos.push(p.x + lxp * c - lzp * s, 0.006, p.z + lxp * s + lzp * c);
          if (lx > lz) uv.push(fz + 0.5, v0 + (fx + 0.5) * long);
          else uv.push(fx + 0.5, v0 + (fz + 0.5) * long);
        }
        idx.push(base, base + 2, base + 1, base, base + 3, base + 2);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    const grille = new THREE.Mesh(geo, peinture(-5));
    grille.receiveShadow = ombres;
    grille.name = "grille";
    groupe.add(grille);
  }

  return groupe;
}
