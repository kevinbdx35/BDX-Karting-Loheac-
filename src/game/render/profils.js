// Profils graphiques et choix automatique.
//   "performance" : fluidité d'abord (ancienne qualité Allégée), défaut sur téléphone.
//   "eleve"       : l'ancienne qualité Haute, inchangée.
//   "ultra"       : pour PC puissant. Ombres plus fines et plus lointaines,
//                   textures plus nettes en biais ; recevra les effets lourds.

//
// Ombre du kart (lumiere-kart.js) : côté de sa carte, prises par pixel sur le
// kart, glissement de l'ombre (mètres) et nombre d'images au-delà desquels elle
// est refaite.

export const PROFILS = {
  performance: { nom: "Performance", ombres: false, pixels: 1, densite: 0.5, brouillard: 600, anisotropie: 8, particules: 60, carteKart: 512, prisesKart: 4, deriveKart: 0.05, attenteKart: 30 },
  eleve: { nom: "Élevé", ombres: true, carteOmbre: 1536, porteeOmbre: 55, pixels: 2, densite: 1, brouillard: 900, anisotropie: 8, herbe: { densite: 0.85, portee: 38 }, particules: 200, carteKart: 1024, prisesKart: 4, deriveKart: 0.03, attenteKart: 12 },
  ultra: { nom: "Ultra AAA", ombres: true, carteOmbre: 4096, porteeOmbre: 80, pixels: 2, densite: 1, brouillard: 900, anisotropie: 16, relief: true, herbe: { densite: 1.7, portee: 60 }, particules: 320, carteKart: 1536, prisesKart: 8, deriveKart: 0.02, attenteKart: 6, filage: true },
};

// Seuils du banc d'essai, en millisecondes. Étalon : Intel HD 620, 2,5 à
// 3,9 ms par passe (elle tient le profil Élevé) ; rendu logiciel, plus de 125.
// Le seuil d'Ultra est une estimation : aucune carte dédiée n'a été mesurée.
const PASSE_LENTE = 10;
const PASSE_RAPIDE = 1.2;
const LOT_RAPIDE = 4; // huit passes d'affilée

// Décision seule, sans navigateur : testable.
export function choisirProfil({ tactile = false, passe = Infinity, lot = Infinity }) {
  if (tactile || !(passe <= PASSE_LENTE)) return "performance";
  return passe <= PASSE_RAPIDE && lot <= LOT_RAPIDE ? "ultra" : "eleve";
}

const SOMMET = `#version 300 es
void main() { vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0); }`;
const FRAGMENT = `#version 300 es
precision highp float;
uniform float g;
out vec4 o;
void main() {
  vec3 v = vec3(gl_FragCoord.xy * 0.01, g);
  for (int i = 0; i < 48; i++) v = fract(sin(v.yzx * 1.7 + v) * 3.1 + v.zxy * 0.5);
  o = vec4(v, 1.0);
}`;

// Court essai de la carte graphique : environ un dixième de seconde. On garde
// la passe la plus rapide, la moins gênée par les autres programmes.
function mesurerCarte() {
  const toile = document.createElement("canvas");
  toile.width = toile.height = 512;
  const gl = toile.getContext("webgl2", { powerPreference: "high-performance" });
  if (!gl) return {};
  try {
    const programme = gl.createProgram();
    for (const [type, source] of [[gl.VERTEX_SHADER, SOMMET], [gl.FRAGMENT_SHADER, FRAGMENT]]) {
      const s = gl.createShader(type);
      gl.shaderSource(s, source);
      gl.compileShader(s);
      gl.attachShader(programme, s);
    }
    gl.linkProgram(programme);
    if (!gl.getProgramParameter(programme, gl.LINK_STATUS)) return {};
    gl.useProgram(programme);
    const graine = gl.getUniformLocation(programme, "g");
    const pixel = new Uint8Array(4);
    const chrono = (passes) => {
      const debut = performance.now();
      for (let i = 0; i < passes; i++) {
        gl.uniform1f(graine, i + debut % 7);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      }
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel); // attend la fin du dessin
      return performance.now() - debut;
    };
    const meilleur = (essais, passes) => {
      let min = Infinity;
      for (let i = 0; i < essais; i++) {
        min = Math.min(min, chrono(passes));
        if (min > PASSE_LENTE * 6) break; // rendu logiciel : inutile d'insister
      }
      return min;
    };
    const passe = meilleur(12, 1);
    return { passe, lot: passe <= PASSE_RAPIDE ? meilleur(6, 8) : Infinity };
  } finally {
    gl.getExtension("WEBGL_lose_context")?.loseContext();
  }
}

export function detecterProfil() {
  if (window.matchMedia("(pointer: coarse)").matches) return choisirProfil({ tactile: true });
  try {
    return choisirProfil(mesurerCarte());
  } catch {
    return "performance";
  }
}

// Choix du joueur : "auto" ou le nom d'un profil.
const CLE = "bdx-karting-loheac:profil";

export function lireChoix() {
  try {
    const v = localStorage.getItem(CLE);
    return v && Object.hasOwn(PROFILS, v) ? v : "auto";
  } catch {
    return "auto";
  }
}

export function ecrireChoix(choix) {
  try {
    localStorage.setItem(CLE, choix);
  } catch {
    // Préférence non mémorisée.
  }
}
