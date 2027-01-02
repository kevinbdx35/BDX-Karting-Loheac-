// Occlusion ambiante du kart et du pilote, calculée une fois au chargement.
//
// Le kart est dessiné depuis des dizaines de directions, réparties sur toute la
// sphère. Chaque sommet compte celles d'où il est visible : au fond du baquet,
// sous un bras ou derrière un carter, il y en a peu. Le résultat, quatre octets
// par sommet, ne coûte ensuite presque rien à l'affichage. Le même calcul sur
// une grille posée au sol donne l'ombre de contact, à la vraie forme du kart.
//
// Tout se fait sur la carte graphique. Si elle ne sait pas additionner dans une
// texture flottante, le kart garde simplement sa lumière ambiante uniforme.

import * as THREE from "three";
import { creerSilhouette } from "./silhouette.js";

const LARGEUR = 512; // de la texture qui range les sommets
const CARTE = 384;
const RETRAIT = 0.005; // m : décolle le point de sa propre surface
export const SOL = { marge: 0.5, l: 128, p: 96 }; // grille au sol

// Directions régulièrement réparties (spirale de Fibonacci).
export function directions(n) {
  return Array.from({ length: n }, (_, i) => {
    const y = 1 - (2 * i + 1) / n;
    const r = Math.sqrt(1 - y * y);
    const a = i * Math.PI * (3 - Math.sqrt(5));
    return new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r);
  });
}

const SOMMET = `void main() { gl_Position = vec4( position.xy, 0.0, 1.0 ); }`;
const CUMUL = `
uniform sampler2D positions;
uniform sampler2D normales;
uniform sampler2DShadow carte;
uniform mat4 versCarte;
uniform vec3 direction;
uniform vec4 emprise;
uniform float biais;
void main() {
  ivec2 t = ivec2( gl_FragCoord.xy );
  vec3 p = texelFetch( positions, t, 0 ).xyz;
  vec3 n = texelFetch( normales, t, 0 ).xyz;
  float c = dot( n, direction );
  vec3 q = ( versCarte * vec4( p + n * ( c < 0.0 ? -${RETRAIT} : ${RETRAIT} ), 1.0 ) ).xyz;
  float vu = texture( carte, vec3( q.xy, clamp( q.z - biais, 0.0, 1.0 ) ) );
  // Vers le bas, on voit le sol : sombre sous le kart, clair autour.
  if ( direction.y < 0.0 ) {
    vec2 s = p.xz + direction.xz * ( max( p.y, 0.0 ) / - direction.y );
    vec2 d = max( emprise.xy - s, s - emprise.zw );
    vu *= mix( 0.2, 1.0, smoothstep( -0.25, 0.15, max( d.x, d.y ) ) );
  }
  // Face avant dans (r, g), face arrière dans (b, a).
  gl_FragColor = c > 0.0 ? vec4( c * vu, c, 0.0, 0.0 ) : vec4( 0.0, 0.0, -c * vu, -c );
}`;
const BILAN = `
uniform sampler2D cumul;
void main() {
  vec4 c = texelFetch( cumul, ivec2( gl_FragCoord.xy ), 0 );
  gl_FragColor = vec4( 1.0 - c.r / max( c.g, 1e-3 ), 1.0 - c.b / max( c.a, 1e-3 ), 0.0, 1.0 );
}`;

