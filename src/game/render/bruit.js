// Bruit procédural : une petite texture raccordable, lue à plusieurs échelles
// dans le repère du monde. Elle fait varier la teinte de l'herbe et de
// l'enrobé au pixel près, là où les couleurs de sommets ne décrivent que de
// grandes plages. L'herbe, les bas-côtés et les touffes lisent le même champ.

import * as THREE from "three";
import { hasard } from "./textures.js";

const COTE = 256;

// Somme d'octaves d'un bruit de valeur périodique, étalée de 0 à 1.
function champ(graine) {
  const rnd = hasard(graine);
  const total = new Float32Array(COTE * COTE);
  let poids = 1;
  for (let cases = 4; cases <= 64; cases *= 2, poids *= 0.58) {
    const grille = Float32Array.from({ length: cases * cases }, rnd);
    for (let y = 0; y < COTE; y++) {
      const gy = (y / COTE) * cases;
      const y0 = Math.floor(gy);
      const fy = (gy - y0) ** 2 * (3 - 2 * (gy - y0));
      const l0 = y0 * cases;
      const l1 = ((y0 + 1) % cases) * cases;
      for (let x = 0; x < COTE; x++) {
        const gx = (x / COTE) * cases;
        const x0 = Math.floor(gx);
        const fx = (gx - x0) ** 2 * (3 - 2 * (gx - x0));
        const x1 = (x0 + 1) % cases;
        const haut = grille[l0 + x0] * (1 - fx) + grille[l0 + x1] * fx;
        const bas = grille[l1 + x0] * (1 - fx) + grille[l1 + x1] * fx;
        total[y * COTE + x] += poids * (haut * (1 - fy) + bas * fy);
      }
    }
  }
  const moyenne = total.reduce((s, v) => s + v, 0) / total.length;
  const ecart = Math.sqrt(total.reduce((s, v) => s + (v - moyenne) ** 2, 0) / total.length);
  return total.map((v) => Math.min(1, Math.max(0, 0.5 + ((v - moyenne) / ecart) * 0.19)));
}

export function creerBruit() {
  const a = champ(811);
  const b = champ(2903);
  const octets = new Uint8Array(COTE * COTE * 4);
  for (let i = 0; i < a.length; i++) octets.set([a[i] * 255, b[i] * 255, 0, 255], i * 4);
  const t = new THREE.DataTexture(octets, COTE, COTE);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 8;
  t.needsUpdate = true;
  return t;
}

// Échelles en mètres : premières valeurs, grandes plages ; secondes, taches.
const ECHELLE = { herbe: [71, 17], asphalte: [29, 6.5] };
const SOMBRE = [0.66, 0.8, 0.7]; // herbe grasse
const SEC = [1.5, 1.14, 1.28]; // herbe jaunie

const vec3 = (v) => `vec3( ${v.map((n) => n.toFixed(3)).join(", ")} )`;
const lecture = (nom) => `
  float plage = texture2D( bruit, vSol / ${ECHELLE[nom][0].toFixed(1)} ).r;
  float tache = texture2D( bruit, vSol / ${ECHELLE[nom][1].toFixed(1)} ).g;`;
const TEINTE = {
  herbe: `${lecture("herbe")}
  float t = plage * 0.6 + tache * 0.4;
  vec3 ton = mix( ${vec3(SOMBRE)}, vec3( 1.0 ), smoothstep( 0.3, 0.5, t ) );
  diffuseColor.rgb *= mix( ton, ${vec3(SEC)}, smoothstep( 0.52, 0.74, t ) );`,
  asphalte: `${lecture("asphalte")}
  diffuseColor.rgb *= ( 1.0 + ( plage - 0.5 ) * 0.5 + ( tache - 0.5 ) * 0.34 ) * ( 1.0 - 0.2 * smoothstep( 0.72, 0.84, tache ) );`,
};

// Ajoute la variation à un matériau posé au sol ("herbe" ou "asphalte").
export function varier(materiau, bruit, nom) {
  if (!bruit) return materiau;
  materiau.onBeforeCompile = (shader) => {
    shader.uniforms.bruit = { value: bruit };
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec2 vSol;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\n  vSol = ( modelMatrix * vec4( position, 1.0 ) ).xz;");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform sampler2D bruit;\nvarying vec2 vSol;")
      .replace("#include <color_fragment>", `#include <color_fragment>\n{${TEINTE[nom]}\n}`);
  };
  materiau.customProgramCacheKey = () => `sol-${nom}`;
  return materiau;
}

// Même calcul que TEINTE.herbe, pour teinter les touffes selon le sol.
export function teinteHerbe(bruit, x, z) {
  const d = bruit.image.data;
  const lire = (echelle, canal) => {
    const m = (v) => ((Math.floor((v / echelle) * COTE) % COTE) + COTE) % COTE;
    return d[(m(z) * COTE + m(x)) * 4 + canal] / 255;
  };
  const lisse = (a, b, v) => THREE.MathUtils.smoothstep(v, a, b);
  const t = lire(ECHELLE.herbe[0], 0) * 0.6 + lire(ECHELLE.herbe[1], 1) * 0.4;
  const gras = lisse(0.3, 0.5, t);
  const sec = lisse(0.52, 0.74, t);
  return SOMBRE.map((s, i) => (s + (1 - s) * gras) * (1 - sec) + SEC[i] * sec);
}
