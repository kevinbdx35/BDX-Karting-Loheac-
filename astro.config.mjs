import { defineConfig, fontProviders } from "astro/config";

// Le jeu est publié sur GitHub Pages, dans le sous-dossier du dépôt.
// Le chemin de base est le nom du dépôt (sensible à la casse). À la mise en
// ligne, le workflow le fournit lui-même (variable BASE_PATH) : renommer le
// dépôt ne casse donc pas le site. La valeur écrite ici sert en local.
// Le jour où le jeu aura son propre domaine : mettre le domaine dans SITE_URL
// et "/" comme chemin de base.
const SITE_URL = "https://kevinbdx35.github.io";
const BASE_PATH = process.env.BASE_PATH || "/BDX-Karting-Loheac-";

export default defineConfig({
  site: SITE_URL,
  base: BASE_PATH,
  trailingSlash: "always",
  // Polices téléchargées au build puis servies par le site lui-même :
  // aucun appel à un service tiers côté joueur. Mêmes polices que le site
  // BDX Production.
  fonts: [
    {
      provider: fontProviders.fontsource(),
      name: "Bricolage Grotesque",
      cssVariable: "--font-display",
      weights: [600, 700],
      styles: ["normal"],
      subsets: ["latin"],
      fallbacks: ["system-ui", "sans-serif"],
    },
    {
      provider: fontProviders.fontsource(),
      name: "Geist",
      cssVariable: "--font-body",
      weights: [400, 500, 600],
      styles: ["normal"],
      subsets: ["latin"],
      fallbacks: ["system-ui", "sans-serif"],
    },
  ],
});