// Sommets des maillages, dans le repère du groupe, pose comprise.
function relever(groupe) {
  groupe.updateMatrixWorld(true);
  const inverse = groupe.matrixWorld.clone().invert();
  const vues = new Set();
  const lots = [];
  let total = 0;
  groupe.traverse((o) => {
    if (!o.isMesh || o.isInstancedMesh || !o.geometry.attributes.normal) return;
    // Une même géométrie posée à deux endroits : chacun son occlusion.
    if (vues.has(o.geometry)) {
      const g = new THREE.BufferGeometry();
      g.index = o.geometry.index;
      Object.assign(g.attributes, o.geometry.attributes);
      Object.assign(g.morphAttributes, o.geometry.morphAttributes);
      g.morphTargetsRelative = o.geometry.morphTargetsRelative;
      g.groups = o.geometry.groups;
      o.geometry = g;
    }
    vues.add(o.geometry);
    lots.push({ o, debut: total, n: o.geometry.attributes.position.count });
    total += o.geometry.attributes.position.count;
  });
  const points = total + SOL.l * SOL.p;
  const hauteur = Math.ceil(points / LARGEUR);
  const positions = new Float32Array(LARGEUR * hauteur * 4);
  const normales = new Float32Array(LARGEUR * hauteur * 4);
  const boite = new THREE.Box3();
  const p = new THREE.Vector3();
  const n = new THREE.Vector3();
  const m = new THREE.Matrix4();
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  for (const { o, debut, n: nombre } of lots) {
    m.multiplyMatrices(inverse, o.matrixWorld);
    const e = m.elements;
    const normale = o.geometry.attributes.normal;
    const position = o.geometry.attributes.position;
    // Lecture directe des tableaux : il y a des centaines de milliers de sommets.
    const direct = !position.isInterleavedBufferAttribute && !normale.isInterleavedBufferAttribute && !position.normalized && !normale.normalized && !o.isSkinnedMesh;
    const P = position.array;
    const N = normale.array;
    for (let i = 0; i < nombre; i++) {
      let px, py, pz, nx, ny, nz;
      if (direct) {
        px = P[i * 3];
        py = P[i * 3 + 1];
        pz = P[i * 3 + 2];
        nx = N[i * 3];
        ny = N[i * 3 + 1];
        nz = N[i * 3 + 2];
      } else {
        // La normale passe par un second point, à 1 mm : vaut pour tout maillage.
        p.fromBufferAttribute(position, i);
        n.fromBufferAttribute(normale, i).multiplyScalar(0.001).add(p);
        if (o.isSkinnedMesh) {
          o.applyBoneTransform(i, p);
          o.applyBoneTransform(i, n);
        }
        n.sub(p);
        ({ x: px, y: py, z: pz } = p);
        ({ x: nx, y: ny, z: nz } = n);
      }
      const k = (debut + i) * 4;
      const l = Math.hypot(e[0] * nx + e[4] * ny + e[8] * nz, e[1] * nx + e[5] * ny + e[9] * nz, e[2] * nx + e[6] * ny + e[10] * nz) || 1;
      for (let a = 0; a < 3; a++) {
        const v = e[a] * px + e[4 + a] * py + e[8 + a] * pz + e[12 + a];
        positions[k + a] = v;
        normales[k + a] = (e[a] * nx + e[4 + a] * ny + e[8 + a] * nz) / l;
        if (v < min[a]) min[a] = v;
        if (v > max[a]) max[a] = v;
      }
    }
  }
  boite.min.fromArray(min);
  boite.max.fromArray(max);
  const sol = { x: boite.min.x - SOL.marge, z: boite.min.z - SOL.marge, l: boite.max.x - boite.min.x + SOL.marge * 2, p: boite.max.z - boite.min.z + SOL.marge * 2 };
  for (let j = 0; j < SOL.p; j++) {
    for (let i = 0; i < SOL.l; i++) {
      const k = (total + j * SOL.l + i) * 4;
      positions.set([sol.x + ((i + 0.5) / SOL.l) * sol.l, 0, sol.z + ((j + 0.5) / SOL.p) * sol.p], k);
      normales[k + 1] = 1;
    }
  }
  return { lots, total, hauteur, positions, normales, boite, sol };
}

// Une pièce qui tourne ne doit pas emporter avec elle l'ombre d'un endroit
// fixe : sa valeur est moyennée sur un tour, autour de l'axe z de `piece`.
export function moyennerAutour(piece, lots, valeurs) {
  const dedans = new Set();
  piece.traverse((o) => dedans.add(o));
  const inverse = piece.matrixWorld.clone().invert();
  const m = new THREE.Matrix4();
  const p = new THREE.Vector3();
  const n = new THREE.Vector3();
  const cases = new Map();
  const suites = [];
  for (const { o, debut, n: nombre } of lots) {
    if (!dedans.has(o)) continue;
    m.multiplyMatrices(inverse, o.matrixWorld);
    for (let i = 0; i < nombre; i++) {
      p.fromBufferAttribute(o.geometry.attributes.position, i).applyMatrix4(m);
      n.fromBufferAttribute(o.geometry.attributes.normal, i).transformDirection(m);
      const r = Math.hypot(p.x, p.y);
      const sortant = r > 1e-4 ? (n.x * p.x + n.y * p.y) / r : 0;
      // Rayon, place sur l'axe, et orientation de la face (5 x 5 cas).
      const cle = ((Math.round(r / 0.006) * 4096 + Math.round(p.z / 0.006) + 2048) * 5 + Math.round(sortant * 2) + 2) * 5 + Math.round(n.z * 2) + 2;
      let c = cases.get(cle);
      if (!c) cases.set(cle, (c = [0, 0, 0]));
      c[0] += valeurs[(debut + i) * 4];
      c[1] += valeurs[(debut + i) * 4 + 1];
      c[2]++;
      suites.push(debut + i, c);
    }
  }
  for (let k = 0; k < suites.length; k += 2) {
    const c = suites[k + 1];
    valeurs[suites[k] * 4] = c[0] / c[2];
    valeurs[suites[k] * 4 + 1] = c[1] / c[2];
  }
}

