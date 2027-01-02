// Étalonnage : rapproche les couleurs de celles d'une photo prise du cockpit.
// Il s'ajoute à la courbe ACES dans le calcul final de chaque pixel, sans
// passe de rendu supplémentaire : il convient donc aussi au téléphone.
//
//   SATURATION : intensité générale des couleurs (1 = inchangée).
//   OLIVE      : verts trop vifs ramenés vers l'olive ; ne touche pas les
//                autres teintes, donc ni l'orange du kart ni le rouge.
//   OMBRES     : la courbe ACES écrase les tons sombres ; on leur rend du
//                détail sans toucher aux tons moyens.
//   ORANGE     : la même courbe fait rougir les oranges vifs ; on corrige.
//   VOILE      : un objectif ne donne jamais un noir absolu.
//   BRUME      : voile d'air à moyenne distance, avant le brouillard du profil.
//   CIEL       : intensité des couleurs de la photo de ciel, qui ne passe pas
//                par la courbe ACES et se règle donc à part.
//
// three.js prévoit CustomToneMapping pour cet usage : la fonction vide du
// fragment « tonemapping_pars_fragment » est à remplacer avant la compilation
// des matériaux.

import * as THREE from "three";

const SATURATION = 0.94;
const OLIVE = 0.62;
const OMBRES = 0.7;
const ORANGE = 0.3;
const VOILE = 0.0012;
const BRUME = { part: 0.42, debut: 20, echelle: 260 };
const CIEL = 0.78;

const LUMA = "vec3( 0.2126, 0.7152, 0.0722 )";
const VIDE = "vec3 CustomToneMapping( vec3 color ) { return color; }";

// Renvoie la courbe de rendu à employer : ACES seule si three.js a changé.
export function installerEtalonnage() {
  const courbe = THREE.ShaderChunk.tonemapping_pars_fragment;
  if (courbe.includes(VIDE)) {
    THREE.ShaderChunk.tonemapping_pars_fragment = courbe.replace(
      VIDE,
      `vec3 CustomToneMapping( vec3 color ) {
        color = ACESFilmicToneMapping( color );
        float vert = max( 0.0, color.g - max( color.r, color.b ) ) * ${OLIVE.toFixed(3)};
        color += vert * vec3( 0.45, -0.3, 0.12 );
        color.g *= 1.0 + ${ORANGE.toFixed(3)} * max( 0.0, color.r - max( color.g, color.b ) ) / ( color.r + 0.06 );
        float sombre = 1.0 / ( 1.0 + 14.0 * dot( color, ${LUMA} ) );
        color *= 1.0 + ${OMBRES.toFixed(2)} * sombre * sombre;
        return ${VOILE} + saturate( mix( vec3( dot( color, ${LUMA} ) ), color, ${SATURATION.toFixed(3)} ) );
      }`,
    );
    THREE.ShaderChunk.fog_fragment = THREE.ShaderChunk.fog_fragment.replace(
      "float fogFactor = smoothstep( fogNear, fogFar, vFogDepth );",
      `float fogFactor = max( smoothstep( fogNear, fogFar, vFogDepth ), ${BRUME.part} * ( 1.0 - ${BRUME.echelle.toFixed(1)} / ( ${BRUME.echelle.toFixed(1)} + max( 0.0, vFogDepth - ${BRUME.debut.toFixed(1)} ) ) ) );`,
    );
    const fond = THREE.ShaderLib.backgroundCube;
    fond.fragmentShader = fond.fragmentShader.replace(
      "#include <tonemapping_fragment>",
      `gl_FragColor.rgb = mix( vec3( dot( gl_FragColor.rgb, ${LUMA} ) ), gl_FragColor.rgb, ${CIEL.toFixed(3)} ) * 0.97 + 0.03;
      #include <tonemapping_fragment>`,
    );
  }
  return THREE.ShaderChunk.tonemapping_pars_fragment.includes(VIDE) ? THREE.ACESFilmicToneMapping : THREE.CustomToneMapping;
}
