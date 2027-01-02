// Lumière ambiante et reflets, tirés de la photo HDR du ciel.
//
// La photo ne montre que du ciel : une pièce vernie ou chromée y reflétait donc
// le même bleu partout. `composerCiel` lui ajoute ce qui entoure le kart : une
// lisière d'arbres, l'herbe, puis l'enrobé. Cette image sert deux fois :
//   - reflets du kart (texture préfiltrée, voir scene.js) ;
//   - lumière ambiante : chaque surface reçoit la lumière de la partie du ciel
//     ou du sol qu'elle regarde. L'image est résumée une fois, au chargement,
//     par neuf couleurs (harmoniques sphériques d'ordre 2) écrites dans le
//     shader du kart en Ultra. Le reste en reçoit la version simplifiée, sans
//     surcoût.
//
// Les matières du kart ont été réglées quand le ciel y comptait deux fois : dans
// cette texture et dans la lumière de ciel de three.js, qui a aussi un reflet.
// Il n'y compte plus qu'une fois, avec sa direction : `reflets` (reglages.js)
// rend aux métaux la part de lumière ainsi perdue.
//
// three.js r188 n'évalue plus LightProbe : d'où la fonction ajoutée ici.

import * as THREE from "three";

const SOLEIL_MAX = 6; // écrête le disque solaire, déjà rendu par la lumière directe
const LISIERE = [0.045, 0.066, 0.026]; // arbres au loin
const HERBE = [0.118, 0.15, 0.056];
const ENROBE = [0.122, 0.124, 0.122]; // au pied du kart, en partie à son ombre
const luma = (r, g, b) => 0.2126 * r + 0.7152 * g + 0.0722 * b;

// Base des harmoniques, constantes comprises.
const base = (x, y, z) => [
  0.282095, 0.488603 * y, 0.488603 * z, 0.488603 * x,
  1.092548 * x * y, 1.092548 * y * z, 0.315392 * (3 * z * z - 1), 1.092548 * x * z, 0.546274 * (x * x - y * y),
];
// Passage de la lumière reçue de partout à l'éclairement d'une surface.
const COSINUS = [Math.PI, ...Array(3).fill((2 * Math.PI) / 3), ...Array(5).fill(Math.PI / 4)];

// Transforme `image` sur place ({ data, width, height }, RVBA, première ligne en
// haut) : soleil écrêté, ciel calé pour qu'une surface horizontale reçoive
// l'éclairement `ciel`, paysage sous l'horizon. `lire` et `ecrire` convertissent
// une valeur stockée en nombre et l'inverse ; `codes` : nombre de valeurs
// stockées possibles, s'il est fini, pour ne convertir chacune qu'une fois.
export function composerCiel({ data, width, height }, lire, ecrire, ciel, codes = 0) {
  const moitie = height / 2;
  const recu = [0, 0, 0];
  const PAS = 4;
  const aire = ((2 * Math.PI) / (width / PAS)) * (Math.PI / (height / PAS));
  const gain = (r, g, b) => Math.min(1, SOLEIL_MAX / Math.max(luma(r, g, b), 1e-6));
  for (let j = PAS / 2; j < moitie; j += PAS) {
    const theta = (j / height) * Math.PI;
    const poids = aire * Math.sin(theta) * Math.cos(theta);
    for (let i = PAS / 2; i < width; i += PAS) {
      const o = (j * width + i) * 4;
      const c = [lire(data[o]), lire(data[o + 1]), lire(data[o + 2])];
      const e = gain(...c);
      for (let n = 0; n < 3; n++) recu[n] += c[n] * e * poids;
    }
  }
  const cale = ciel.map((v, n) => v / recu[n]);
  const caler = cale.map((k) => {
    if (!codes) return (v) => ecrire(lire(v) * k);
    const table = new data.constructor(codes);
    for (let v = 0; v < codes; v++) table[v] = ecrire(Math.min(60000, lire(v) * k));
    return (v) => table[v];
  });
  // Au-dessous de ce code, un pixel ne peut pas dépasser la limite du soleil.
  const seuil = ecrire(SOLEIL_MAX);
  const cime = Float32Array.from({ length: width }, (_, i) => {
    const a = (i / width) * Math.PI * 2;
    return 0.05 + 0.014 * Math.sin(a * 9) * Math.sin(a * 23 + 1) + 0.008 * Math.sin(a * 61);
  });
  const lisiere = LISIERE.map(ecrire);
  for (let j = 0; j < height; j++) {
    const y = Math.cos(((j + 0.5) / height) * Math.PI);
    const pres = THREE.MathUtils.smoothstep(-y, 0.08, 0.16);
    const sol = HERBE.map((v, n) => ecrire(v + (ENROBE[n] - v) * pres));
    for (let i = 0, o = j * width * 4; i < width; i++, o += 4) {
      if (y > cime[i]) {
        if (data[o] > seuil || data[o + 1] > seuil || data[o + 2] > seuil) {
          const c = [lire(data[o]), lire(data[o + 1]), lire(data[o + 2])];
          const e = gain(...c);
          for (let n = 0; n < 3; n++) data[o + n] = ecrire(c[n] * e * cale[n]);
        } else for (let n = 0; n < 3; n++) data[o + n] = caler[n](data[o + n]);
      } else {
        const t = y > 0 ? lisiere : sol;
        data[o] = t[0];
        data[o + 1] = t[1];
        data[o + 2] = t[2];
      }
    }
  }
  return cale;
}

