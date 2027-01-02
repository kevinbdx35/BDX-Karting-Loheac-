// Lumière entre le kart, le pilote et le sol.
//
//   - ombre du soleil : le kart a sa propre carte, serrée autour de lui. Le
//     pilote porte ombre sur le siège, le volant sur les jambes, et l'ombre au
//     sol suit la vraie silhouette, nette au ras du sol et plus douce quand la
//     pièce est haute. La grande carte du décor (scene.js) n'a plus à être
//     redessinée à chaque instant ;
//   - occlusion ambiante : voir occlusion.js ;
//   - lumière ambiante et reflets du kart issus de la même image (ambiance.js).
//
// La carte est lue dans le repère du kart. Tant que le soleil ne tourne pas par
// rapport à lui, elle reste juste même si elle n'est pas redessinée.

import * as THREE from "three";
import { SOLEIL } from "./reglages.js";
import { creerDoublure } from "./doublure.js";
import { creerSilhouette } from "./silhouette.js";
import { calculerOcclusion } from "./occlusion.js";

// Les creux reçoivent aussi la lumière renvoyée par leurs propres parois.
const OCCLUSION = 0.62;

const RAYON_VOLANT = 0.17; // m : jante et mains
const HAUTEUR = 0.9; // m : sommet du casque

const SOMMET_DECL = `
#ifdef SOL_KART
  uniform mat4 vueVersKart;
  varying vec3 vLieuKart;
#else
  uniform mat4 vueVersCarte;
  varying vec3 vOmbreKart;
  uniform vec4 soleilKartVue; // direction dans le repère de la caméra, décollement en mètres
  attribute vec4 occlusion;
  varying vec2 vOcclusion;
#endif`;
// Tout part de la position vue par la caméra, déjà calculée : une matrice par
// sommet suffit, le kart en a des centaines de milliers.
const SOMMET = `
{
  #ifdef SOL_KART
    vLieuKart = ( vueVersKart * vec4( mvPosition.xyz, 1.0 ) ).xyz;
  #else
    vOcclusion = occlusion.xy;
    // Décolle le point de sa surface, du côté du soleil : évite qu'une face
    // s'ombre elle-même.
    vec3 sortie = normalize( transformedNormal );
    vOmbreKart = ( vueVersCarte * vec4( mvPosition.xyz + sortie * ( dot( sortie, soleilKartVue.xyz ) < 0.0 ? -soleilKartVue.w : soleilKartVue.w ), 1.0 ) ).xyz;
  #endif
}`;

