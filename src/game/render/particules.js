// Particules soulevées par les roues : poussière et brins arrachés hors piste,
// fumée de gomme quand un pneu glisse sur l'asphalte. Tout est dessiné en un seul appel, et en aucun quand rien ne
// vole. La simulation se fait ici ; elle lit l'état du kart sans le modifier.

import * as THREE from "three";
import { SURFACE } from "../track/track.js";

const G = 9.81;
// dur : 0 pour une bouffée floue, 1 pour un brin net et allongé.
// taille au départ et à la fin (m), vie (s), opacité, freinage par l'air (1/s).
const SORTES = {
  poussiere: { dur: 0, taille: [0.2, 1.1], vie: 0.9, opacite: 0.42, air: 2.6, poids: -0.03, teintes: [[0.7, 0.64, 0.5], [0.63, 0.6, 0.46]] },
  fumee: { dur: 0, taille: [0.18, 1.15], vie: 0.85, opacite: 0.34, air: 2.2, poids: -0.08, teintes: [[0.82, 0.83, 0.85], [0.76, 0.77, 0.79]] },
  brin: { dur: 1, taille: [0.06, 0.06], vie: 0.8, opacite: 0.95, air: 1.3, poids: 1, teintes: [[0.36, 0.45, 0.2], [0.5, 0.52, 0.28], [0.44, 0.42, 0.24]] },
};

const SOMMETS = `
attribute vec4 teinte;
attribute vec3 forme; // taille, dureté, angle
uniform float hauteur;
varying vec4 vTeinte;
varying float vDur;
varying vec2 vAxe;
#include <fog_pars_vertex>
void main() {
  vec4 mvPosition = modelViewMatrix * vec4( position, 1.0 );
  gl_Position = projectionMatrix * mvPosition;
  float loin = max( 0.05, - mvPosition.z );
  gl_PointSize = clamp( forme.x * projectionMatrix[1][1] * hauteur * 0.5 / loin, 1.5, hauteur * 0.45 );
  vTeinte = teinte;
  // Une bouffée qui arrive sur la caméra s'efface au lieu de voiler l'écran.
  vTeinte.a *= mix( smoothstep( 0.5, 1.8, loin ), 1.0, forme.y );
  vDur = forme.y;
  vAxe = vec2( cos( forme.z ), sin( forme.z ) );
  #include <fog_vertex>
}`;
const FRAGMENTS = `
varying vec4 vTeinte;
varying float vDur;
varying vec2 vAxe;
#include <common>
#include <fog_pars_fragment>
void main() {
  vec2 p = gl_PointCoord * 2.0 - 1.0;
  // Un brin est une ellipse fine, tournée selon son angle.
  p = vec2( dot( p, vAxe ), dot( p, vec2( - vAxe.y, vAxe.x ) ) * mix( 1.0, 7.5, vDur ) );
  float r = dot( p, p );
  if ( r > 1.0 ) discard;
  float voile = ( 1.0 - r ) * ( 1.0 - r );
  gl_FragColor = vec4( vTeinte.rgb, vTeinte.a * mix( voile, smoothstep( 1.0, 0.6, r ), vDur ) );
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}`;

