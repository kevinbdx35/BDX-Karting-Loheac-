// Version du jeu, lue au moment de la construction du site (jamais dans le
// navigateur) :
//   - le numéro vient de package.json, seule source à modifier ;
//   - le commit vient de GitHub Actions à la mise en ligne, de Git en local.
// Numérotation : MAJEUR.MINEUR.CORRECTIF. Tant que le jeu est en 0.x, chaque
// lot de nouveautés augmente le MINEUR, une simple correction le CORRECTIF.
// Le détail de chaque version est dans CHANGELOG.md.

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { execSync } from "node:child_process";

// Les commandes du projet se lancent depuis sa racine.
const paquet = JSON.parse(readFileSync(join(process.cwd(), "package.json"), "utf8"));

function commit() {
  if (process.env.GITHUB_SHA) return process.env.GITHUB_SHA.slice(0, 7);
  try {
    const court = execSync("git rev-parse --short HEAD", { stdio: ["ignore", "pipe", "ignore"] }).toString().trim();
    // Des changements non commités : le build ne correspond à aucun commit exact.
    const modifie = execSync("git status --porcelain", { stdio: ["ignore", "pipe", "ignore"] }).toString().trim() !== "";
    return court + (modifie ? "+" : "");
  } catch {
    return "";
  }
}

export const VERSION = {
  numero: paquet.version,
  commit: commit(),
  date: new Date().toISOString().slice(0, 10),
};
export const VERSION_TEXTE = `v${VERSION.numero}${VERSION.commit ? ` (${VERSION.commit})` : ""}`;
