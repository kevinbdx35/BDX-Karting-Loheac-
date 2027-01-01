import { defineConfig, fontProviders } from "astro/config";

// Le jeu est publié sur GitHub Pages, dans le sous-dossier du dépôt.
// Le nom du dépôt est sensible à la casse : ne pas le modifier à la main.
// Le jour où le jeu aura son propre domaine : mettre le domaine dans SITE_URL
// et remplacer BASE_PATH par "/".
const SITE_URL = "https://kevinbdx35.github.io";
const BASE_PATH = "/BDX-Karting-Loh-ac-";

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