const FRAGMENT_DECL = `
uniform vec4 carteKart; // 1 / côté, mètres par côté, mètres en profondeur, force de l'occlusion
#ifdef SOL_KART
  varying vec3 vLieuKart;
  uniform sampler2D silhouetteKart;
  uniform sampler2D contactKart;
  uniform mat4 lieuVersCarte;
  uniform vec4 grilleKart; // décalage et échelle de la grille au sol
  // Le sol est toujours derrière le kart vu du soleil : il suffit de savoir
  // quelle part du kart couvre le point. Les réductions de l'image donnent un
  // bord d'autant plus large que la pièce est loin.
  float soleilAuSol( vec3 o ) {
    vec2 bord = abs( o.xy - 0.5 );
    if ( max( bord.x, bord.y ) > 0.5 ) return 1.0;
    float texel = carteKart.y * carteKart.x;
    vec4 large = textureLod( silhouetteKart, o.xy, log2( 0.05 / texel ) );
    if ( large.a < 0.004 ) return 1.0;
    float ecart = ( o.z - 1.0 + large.r / large.a ) * carteKart.z;
    float rayon = 0.004 + 0.022 * max( ecart, 0.0 );
    vec2 a = vec2( 0.27, 0.64 ) * ( rayon / carteKart.y );
    vec2 b = vec2( -a.y, a.x );
    float lod = max( 0.0, log2( rayon / texel ) );
    float couvert = 0.25 * ( textureLod( silhouetteKart, o.xy + a, lod ).a + textureLod( silhouetteKart, o.xy - a, lod ).a
      + textureLod( silhouetteKart, o.xy + b, lod ).a + textureLod( silhouetteKart, o.xy - b, lod ).a );
    // Un objet placé entre le soleil et le kart reste éclairé.
    return 1.0 - couvert * smoothstep( -0.25, -0.08, ecart );
  }
  // Part reçue (soleil, ciel). À plus de trois mètres, le kart ne compte plus.
  vec2 recuKart() {
    if ( dot( vLieuKart.xz, vLieuKart.xz ) > 9.0 ) return vec2( 1.0 );
    return vec2( soleilAuSol( ( lieuVersCarte * vec4( vLieuKart, 1.0 ) ).xyz ), 1.0 - texture2D( contactKart, ( vLieuKart.xz - grilleKart.xy ) * grilleKart.zw ).r );
  }
#else
  varying vec3 vOmbreKart;
  varying vec2 vOcclusion;
  uniform sampler2DShadow ombreKart;
  float soleilKart() {
    vec3 p = vec3( vOmbreKart.xy, clamp( vOmbreKart.z - ( 0.001 + 0.7 * carteKart.x * carteKart.y ) / carteKart.z, 0.0, 1.0 ) );
    #if PRISES_KART > 1
      // Performance et Élevé : prises fixes, qui fondent les marches de la
      // carte. Ultra : prises tournées d'un pixel à l'autre.
      #if CARTE_KART < 1500
        vec2 d = vec2( 0.45, 1.05 ) * ( CARTE_KART < 1000 ? 1.0 : 1.6 ) * carteKart.x;
        vec2 t = vec2( -d.y, d.x );
      #else
        float a = 6.2831853 * fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( 0.06711056, 0.00583715 ) ) ) );
        vec2 d = vec2( cos( a ), sin( a ) ) * ( 0.0042 / carteKart.y );
        vec2 t = vec2( -d.y, d.x ) * 0.5;
      #endif
      float somme = texture( ombreKart, vec3( p.xy + d, p.z ) ) + texture( ombreKart, vec3( p.xy - d, p.z ) )
        + texture( ombreKart, vec3( p.xy + t, p.z ) ) + texture( ombreKart, vec3( p.xy - t, p.z ) );
      #if PRISES_KART > 4
        d = ( d + t * 2.0 ) * 0.45;
        t = vec2( -d.y, d.x ) * 1.9;
        somme += texture( ombreKart, vec3( p.xy + d, p.z ) ) + texture( ombreKart, vec3( p.xy - d, p.z ) )
          + texture( ombreKart, vec3( p.xy + t, p.z ) ) + texture( ombreKart, vec3( p.xy - t, p.z ) );
      #endif
      return somme / float( PRISES_KART );
    #else
      return texture( ombreKart, p );
    #endif
  }
  // Ombre du décor sur le kart : une prise suffit, ses bords sont loin.
  float ombreDecor( sampler2DShadow carte, float force, float biais, vec4 c ) {
    c.xyz /= c.w;
    if ( min( min( c.x, c.y ), min( 1.0 - c.x, 1.0 - c.y ) ) < 0.0 || c.z > 1.0 ) return 1.0;
    return mix( 1.0, texture( carte, vec3( c.xy, c.z + biais ) ), force );
  }
  float ambianteKart() {
    return 1.0 - carteKart.w * ( gl_FrontFacing ? vOcclusion.x : vOcclusion.y );
  }
#endif`;

