// Lumière du soleil sur les arbres et les haies photographiés.
//
// Une plante est faite de panneaux plats : leur vraie normale ne dit rien du
// volume. Chaque pixel reçoit donc la normale qu'il aurait sur une couronne
// arrondie, bosselée par paquets de feuilles. La photo garde son détail ; ce
// calcul l'éclaircit côté soleil, l'assombrit à l'opposé, et laisse passer un
// peu de lumière jaune-vert dans les feuilles vues à contre-jour. Le résultat
// ne fait que multiplier la photo : une feuille n'émet jamais de lumière.

import * as THREE from "three";
import { SOLEIL } from "./reglages.js";

const REGLAGE = {
  ombre: [0.56, 0.63, 0.7], // côté opposé au soleil, éclairé par le ciel
  soleil: [1.34, 1.27, 1.08], // côté éclairé
  transmis: [0.84, 0.84, 0.14], // lumière passée à travers les feuilles
  paquets: 1.25, // force des paquets de feuilles
};
const vec3 = (v) => `vec3( ${v.map((n) => n.toFixed(3)).join(", ")} )`;

const SOMMET = `
  vec3 pied = ( modelMatrix * instanceMatrix * vec4( 0.0, 0.0, 0.0, 1.0 ) ).xyz;
  vec3 lieu = ( modelMatrix * instanceMatrix * vec4( position, 1.0 ) ).xyz;
  float largeur = length( instanceMatrix[0].xyz );
  vec2 ecart = ( lieu.xz - pied.xz ) / ( largeur * couronne.y );
  vCouronne = vec3( ecart.x, ( position.y - couronne.x ) / couronne.z, ecart.y );
  vVue = lieu - cameraPosition;
  vPaquet = vec2( position.x + position.z, position.y ) * 1.7 + fract( pied.xz * 0.137 );`;

const FRAGMENT = `
  vec3 vue = normalize( vVue );
  // Point de la couronne visible à cet endroit de l'image : il ne dépend pas
  // du panneau touché, les deux s'éclairent donc de la même façon.
  // Vu d'en dessous, un houppier ajouré montre encore ses flancs éclairés :
  // la plongée du regard est donc atténuée.
  vec3 axe = normalize( vec3( vue.x, vue.y * 0.35, vue.z ) );
  vec3 bord = vCouronne - axe * dot( vCouronne, axe );
  float rayon = min( dot( bord, bord ), 1.0 );
  vec2 paquet = texture2D( bruit, vPaquet ).rg - 0.5;
  vec3 travers = normalize( vec3( -vue.z, 0.0, vue.x ) );
  vec3 n = bord - axe * sqrt( 1.0 - rayon ) + ( travers * paquet.r + vec3( 0.0, paquet.g, 0.0 ) ) * ${REGLAGE.paquets.toFixed(2)};
  float expose = smoothstep( -0.3, 0.95, dot( normalize( n ), soleil ) );
  // Le bas et le coeur de la couronne reçoivent moins de ciel.
  float ciel = 0.78 + 0.22 * smoothstep( -0.8, 0.6, vCouronne.y );
  vec3 lumiere = mix( ${vec3(REGLAGE.ombre)} * ciel, ${vec3(REGLAGE.soleil)}, expose );
  // Transparence : feuilles seulement (pas le bois), face au soleil, et
  // surtout sur le pourtour, où le feuillage est mince.
  float feuille = smoothstep( 0.06, 0.3, ( diffuseColor.g - max( diffuseColor.r, diffuseColor.b ) ) / max( diffuseColor.g, 0.01 ) );
  float face = max( 0.0, dot( vue, soleil ) );
  lumiere += ${vec3(REGLAGE.transmis)} * ( feuille * face * face * ( 1.0 - expose ) * ( 0.35 + 0.65 * rayon ) );
  diffuseColor.rgb *= lumiere;`;

// `centre`, `largeur`, `hauteur` : ellipsoïde de la couronne, en parts de la
// taille de la plante.
export function materiauFeuillage(photo, bruit, { centre, largeur, hauteur }) {
  const materiau = new THREE.MeshBasicMaterial({ map: photo, alphaTest: 0.3, alphaToCoverage: true, side: THREE.DoubleSide });
  if (!bruit) return materiau;
  const ajouts = { bruit: { value: bruit }, soleil: { value: new THREE.Vector3(...SOLEIL).normalize() }, couronne: { value: new THREE.Vector3(centre, largeur, hauteur) } };
  materiau.userData.soleil = ajouts.soleil;
  materiau.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, ajouts);
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nuniform vec3 couronne;\nvarying vec3 vCouronne;\nvarying vec3 vVue;\nvarying vec2 vPaquet;")
      .replace("#include <begin_vertex>", `#include <begin_vertex>\n{${SOMMET}\n}`);
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform sampler2D bruit;\nuniform vec3 soleil;\nvarying vec3 vCouronne;\nvarying vec3 vVue;\nvarying vec2 vPaquet;")
      .replace("#include <alphatest_fragment>", `#include <alphatest_fragment>\n{${FRAGMENT}\n}`);
  };
  materiau.customProgramCacheKey = () => "feuillage";
  return materiau;
}