// Éclairement en neuf couleurs. `decalage` : azimut du monde vers celui de l'image.
export function projeterCiel({ data, width, height }, lire, decalage) {
  const E = Array.from({ length: 9 }, () => [0, 0, 0]);
  const PAS = 4; // un pixel sur seize suffit : seules les grandes masses comptent
  const aire = ((2 * Math.PI) / (width / PAS)) * (Math.PI / (height / PAS));
  for (let j = PAS / 2; j < height; j += PAS) {
    const theta = (j / height) * Math.PI;
    const r = Math.sin(theta);
    for (let i = PAS / 2; i < width; i += PAS) {
      const azimut = (i / width - 0.5) * Math.PI * 2 - decalage;
      const b = base(r * Math.cos(azimut), Math.cos(theta), r * Math.sin(azimut));
      const o = (j * width + i) * 4;
      for (let n = 0; n < 3; n++) {
        const v = lire(data[o + n]) * aire * r;
        for (let k = 0; k < 9; k++) E[k][n] += v * b[k] * COSINUS[k];
      }
    }
  }
  return E;
}

export const eclairement = (E, x, y, z) => {
  const b = base(x, y, z);
  return [0, 1, 2].map((n) => Math.max(0, E.reduce((s, c, k) => s + c[n] * b[k], 0)));
};

// Meilleur dégradé à deux couleurs pour le décor : même dépense qu'une lumière
// de ciel verticale, mais son axe penche vers la partie claire du ciel. Une
// surface horizontale garde exactement la lumière calculée.
export function degrade(E) {
  const v = [3, 1, 2].map((k) => luma(...E[k])); // ordre 1, rangé x, y, z
  const n = Math.hypot(...v);
  const axe = n > 1e-6 && v[1] > 0 ? v.map((c) => c / n) : [0, 1, 0];
  const haut = eclairement(E, ...axe);
  const bas = eclairement(E, ...axe.map((c) => -c));
  const plat = eclairement(E, 0, 1, 0);
  const t = 0.5 + 0.5 * axe[1];
  const cale = plat.map((c, k) => c / Math.max(1e-6, bas[k] + (haut[k] - bas[k]) * t));
  return { axe, haut: haut.map((c, k) => c * cale[k]), bas: bas.map((c, k) => c * cale[k]) };
}

const SIGNATURE = "vec3 getHemisphereLightIrradiance(";
const ORIGINE = THREE.ShaderChunk.lights_pars_begin;

// À appeler avant la compilation des matériaux et avant le préfiltrage des
// reflets : la photo est modifiée sur place. Sans photo, la lumière de ciel
// verticale et uniforme de `voute` reste en place.
export function installerAmbiance(hdr, voute, decalage) {
  THREE.ShaderChunk.lights_pars_begin = ORIGINE;
  if (!hdr) return;
  const demi = hdr.type === THREE.HalfFloatType;
  const lire = demi ? THREE.DataUtils.fromHalfFloat : (v) => v;
  composerCiel(hdr.image, lire, demi ? THREE.DataUtils.toHalfFloat : (v) => v, voute.color.toArray().map((v) => v * voute.intensity), demi ? 31744 : 0); // 31744 : infini en demi-précision
  hdr.needsUpdate = true;
  const E = projeterCiel(hdr.image, lire, decalage);
  const { axe, haut, bas } = degrade(E);
  voute.position.fromArray(axe);
  voute.color.fromArray(haut);
  voute.groundColor.fromArray(bas);
  voute.intensity = 1;
  // En Ultra, le kart, aux formes rondes, reçoit le calcul complet
  // (lumiere-kart.js).
  const v = (k) => `vec3( ${E[k].map((n) => n.toFixed(5)).join(", ")} )`;
  THREE.ShaderChunk.lights_pars_begin = ORIGINE.replace(
    SIGNATURE,
    `#define AMBIANCE_KART
	vec3 ambianceKart( const in vec3 normal ) {
		vec3 m = ( vec4( normal, 0.0 ) * viewMatrix ).xyz;
		return max( vec3( 0.0 ), 0.282095 * ${v(0)} - 0.315392 * ${v(6)}
			+ m.y * ( 0.488603 * ${v(1)} + 1.092548 * m.x * ${v(4)} - 0.546274 * m.y * ${v(8)} )
			+ m.z * ( 0.488603 * ${v(2)} + 1.092548 * m.y * ${v(5)} + 0.946176 * m.z * ${v(6)} )
			+ m.x * ( 0.488603 * ${v(3)} + 1.092548 * m.z * ${v(7)} + 0.546274 * m.x * ${v(8)} ) );
	}
	${SIGNATURE}`,
  );
}
