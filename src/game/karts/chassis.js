// Châssis du kart : cadre en tubes cintrés et soudés, plancher, chapes de fusée,
// colonne de direction, réservoir, commandes. Chaque pièce est posée là où un vrai
// cadre la porte ; formes génériques, sans modèle précis.
//
// Repère du kart : x vers l'avant, y vers le haut, z vers la droite.

import * as THREE from "three";
import { mergeGeometries, toCreasedNormals } from "three/addons/utils/BufferGeometryUtils.js";
import { ZONES } from "../render/grain.js";
import { V, boulon, cintrer, entre, profiler, rectangle, refleter, repere, reunir, soudure, souple, tole, tourner } from "./outils.js";

const X_ = V(1, 0, 0);
const Y_ = V(0, 1, 0);
const Z_ = V(0, 0, 1);

// Pièce en plastique translucide sans niveau de carburant : elle lit la bande unie de
// la texture du réservoir.
const uni = (g) => {
  const n = g.index ? g.toNonIndexed() : g;
  n.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(n.attributes.position.count * 2).map((_, i) => (i % 2 ? 0.5 : 0.97)), 2));
  return n;
};

export const CADRE = { y: 0.075, z: 0.27, r: 0.017, arriere: -0.67, avant: 0.83 };

// `avantCG` : x de l'essieu avant. `banjo`, `carburateur` : bouts de la durite de frein
// et du câble de gaz, côté moteur (voir moteur.js).
export function construireChassis(M, { a, b, banjo, carburateur, pedale }) {
  const pieces = new Map();
  const poser = (mat, ...g) => {
    if (!pieces.has(mat)) pieces.set(mat, []);
    pieces.get(mat).push(...g);
  };
  const { y, z, r, arriere, avant } = CADRE;

  // Tube droit ou cintré, soudé à ses extrémités : `soudes` donne, pour le premier et
  // le dernier bout, le tube qui le reçoit [point, direction, rayon].
  const tube = (points, rayon, soudes = [], cotes = 12) => {
    const p = cintrer(points, 0.045);
    poser(M.cadre, profiler(p, rayon, cotes));
    soudes.forEach((s, i) => {
      if (!s) return;
      const [de, vers] = i ? [p.at(-1), p.at(-2)] : [p[0], p[1]];
      poser(M.cadre, soudure(de, vers, rayon, s[0], s[1], s[2]));
    });
  };
  const longeron = (x, c) => [V(x, y, c * z), X_, r];

  // Cadre fermé : deux longerons et leurs deux bouts, d'un seul tube cintré.
  poser(M.cadre, profiler(cintrer([[0.1, y, -z], [avant, y, -z], [avant, y, z], [arriere, y, z], [arriere, y, -z], [0.1, y, -z]], 0.07, 7).slice(0, -1), r, 16, { boucle: true }));
  // Traverses. Celle de x = 0,1 prolonge les pattes latérales de la ceinture.
  for (const x of [0.1, 0.52]) tube([[x, y, -z], [x, y, z]], 0.015, [longeron(x, -1), longeron(x, 1)]);
  // Goussets dans les angles avant.
  for (const c of [-1, 1]) {
    for (const [x, s] of [[0.52, 1], [0.1, -1]]) poser(M.cadre, refleter(tole([[0, 0], [0.055, 0], [0, 0.055]], 0.004, [[0.018, 0.018, 0.006]], 0.005).rotateX(Math.PI / 2), s, 1, -c).translate(x + s * 0.013, y + 0.002, c * (z - 0.015)));
  }

  // Plancher : tôle noire à bords relevés, vissée sur les traverses, polie et rayée
  // sous les pieds.
  poser(M.plastique, tole(rectangle(0.94, 0.502), 0.005, [], 0.02).rotateX(-Math.PI / 2).translate(0.215, 0.0565, 0));
  for (const c of [-1, 1]) poser(M.plastique, new THREE.BoxGeometry(0.9, 0.012, 0.003).translate(0.215, 0.066, c * 0.2475));
  // Nervures embouties dans la longueur.
  for (const dz of [-0.17, -0.06, 0.06, 0.17]) for (const [x0, x1] of [[0.13, 0.495], [0.545, 0.67]]) poser(M.plastique, new THREE.CapsuleGeometry(0.005, x1 - x0, 2, 6).rotateZ(Math.PI / 2).scale(1, 0.55, 1).translate((x0 + x1) / 2, 0.0613, dz));
  for (const c of [-1, 1]) for (const x of [0.12, 0.3, 0.505, 0.67]) poser(M.acier, boulon(V(x, 0.0614, c * 0.228), Y_, 0.0055, { rondelle: 0.0105 }));
  {
    const [sx, sy, sw, sh] = ZONES.semelle;
    const sale = [];
    for (const c of [-1, 1]) for (const [x, zc, l, h, s] of [[0.6, 0.19, 0.17, 0.1, 1], [0.43, 0.15, 0.24, 0.13, -1]]) {
      const g = new THREE.PlaneGeometry(l, h).rotateX(-Math.PI / 2).translate(x, 0.0664, c * zc);
      const uv = g.attributes.uv;
      for (let i = 0; i < 4; i++) uv.setXY(i, (sx + (s * c > 0 ? uv.getX(i) : 1 - uv.getX(i)) * sw) / 1024, 1 - (sy + uv.getY(i) * sh) / 1024);
      sale.push(g.toNonIndexed());
    }
    // Plaque du kart, rivetée sur la traverse du siège.
    const [px, py, pw, ph] = ZONES.plaque;
    const plaque = new THREE.PlaneGeometry(0.06, 0.035).rotateX(-0.5).rotateY(-Math.PI / 2).translate(0.083, 0.099, 0.2);
    const uv = plaque.attributes.uv;
    for (let i = 0; i < 4; i++) uv.setXY(i, (px + uv.getX(i) * pw) / 1024, 1 - (py + (1 - uv.getY(i)) * ph) / 1024);
    poser(M.decor, ...sale, plaque.toNonIndexed());
  }

  // Train avant : traverse basse, chapes de fusée en C, axes de pivot. Le moyeu de
  // fusée tourne entre les deux joues de la chape.
  const xt = a - 0.02;
  const yt = 0.1;
  const rt = 0.016;
  poser(M.cadre, profiler([V(xt, yt, -0.413), V(xt, yt, 0.413)], rt, 20));
  for (const c of [-1, 1]) {
    // La traverse passe au-dessus des longerons, dans une selle soudée.
    poser(M.cadre, tole([[-0.03, 0], [0.03, 0], [0.02, 0.022], [-0.02, 0.022]], 0.03, [], 0.004).translate(xt, 0.084, c * z - 0.015));
    poser(M.cadre, soudure(V(xt, yt, c * 0.3), V(xt, yt, c * 0.4), rt, V(xt, yt, c * 0.4145), V(0, 1, 0), 0.0035, 0.003));
    // Joue verticale, échancrée derrière pour le bras de direction, et deux pattes
    // percées. L'ensemble tient dans le creux de la jante, qui tourne autour.
    poser(M.cadre, tole([[-0.026, -0.04], [0.028, -0.04], [0.028, 0.04], [-0.026, 0.04], [-0.026, 0.021], [-0.002, 0.016], [-0.002, -0.009], [-0.026, -0.013]], 0.006, [], 0.003).translate(a, 0.125, c * 0.4155 - 0.003));
    const patte = [[-0.026, 0], [0.028, 0], [0.02, 0.04], [0.008, 0.048], [-0.008, 0.048], [-0.02, 0.04]];
    for (const h of [0.085, 0.1595]) {
      const g = tole(patte, 0.0055, [[0, 0.0305, 0.0085]], 0.005).rotateX(Math.PI / 2);
      if (c < 0) g.rotateY(Math.PI);
      poser(M.cadre, g.translate(a, h + 0.0055, c * 0.4145));
    }
    // Axe de pivot : vis longue, rondelles de réglage de la hauteur, écrou freiné.
    poser(M.acier, entre(V(a, 0.08, c * 0.445), V(a, 0.17, c * 0.445), 0.0082, 18));
    poser(M.acier, boulon(V(a, 0.165, c * 0.445), Y_, 0.0112, { rondelle: 0.0155 }), boulon(V(a, 0.085, c * 0.445), Y_.clone().negate(), 0.0105, { rondelle: 0.0145, filet: 0.002 }));
    poser(M.moteur, new THREE.CylinderGeometry(0.0155, 0.0155, 0.0036, 22).translate(a, 0.1577, c * 0.445));
  }

  // Pattes des pare-chocs avant et arrière, du nez et des pontons.
  for (const c of [-1, 1]) {
    const ceinture = (x, h, zc) => [V(x, h, zc), Y_, 0.002];
    tube([[0.755, y, c * z], [0.86, 0.085, c * 0.292], [a + 0.404, 0.13, c * 0.3]], 0.012, [longeron(0.755, c), ceinture(a + 0.404, 0.13, c * 0.3)]);
    tube([[-0.595, y, c * z], [-0.7, 0.088, c * 0.293], [-b - 0.304, 0.135, c * 0.3]], 0.012, [longeron(-0.595, c)]);
    tube([[0.1, y, c * z], [0.1, 0.13, c * 0.668]], 0.012, [longeron(0.1, c)]);
    // Passe-tube en caoutchouc là où cette patte sort du ponton.
    poser(M.plastique, new THREE.TorusGeometry(0.0145, 0.004, 8, 24).applyMatrix4(repere(V(0.1, 0.1265, c * 0.6435), V(0, 0.055, c * 0.398))));
    // Supports du ponton : équerres cintrées, sous ses vis.
    for (const [x, h] of [[-0.07, 0.205], [0.285, 0.19]]) tube([[x, y, c * z], [x, y + 0.012, c * 0.5], [x, h, c * 0.52]], 0.009, [longeron(x, c)], 12);
    // Pattes du nez, soudées au bout du cadre.
    tube([[avant, y, c * 0.17], [avant + 0.012, 0.14, c * 0.18], [avant, 0.212, c * 0.235]], 0.008, [[V(avant, y, c * 0.17), Z_, r]], 12);
  }

  // Berceau du moteur : tube cintré à l'extérieur du longeron droit. La platine du
  // moteur est bridée dessus (voir moteur.js).
  tube([[-0.117, y + 0.006, z], [-0.117, y + 0.006, 0.415], [-0.385, y + 0.006, 0.415], [-0.385, y + 0.006, z]], 0.0105, [longeron(-0.117, 1), longeron(-0.385, 1)]);

  // Direction : paliers, jambes de force et colliers. La colonne descend du volant au
  // pied, où le levier pousse les biellettes.
  const pied = V(a - 0.05, 0.1, 0);
  const volant = V(0.2, 0.5, 0);
  const axe = volant.clone().sub(pied).normalize();
  const sur = (t) => pied.clone().lerp(volant, t);
  poser(M.acier, entre(sur(-0.02), sur(0.95), 0.0105, 22));
  // Crapaudine du bas, tenue par une patte soudée à la traverse avant.
  poser(M.plastique, entre(sur(-0.018), sur(0.02), 0.0175, 22));
  poser(M.cadre, tole([[-0.02, -0.014], [0.02, -0.014], [0.02, 0.012], [-0.02, 0.012]], 0.022, [], 0.005).applyMatrix4(repere(V(a - 0.045, 0.089, 0), X_, Z_)));
  poser(M.acier, boulon(sur(-0.018), axe.clone().negate(), 0.0088, { rondelle: 0.0135 }));
  // Palier du milieu : deux demi-coquilles, chape et vis, sur deux jambes de force.
  const milieu = sur(0.5);
  poser(M.plastique, entre(sur(0.462), sur(0.538), 0.0195, 26));
  poser(M.acier, entre(sur(0.474), sur(0.526), 0.0212, 26));
  for (const t of [0.44, 0.56]) poser(M.moteur, entre(sur(t - 0.011), sur(t + 0.011), 0.0172, 22)); // bagues d'arrêt
  const normaleCol = V(axe.y, -axe.x, 0); // vers l'avant et le haut
  for (const c of [-1, 1]) {
    poser(M.acier, tole(rectangle(0.022, 0.026), 0.0045, [], 0.004).applyMatrix4(repere(milieu.clone().add(V(0, 0, c * 0.0205)), Z_.clone().multiplyScalar(c), axe)));
    poser(M.acier, boulon(milieu.clone().add(V(0, 0, c * 0.024)), V(0, 0, c), 0.0058));
    const q = V(xt, yt + 0.01, c * 0.108);
    tube([milieu.clone().add(V(0, 0, c * 0.019)).addScaledVector(normaleCol, 0.006), q], 0.008, [], 14);
  }

  // Réservoir central en polyéthylène, entre les jambes et derrière la colonne. Sa face
  // avant suit l'inclinaison de la colonne.
  {
    const profil = [[0.205, 0.072], [0.43, 0.072], [0.43, 0.185], [0.332, 0.293], [0.212, 0.293], [0.198, 0.27]];
    const forme = new THREE.Shape();
    const rc = 0.026;
    profil.forEach(([px, py], i) => {
      const vers = ([u, v]) => {
        const l = Math.hypot(u - px, v - py);
        const k = Math.min(rc, l * 0.45) / l;
        return [px + (u - px) * k, py + (v - py) * k];
      };
      const p = vers(profil[(i + profil.length - 1) % profil.length]);
      const q = vers(profil[(i + 1) % profil.length]);
      if (i) forme.lineTo(...p);
      else forme.moveTo(...p);
      forme.quadraticCurveTo(px, py, ...q);
    });
    forme.closePath();
    const corps = (bord, demi, biseau) => toCreasedNormals(new THREE.ExtrudeGeometry(forme, { depth: 2 * (demi - biseau), bevelEnabled: true, bevelThickness: biseau, bevelSize: biseau, bevelOffset: bord - biseau, bevelSegments: 5, curveSegments: 5 }).translate(0, 0, -(demi - biseau)), 0.8);
    const habiller = (n) => {
      const p = n.attributes.position;
      const uv = new Float32Array(p.count * 2);
      for (let i = 0; i < p.count; i++) uv.set([THREE.MathUtils.clamp((p.getX(i) - 0.19) / 0.28 + p.getZ(i) * 0.6, 0.02, 0.9), (p.getY(i) - 0.072) / 0.224], i * 2);
      n.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
      return n;
    };
    poser(M.reservoir, habiller(corps(0, 0.082, 0.024)), habiller(corps(0.0032, 0.0022, 0.001))); // et joint de moulage
    // Graduations en litres sur les deux flancs, moulées dans la paroi.
    const [jx, jy, jl, jh] = ZONES.jauge;
    for (const c of [-1, 1]) {
      const g = new THREE.PlaneGeometry(0.026, 0.182);
      if (c < 0) g.rotateY(Math.PI);
      const t = g.attributes.uv;
      for (let i = 0; i < 4; i++) t.setXY(i, (jx + t.getY(i) * jl) / 1024, 1 - (jy + t.getX(i) * jh) / 1024);
      poser(M.decor, g.translate(0.368, 0.1755, c * 0.0826).toNonIndexed());
    }
    // Sangles de tenue, en bas, boulonnées au plancher.
    for (const c of [-1, 1]) {
      poser(M.moteur, tole([[0, 0], [0.05, 0], [0.05, 0.014], [0, 0.026]], 0.003, [], 0.003).translate(0.29, 0.0615, c * 0.0835 - 0.0015));
      poser(M.moteur, tole(rectangle(0.05, 0.022), 0.003, [], 0.003).rotateX(-Math.PI / 2).translate(0.315, 0.0615, c * 0.0945));
      poser(M.acier, boulon(V(0.315, 0.0645, c * 0.096), Y_, 0.0052));
    }
    // Goulot fileté, bouchon cranté et sa retenue, mise à l'air libre.
    const haut = V(0.262, 0.2925, 0.012);
    poser(M.reservoir, uni(new THREE.CylinderGeometry(0.0245, 0.029, 0.012, 28).translate(haut.x, haut.y + 0.004, haut.z)));
    poser(M.plastique, tourner([[0.029, 0.008], [0.029, 0.024], [0.0268, 0.0275], [0.011, 0.0275], [0.0095, 0.0305], [0, 0.0305]], 30).rotateX(-Math.PI / 2).translate(haut.x, haut.y, haut.z));
    for (let k = 0; k < 12; k++) {
      const t = (k / 12) * Math.PI * 2;
      poser(M.plastique, new THREE.BoxGeometry(0.0026, 0.0135, 0.0036).rotateY(-t).translate(haut.x + Math.cos(t) * 0.0294, haut.y + 0.0165, haut.z + Math.sin(t) * 0.0294));
    }
    const event = [[haut.x, haut.y + 0.03, haut.z], [haut.x, haut.y + 0.045, haut.z], [0.245, 0.337, 0.03], [0.222, 0.325, 0.058], [0.208, 0.25, 0.088], [0.208, 0.12, 0.093], [0.208, 0.066, 0.094]];
    poser(M.plastique, profiler(souple(event, 32), 0.0034, 7));
    // Alimentation : du bas du réservoir au longeron droit, filtre, puis le moteur.
    const essence = [[0.215, 0.1, 0.05], [0.185, 0.096, 0.06], [0.165, 0.08, 0.11], [0.155, 0.083, 0.2], [0.14, 0.1, 0.25], [0.09, 0.1032, 0.262], [0.02, 0.1032, 0.262], [-0.07, 0.105, 0.264], [-0.115, 0.125, 0.3], [-0.14, 0.175, 0.36], [-0.155, 0.22, 0.392]];
    poser(M.reservoir, uni(profiler(souple(essence, 42), 0.0038, 7)));
    poser(M.plastique, tourner([[0.0048, 0], [0.0095, 0.003], [0.0095, 0.03], [0.0048, 0.033]], 16).rotateY(Math.PI / 2).translate(0.03, 0.1052, 0.262));
  }

  // Commandes, du téton de pédale au moteur et au frein. `pedale(c)` donne la place de
  // l'embout à mi-course.
  {
    // Gaz : butée de gaine réglable sur une équerre, gaine souple qui passe sous la
    // traverse avant par l'extérieur du longeron, puis court sur son dessus.
    const e = pedale(1);
    const arret = V(0.69, 0.118, 0.272);
    poser(M.acier, entre(e, arret, 0.0013, 6));
    poser(M.cadre, tole([[-0.011, 0], [0.011, 0], [0.011, 0.04], [-0.011, 0.04]], 0.003, [[0, 0.03, 0.0045]], 0.004).rotateY(Math.PI / 2).translate(arret.x - 0.0015, 0.088, arret.z));
    const vers = e.clone().sub(arret).normalize();
    poser(M.acier, entre(arret.clone().addScaledVector(vers, -0.01), arret.clone().addScaledVector(vers, 0.016), 0.0034, 10));
    poser(M.acier, tourner([[0.0064, -0.002], [0.0064, 0.002], [0, 0.002]], 6, true).applyMatrix4(repere(arret.clone().addScaledVector(vers, 0.005), vers)));
    const gaine = [arret.clone().addScaledVector(vers, -0.008), [0.662, 0.109, 0.279], [0.634, 0.087, 0.291], [0.605, 0.0745, 0.2928], [0.54, 0.074, 0.2928], [0.475, 0.077, 0.2925], [0.43, 0.092, 0.284], [0.385, 0.0965, 0.272], [0.3, 0.0968, 0.271], [0.1, 0.0968, 0.271], [-0.04, 0.0968, 0.272], [-0.1, 0.104, 0.29], [-0.13, 0.15, 0.335], [-0.142, 0.21, 0.36], [-0.158, 0.262, 0.362], carburateur.clone().add(V(0, 0.022, 0)), carburateur];
    poser(M.plastique, profiler(souple(gaine, 60), 0.0042, 7));
    // Frein : maître-cylindre posé sur le longeron gauche, poussoir sous soufflet,
    // bocal, puis durite tressée jusqu'au banjo de l'étrier.
    const f = pedale(-1);
    const mc = V(0.652, 0.1165, -0.277);
    const pousse = f.clone().sub(mc).normalize();
    const le = (d) => mc.clone().addScaledVector(pousse, d);
    poser(M.acier, entre(f, le(0.03), 0.0038, 10));
    for (const [d, rr] of [[0.03, 0.0095], [0.0365, 0.0085], [0.043, 0.0075], [0.0495, 0.0062]]) poser(M.plastique, entre(le(d - 0.0035), le(d + 0.002), rr, 16, rr * 0.72));
    poser(M.fonte, entre(le(-0.036), le(0.028), 0.0115, 22), entre(le(0.016), le(0.021), 0.0145, 22));
    poser(M.moteur, entre(le(-0.041), le(-0.035), 0.0095, 6));
    poser(M.cadre, tole(rectangle(0.05, 0.02), 0.014, [], 0.003).rotateX(-Math.PI / 2).translate(0.648, 0.0905, -0.275));
    for (const d of [-0.018, 0.012]) poser(M.acier, boulon(le(d).add(V(0, 0.0105, 0)), Y_, 0.0045));
    const bocal = le(-0.004).add(V(0, 0.011, 0));
    poser(M.reservoir, uni(tourner([[0.009, 0], [0.0125, 0.004], [0.0125, 0.02], [0, 0.02]], 22).rotateX(-Math.PI / 2).translate(bocal.x, bocal.y, bocal.z)));
    poser(M.plastique, tourner([[0.0138, 0.018], [0.0138, 0.0245], [0.012, 0.0265], [0, 0.0265]], 22).rotateX(-Math.PI / 2).translate(bocal.x, bocal.y, bocal.z));
    const durite = [le(-0.04), [0.6, 0.094, -0.292], [0.575, 0.0775, -0.2942], [0.5, 0.074, -0.2942], [0.455, 0.08, -0.2935], [0.41, 0.0955, -0.283], [0.37, 0.0983, -0.272], [0.1, 0.0983, -0.271], [-0.18, 0.0983, -0.271], [-0.25, 0.105, -0.276], [-0.315, 0.132, -0.286], [-0.368, 0.176, -0.294], [-0.414, 0.221, -0.297], [-0.462, 0.246, -0.292], [-0.505, 0.237, -0.277], banjo.clone().add(V(0.0075, 0.016, -0.004)), banjo];
    poser(M.plastique, profiler(souple(durite, 64), 0.0054, 8));
    for (const i of [0, 1]) {
      const l = souple(durite, 64);
      const [p, q] = i ? [l.at(-2), l.at(-6)] : [l[1], l[5]];
      poser(M.acier, entre(p, q, 0.0066, 12));
    }
    // Colliers serrés autour du longeron et de sa commande.
    const ceindre = (x, c, h) => {
      const g = new THREE.TorusGeometry(0.0188, 0.0011, 4, 18).rotateY(Math.PI / 2).scale(1.6, 1.13, 1);
      poser(M.plastique, g.translate(x, y + h, c * z), new THREE.BoxGeometry(0.005, 0.0044, 0.0062).translate(x, y + 0.0215 + h * 2, c * (z - 0.006)));
    };
    for (const x of [0.345, 0.2, 0.05]) ceindre(x, 1, 0.003);
    for (const x of [0.33, 0.19, 0.02, -0.16]) ceindre(x, -1, 0.0035);
  }

  // Repose-talons : barre à l'arrière des pédales, soudée au longeron et au plancher.
  for (const c of [-1, 1]) {
    tube([[0.656, 0.0895, c * z], [0.656, 0.0895, c * 0.15], [0.656, 0.061, c * 0.138]], 0.0105, [[V(0.656, y, c * z), X_, r]]);
    // Axe de pédale, du longeron à une patte sur le bout du cadre, avec sa goupille.
    poser(M.acier, entre(V(0.76, y, c * 0.157), V(0.76, y, c * z), 0.0075, 18));
    poser(M.cadre, tole([[-0.014, -0.014], [0.07, -0.011], [0.07, 0.011], [-0.014, 0.014]], 0.005, [], 0.008).translate(0.76, y, c * 0.163 - 0.0025));
    poser(M.acier, boulon(V(0.76, y, c * 0.1595), V(0, 0, -c), 0.0075));
  }

  const sortie = [];
  for (const [mat, liste] of pieces) {
    const avecUv = mat === M.reservoir || mat === M.decor;
    sortie.push(new THREE.Mesh(avecUv ? mergeGeometries(liste) : reunir(liste), mat));
  }
  return sortie;
}
