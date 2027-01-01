// Mini-outillage de test, sans dépendance : chaque fichier de test appelle
// `verifier` puis `bilan`. Un échec fait sortir le processus en erreur.

let echecs = 0;
let total = 0;

export function verifier(condition, message) {
  total++;
  if (condition) {
    console.log(`  ok    ${message}`);
  } else {
    echecs++;
    console.log(`  ÉCHEC ${message}`);
  }
}

export function bilan(nom) {
  console.log(`${nom} : ${total - echecs}/${total} vérifications réussies\n`);
  if (echecs > 0) process.exit(1);
}
