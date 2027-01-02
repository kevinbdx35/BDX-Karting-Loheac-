// Filé du sol : avec une pose de 1/160 s, l'enrobé et l'herbe défilent et leur
// grain s'étire dans le sens de la marche. Pas de passe plein écran : la photo
// du sol est lue sur la longueur parcourue pendant la pose, par le filtrage
// anisotrope de la carte graphique. Le kart et le paysage restent donc nets.
//
// Ne concerne que les matériaux passés par `varier` (bruit.js), qui fournit
// vSol, la position au sol en mètres.

import * as THREE from "three";

const POSE = 1 / 160;
const LECTURE = `
#ifdef USE_MAP
{
  vec2 ux = dFdx( vMapUv ), uy = dFdy( vMapUv );
  vec2 sx = dFdx( vSol ), sy = dFdy( vSol );
  float det = sx.x * sy.y - sx.y * sy.x;
  // Déplacement pendant la pose, en pixels puis en coordonnées de texture.
  vec2 e = abs( det ) > 1e-12 ? vec2( sy.y * filage.x - sy.x * filage.y, sx.x * filage.y - sx.y * filage.x ) / det : vec2( 0.0 );
  // Au-delà d'un pixel seulement : plus loin, le filé ne se voit pas.
  if ( dot( e, e ) > 2.0 ) {
    vec2 demi = ( ux * e.x + uy * e.y ) * 0.5;
    // L'axe de l'écran le plus éloigné du mouvement garde sa finesse.
    vec2 fin = abs( e.x ) > abs( e.y ) ? uy : ux;
    diffuseColor *= 0.5 * ( textureGrad( map, vMapUv - demi * 0.5, demi, fin ) + textureGrad( map, vMapUv + demi * 0.5, demi, fin ) );
  } else diffuseColor *= texture2D( map, vMapUv );
}
#endif`;

export function creerFilage(materiaux) {
  const filage = { value: new THREE.Vector2() };
  const reliefs = [];
  for (const m of materiaux) {
    const avant = m.onBeforeCompile;
    const cle = m.customProgramCacheKey();
    m.onBeforeCompile = (shader, rendu) => {
      avant.call(m, shader, rendu);
      shader.uniforms.filage = filage;
      shader.fragmentShader = shader.fragmentShader
        .replace("#include <common>", "#include <common>\nuniform vec2 filage;")
        .replace("#include <map_fragment>", LECTURE);
    };
    m.customProgramCacheKey = () => `${cle}|filage`;
    if (m.normalMap) reliefs.push([m, m.normalScale.x]);
  }
  return {
    // `vx` : vitesse d'avancement (m/s), `cap` : direction du kart.
    mettreAJour(vx, cap) {
      filage.value.set(Math.cos(cap), Math.sin(cap)).multiplyScalar(vx * POSE);
      // Le relief des granulats, moyenné par le filé, s'aplanit.
      const reste = 1 - 0.8 * THREE.MathUtils.smoothstep(Math.abs(vx), 2, 14);
      for (const [m, force] of reliefs) m.normalScale.setScalar(force * reste);
    },
  };
}