const SOLEIL_RECU = "getDirectionalLightInfo( directionalLight, directLight );";
const CHAMPS = THREE.ShaderChunk.lights_fragment_begin;
// Avec la texture de reflets, le ciel simplifié de three.js ferait double emploi.
const sansDoublon = (texte) =>
  texte
    .replace(/vec3 radiance = (getIndirectLightRadiance\([^;]*);/, "#ifdef USE_ENVMAP\n vec3 radiance = vec3( 0.0 );\n#else\n vec3 radiance = $1;\n#endif")
    .replace(/clearcoatRadiance \+= getIndirectLightRadiance\([^;]*;/, "#ifndef USE_ENVMAP\n $&\n#endif");
const DEBUT = CHAMPS.replace(SOLEIL_RECU, `${SOLEIL_RECU}\n directLight.color *= soleilKart();`);
// Reflet du ciel sur un sol très rugueux : proche d'une part constante de la
// lumière reçue. Approximation des profils Performance et Élevé.
const reflet = (texte) => texte.replace(/vec3 radiance = getIndirectLightRadiance\([^;]*;/, "vec3 radiance = irradiance * ( 0.72 * RECIPROCAL_PI );");
const DEBUT_SOL = `vec2 recu = recuKart();\n${CHAMPS.replace(SOLEIL_RECU, `${SOLEIL_RECU}\n directLight.color *= recu.x;`)}`;
const CIEL_RECU = "getHemisphereLightIrradiance( hemisphereLights[ i ], geometryNormal )";
const DEBUT_KART = sansDoublon(DEBUT).replace(`irradiance += ${CIEL_RECU};`, `
 #if defined( AMBIANCE_KART ) && PRISES_KART > 4
  irradiance += ambianceKart( geometryNormal );
 #else
  irradiance += ${CIEL_RECU};
 #endif`).replace(
  /getShadow\( directionalShadowMap\[ i \], [^)]*vDirectionalShadowCoord\[ i \] \)/,
  "ombreDecor( directionalShadowMap[ i ], directionalLightShadow.shadowIntensity, directionalLightShadow.shadowBias, vDirectionalShadowCoord[ i ] )",
);
const TEXTURES_KART = THREE.ShaderChunk.lights_fragment_maps.replace("irradiance += getIBLIrradiance( geometryNormal );", "");

const AMBIANTE_SOL = `
  reflectedLight.indirectDiffuse *= recu.y;
  reflectedLight.indirectSpecular *= recu.y;`;
const AMBIANTE_KART = `
  {
    float vuKart = ambianteKart();
    #if PRISES_KART > 4
    reflectedLight.indirectDiffuse *= computeMultiBounceOcclusion( vuKart, material.diffuseContribution );
    float face = saturate( dot( geometryNormal, geometryViewDir ) );
    reflectedLight.indirectSpecular *= computeMultiBounceOcclusion( mix( 1.0, computeSpecularOcclusion( face, vuKart, material.roughness ), 0.3 ), material.specularColorBlended );
    #ifdef USE_CLEARCOAT
      clearcoatSpecularIndirect *= computeSpecularOcclusion( saturate( dot( geometryClearcoatNormal, geometryViewDir ) ), vuKart, material.clearcoatRoughness );
    #endif
    #else
    reflectedLight.indirectDiffuse *= vuKart;
    reflectedLight.indirectSpecular *= mix( 1.0, vuKart, 0.3 );
    #ifdef USE_CLEARCOAT
      clearcoatSpecularIndirect *= vuKart;
    #endif
    #endif
    // Le reflet est renforcé pour les métaux (reglages.js), pas pour le vernis :
    // l'orange virerait au rose sous le bleu du ciel.
    #ifdef USE_CLEARCOAT
      clearcoatSpecularIndirect *= 0.45;
      reflectedLight.indirectSpecular *= 0.45;
    #endif
  }`;

// Branche le calcul sur un matériau, par-dessus ce qu'il modifie déjà.
function brancher(materiau, role, prises, carte, uniformes) {
  const avant = materiau.onBeforeCompile;
  const cle = materiau.customProgramCacheKey();
  const sol = role === "sol";
  materiau.onBeforeCompile = (shader, rendu) => {
    avant.call(materiau, shader, rendu);
    Object.assign(shader.uniforms, uniformes);
    const definitions = `\n${sol ? "#define SOL_KART" : `#define PRISES_KART ${prises}\n#define CARTE_KART ${carte}`}`;
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", `#include <common>${definitions}${SOMMET_DECL}`)
      .replace("#include <fog_vertex>", `#include <fog_vertex>${SOMMET}`);
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>${definitions}${FRAGMENT_DECL}`)
      .replace("#include <lights_fragment_begin>", sol ? (prises > 4 ? DEBUT_SOL : reflet(DEBUT_SOL)) : DEBUT_KART)
      .replace("#include <aomap_fragment>", `#include <aomap_fragment>${sol ? AMBIANTE_SOL : AMBIANTE_KART}`);
    if (!sol) shader.fragmentShader = shader.fragmentShader.replace("#include <lights_fragment_maps>", TEXTURES_KART);
  };
  materiau.customProgramCacheKey = () => `${cle}|lumiere-kart-${role}-${prises}-${carte}`;
}

// `mobiles`, `exclus`, `larges`, `peaux` : voir doublure.js. Les pièces masquées en vue cockpit, comme
// le casque, portent ombre quand même.
export function creerLumiereKart(rendu, scene, groupe, { carteKart, prisesKart, deriveKart, attenteKart }, { mobiles = [], exclus = [], larges = [], peaux = [], tournantes = [], volant = null, caisse = null } = {}) {
  // Le disque sombre peint par le modèle est remplacé par l'occlusion au sol, et
  // le kart quitte la carte d'ombre du décor, dont il ne fait que recevoir.
  groupe.getObjectByName("ombre-contact")?.removeFromParent();
  groupe.traverse((o) => {
    if (!o.isMesh) return;
    o.castShadow = false;
    o.receiveShadow = rendu.shadowMap.enabled;
  });
  const doublure = creerDoublure(groupe, { mobiles, exclus, larges, peaux, pas: carteKart < 1500 ? 0.006 : 0.0015 });
  const occlusion = calculerOcclusion(rendu, groupe, doublure, { tournantes });
  const ombre = creerSilhouette(rendu, groupe, doublure, occlusion.boite, carteKart, { douce: true });
  const vide = new THREE.DataTexture(new Uint8Array([0]), 1, 1, THREE.RedFormat);
  vide.needsUpdate = true;
  const { sol } = occlusion;
  const carteLocale = new THREE.Matrix4(); // repère du kart vers la carte
  const uniformes = {
    ombreKart: { value: ombre.carte },
    silhouetteKart: { value: ombre.douce },
    contactKart: { value: occlusion.textureSol ?? vide },
    vueVersCarte: { value: new THREE.Matrix4() }, // de la caméra à la carte d'ombre
    vueVersKart: { value: new THREE.Matrix4() }, // de la caméra au repère du kart
    lieuVersCarte: { value: carteLocale },
    grilleKart: { value: new THREE.Vector4(sol.x, sol.z, 1 / sol.l, 1 / sol.p) },
    soleilKartVue: { value: new THREE.Vector4() },
    carteKart: { value: new THREE.Vector4(1 / carteKart, 1, 1, OCCLUSION) },
  };
  const soleil = new THREE.Vector3(...SOLEIL).normalize();
  const inverse = new THREE.Matrix4();
  const local = new THREE.Vector3();
  const dernier = new THREE.Vector3();
  // Ce dont l'ombre a glissé depuis son dernier dessin, en mètres : soleil qui
  // tourne autour du kart, volant et bras, roulis et plongée de la caisse.
  const pose = { volant: 0, roulis: 0, plongee: 0 };
  const glissement = () =>
    Math.max(
      HAUTEUR * Math.acos(Math.min(1, local.dot(dernier))),
      volant ? RAYON_VOLANT * Math.abs(volant.rotation.z - pose.volant) : 0,
      caisse ? HAUTEUR * Math.hypot(caisse.rotation.x - pose.roulis, caisse.rotation.z - pose.plongee) : 0,
    );
  let age = Infinity;
  let derive = 0;
  // Juste avant le dessin, avec la caméra réellement employée.
  scene.onBeforeRender = (_, __, camera) => {
    uniformes.vueVersKart.value.multiplyMatrices(inverse, camera.matrixWorld);
    uniformes.vueVersCarte.value.multiplyMatrices(carteLocale, uniformes.vueVersKart.value);
    local.copy(soleil).transformDirection(camera.matrixWorldInverse);
    // Plus la carte est grossière, plus il faut s'écarter de la surface.
    uniformes.soleilKartVue.value.set(local.x, local.y, local.z, 0.002 + 2.2 * (ombre.largeur / carteKart));
  };
  const branches = new Set();
  let touffes = null;

  return {
    duree: occlusion.duree,
    doublure: doublure.maillages, // pour les mesures
    uniformes,
    // `role` : "kart", ou "sol" pour tout ce qui reçoit l'ombre du kart.
    equiper(objet, role) {
      objet.traverse((o) => {
        for (const m of o.material ? [].concat(o.material) : []) {
          if (branches.has(m) || !(m.isMeshStandardMaterial || (role === "sol" && m.isMeshLambertMaterial))) continue;
          branches.add(m);
          brancher(m, role, prisesKart, carteKart, uniformes);
        }
      });
    },
    // Glissement restant de l'ombre affichée, et images depuis son dessin.
    etat: () => ({ derive, age }),
    forcer: () => (age = Infinity), // refait la carte à la prochaine image
    // Herbe en volume : elle compte trop de sommets pour que toutes les touffes
    // fassent ce calcul. Seules celles du kart le font, quand il en approche.
    equiperHerbe(herbe) {
      const ordinaire = herbe.children[0]?.material;
      if (!ordinaire) return;
      const ombree = ordinaire.clone();
      brancher(ombree, "sol", prisesKart, carteKart, uniformes);
      touffes = { lots: herbe.children, ordinaire, ombree };
      touffes.lots[0].material = ombree; // compilé au chargement avec le reste
    },
    surHerbe(oui) {
      if (!touffes) return;
      for (const m of touffes.lots) m.material = oui && m.visible && m.boundingSphere.distanceToPoint(groupe.position) < 1 ? touffes.ombree : touffes.ordinaire;
    },
    // Avant chaque image, une fois le kart en place.
    mettreAJour() {
      groupe.updateMatrixWorld();
      inverse.copy(groupe.matrixWorld).invert();
      local.copy(soleil).transformDirection(inverse);
      derive = glissement();
      if (++age > attenteKart || derive > deriveKart) {
        ombre.prendre(soleil);
        carteLocale.multiplyMatrices(ombre.versCarte, groupe.matrixWorld);
        uniformes.carteKart.value.y = ombre.largeur;
        uniformes.carteKart.value.z = ombre.plage;
        dernier.copy(local);
        if (volant) pose.volant = volant.rotation.z;
        if (caisse) {
          pose.roulis = caisse.rotation.x;
          pose.plongee = caisse.rotation.z;
        }
        derive = age = 0;
      }
    },
    liberer() {
      ombre.liberer();
      doublure.liberer();
      occlusion.textureSol?.dispose();
      vide.dispose();
      touffes?.ombree.dispose();
    },
  };
}