// `roues` : quatre positions [x, z] dans le repère du kart, dans l'ordre de
// `etat.solRoues`. `max` borne le nombre de particules en vol.
export function creerParticules(max, roues, tirage = Math.random) {
  const vivantes = [];
  const reserve = [];
  const geo = new THREE.BufferGeometry();
  const attribut = (nom, n) => {
    const a = new THREE.BufferAttribute(new Float32Array(max * n), n).setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute(nom, a);
    return a;
  };
  const positions = attribut("position", 3);
  const teintes = attribut("teinte", 4);
  const formes = attribut("forme", 3);
  geo.setDrawRange(0, 0);
  const materiau = new THREE.ShaderMaterial({
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { hauteur: { value: 900 } }]),
    vertexShader: SOMMETS,
    fragmentShader: FRAGMENTS,
    transparent: true,
    depthWrite: false,
    fog: true,
  });
  const points = new THREE.Points(geo, materiau);
  points.name = "particules";
  points.frustumCulled = false;
  points.matrixAutoUpdate = false;
  points.renderOrder = 5;
  points.visible = false;
  const taille = new THREE.Vector2();
  points.onBeforeRender = (rendu) => {
    materiau.uniforms.hauteur.value = rendu.getDrawingBufferSize(taille).y;
  };

  const couleur = new THREE.Color();
  const entre = (a, b) => a + (b - a) * tirage();
  const reste = new Float32Array(roues.length * 5); // fractions de particule à émettre
  const noms = Object.keys(SORTES);

  // Émet `debit` particules par seconde depuis la roue `r`.
  function emettre(nom, r, debit, dt, e, { jet, haut, ecart }) {
    const k = r * noms.length + noms.indexOf(nom);
    reste[k] = Math.min(6, reste[k] + debit * dt);
    const c = Math.cos(e.cap);
    const s = Math.sin(e.cap);
    for (; reste[k] >= 1; reste[k]--) {
      if (vivantes.length >= max) return;
      const sorte = SORTES[nom];
      const p = reserve.pop() ?? { pos: [0, 0, 0], vit: [0, 0, 0], rvb: [0, 0, 0] };
      const lx = roues[r][0] - 0.1 + entre(-0.08, 0.08);
      const lz = roues[r][1] + entre(-0.08, 0.08);
      // Vitesse propre : une part de celle du kart. Le haut d'un pneu avance
      // plus vite que le kart : les éclats partent aussi vers l'avant.
      const vx = e.vx * jet * (sorte.dur ? entre(0.6, 1.35) : entre(0.85, 1.15)) + entre(-0.5, 0.5);
      const vz = e.vy * jet + entre(-ecart, ecart) + Math.sign(roues[r][1]) * ecart * 0.5;
      p.sorte = sorte;
      p.age = 0;
      p.vie = sorte.vie * entre(0.7, 1.2);
      p.echelle = entre(0.6, 1.3);
      p.angle = entre(0, Math.PI);
      p.tour = entre(-9, 9);
      p.pos[0] = e.x + lx * c - lz * s;
      p.pos[1] = 0.05;
      p.pos[2] = e.z + lx * s + lz * c;
      p.vit[0] = vx * c - vz * s;
      p.vit[1] = entre(haut * 0.3, haut);
      p.vit[2] = vx * s + vz * c;
      const t = sorte.teintes[Math.floor(tirage() * sorte.teintes.length)];
      couleur.setRGB(t[0], t[1], t[2], THREE.SRGBColorSpace);
      p.rvb[0] = couleur.r;
      p.rvb[1] = couleur.g;
      p.rvb[2] = couleur.b;
      vivantes.push(p);
    }
  }

  function soulever(e, dt) {
    const v = Math.hypot(e.vx, e.vy);
    if (v < 1.5) return;
    const allure = Math.min(1, v / 15);
    for (let r = 0; r < roues.length; r++) {
      const arriere = r >= 2;
      const glisse = arriere ? Math.max(e.glisseAr, e.blocage) : e.glisseAv;
      const part = arriere ? 1 : 0.55;
      const sol = e.solRoues[r];
      if (sol === SURFACE.HERBE || sol === SURFACE.GRAVIER) {
        emettre("poussiere", r, (20 + 22 * glisse) * allure * part, dt, e, { jet: 0.5, haut: 0.9, ecart: 0.5 });
        // Les roues avant projettent à hauteur du pilote : c'est ce qu'il voit.
        emettre("brin", r, (50 + 40 * glisse) * allure, dt, e, { jet: arriere ? 0.72 : 1, haut: arriere ? 2.9 : 3.4, ecart: 0.9 });
      } else if (glisse > 0.5 && v > 5) {
        // Gomme : seulement quand le pneu a vraiment lâché.
        emettre("fumee", r, ((glisse - 0.5) / 0.5) * 55 * part, dt, e, { jet: 0.5, haut: 0.5, ecart: 0.3 });
      }
    }
  }

  function avancer(dt) {
    let n = 0;
    for (let i = 0; i < vivantes.length; i++) {
      const p = vivantes[i];
      p.age += dt;
      if (p.age >= p.vie) {
        reserve.push(p);
        continue;
      }
      const { sorte, pos, vit } = p;
      const frein = Math.exp(-sorte.air * dt);
      vit[0] *= frein;
      vit[2] *= frein;
      vit[1] = vit[1] * (sorte.dur ? 1 : frein) - G * sorte.poids * dt;
      for (let a = 0; a < 3; a++) pos[a] += vit[a] * dt;
      if (sorte.dur && pos[1] < 0.012) {
        // Un éclat rebondit à peine, puis reste au sol.
        pos[1] = 0.012;
        vit[1] = Math.abs(vit[1]) > 0.8 ? -vit[1] * 0.25 : 0;
        vit[0] *= 0.5;
        vit[2] *= 0.5;
      }
      const t = p.age / p.vie;
      const large = (sorte.taille[0] + (sorte.taille[1] - sorte.taille[0]) * Math.sqrt(t)) * p.echelle;
      // Apparition rapide, disparition douce.
      const fondu = sorte.dur ? Math.min(1, (1 - t) * 4) : Math.min(1, t * 9) * (1 - t) * (1 - t);
      positions.setXYZ(n, pos[0], sorte.dur ? pos[1] : Math.max(pos[1], large * 0.3), pos[2]);
      teintes.setXYZW(n, p.rvb[0], p.rvb[1], p.rvb[2], sorte.opacite * fondu);
      formes.setXYZ(n, large, sorte.dur, p.angle + p.tour * Math.min(p.age, 0.5));
      vivantes[n++] = p;
    }
    vivantes.length = n;
    points.visible = n > 0;
    geo.setDrawRange(0, n);
    if (n) for (const a of [positions, teintes, formes]) a.needsUpdate = true;
  }

  return {
    points,
    get nombre() {
      return vivantes.length;
    },
    mettreAJour(etat, dt) {
      if (!(dt > 0)) return;
      soulever(etat, dt);
      avancer(dt);
    },
    vider() {
      reserve.push(...vivantes.splice(0));
      reste.fill(0);
      points.visible = false;
    },
    liberer() {
      geo.dispose();
      materiau.dispose();
    },
  };
}