// Texture de l'occlusion au sol, fondue vers zéro à son bord.
function textureSol(valeurs, total) {
  const octets = new Uint8Array(SOL.l * SOL.p);
  for (let j = 0; j < SOL.p; j++) {
    for (let i = 0; i < SOL.l; i++) {
      const bord = Math.min(1, Math.min(i, SOL.l - 1 - i, j, SOL.p - 1 - j) / 12);
      octets[j * SOL.l + i] = valeurs[(total + j * SOL.l + i) * 4] * bord;
    }
  }
  const t = new THREE.DataTexture(octets, SOL.l, SOL.p, THREE.RedFormat);
  t.magFilter = t.minFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}

// Ajoute l'attribut `occlusion` aux maillages de `groupe` ; `tournantes` :
// roues, arbre, pignon. Renvoie la boîte du kart et l'occlusion au sol.
export function calculerOcclusion(rendu, groupe, doublure, { nombre = 32, tournantes = [] } = {}) {
  const debutMs = performance.now();
  const releve = relever(groupe);
  const { lots, total, hauteur, positions, normales, boite, sol } = releve;
  const resultat = { boite, sol, textureSol: null, duree: 0 };
  const gl = rendu.getContext();
  if (!rendu.extensions.has("EXT_color_buffer_float") && !rendu.extensions.has("EXT_color_buffer_half_float")) return resultat;
  if (hauteur > rendu.capabilities.maxTextureSize) return resultat;

  const donnees = (t) => {
    const d = new THREE.DataTexture(t, LARGEUR, hauteur, THREE.RGBAFormat, THREE.FloatType);
    d.needsUpdate = true;
    return d;
  };
  const tP = donnees(positions);
  const tN = donnees(normales);
  const options = { depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter };
  const cumul = new THREE.WebGLRenderTarget(LARGEUR, hauteur, { ...options, type: THREE.HalfFloatType });
  const bilan = new THREE.WebGLRenderTarget(LARGEUR, hauteur, options);
  const silhouette = creerSilhouette(rendu, groupe, doublure, boite, CARTE);
  const passe = (fragmentShader, uniforms, reste) => new THREE.ShaderMaterial({ vertexShader: SOMMET, fragmentShader, uniforms, depthTest: false, depthWrite: false, ...reste });
  const additionner = passe(
    CUMUL,
    {
      positions: { value: tP },
      normales: { value: tN },
      carte: { value: silhouette.carte },
      versCarte: { value: silhouette.versCarte },
      direction: { value: new THREE.Vector3() },
      emprise: { value: new THREE.Vector4(boite.min.x, boite.min.z, boite.max.x, boite.max.z) },
      biais: { value: 0 },
    },
    { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneFactor },
  );
  const conclure = passe(BILAN, { cumul: { value: cumul.texture } }, { blending: THREE.NoBlending });
  const triangle = new THREE.BufferGeometry();
  triangle.setAttribute("position", new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  const ecran = new THREE.Mesh(triangle, additionner);
  ecran.frustumCulled = false;
  const camera = new THREE.Camera();

  const effacer = rendu.autoClear;
  const teinte = rendu.getClearColor(new THREE.Color());
  const opacite = rendu.getClearAlpha();
  rendu.setClearColor(0x000000, 0);
  rendu.setRenderTarget(cumul);
  rendu.clear();
  for (const d of directions(nombre)) {
    rendu.autoClear = true;
    silhouette.prendre(d);
    additionner.uniforms.direction.value.copy(d);
    additionner.uniforms.biais.value = 0.004 / silhouette.plage;
    rendu.autoClear = false;
    rendu.setRenderTarget(cumul);
    rendu.render(ecran, camera);
  }
  ecran.material = conclure;
  rendu.setRenderTarget(bilan);
  rendu.render(ecran, camera);
  const valeurs = new Uint8Array(LARGEUR * hauteur * 4);
  const complet = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
  rendu.readRenderTargetPixels(bilan, 0, 0, LARGEUR, hauteur, valeurs);
  rendu.setRenderTarget(null);
  rendu.setClearColor(teinte, opacite);
  rendu.autoClear = effacer;

  if (complet) {
    for (const piece of tournantes) moyennerAutour(piece, lots, valeurs);
    for (const { o, debut, n } of lots) o.geometry.setAttribute("occlusion", new THREE.BufferAttribute(valeurs.slice(debut * 4, (debut + n) * 4), 4, true));
    resultat.textureSol = textureSol(valeurs, total);
  }
  for (const r of [tP, tN, cumul, bilan, silhouette, additionner, conclure, triangle]) r.dispose ? r.dispose() : r.liberer();
  resultat.duree = performance.now() - debutMs;
  return resultat;
}
