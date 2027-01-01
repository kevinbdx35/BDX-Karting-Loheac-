// Temps réellement passé par la carte graphique sur chaque image, par le
// minuteur matériel. Réservé au mode diagnostic (?diag) ; `null` si le
// navigateur ne le propose pas (Firefox et Safari, le plus souvent).

export function creerChronoGpu(gl) {
  const ext = gl.getExtension("EXT_disjoint_timer_query_webgl2");
  if (!ext) return null;
  const attente = []; // mesures lancées, pas encore relues
  const libres = [];
  let recentes = [];
  let enCours = null;

  return {
    debut() {
      if (enCours || attente.length > 8) return;
      enCours = libres.pop() ?? gl.createQuery();
      gl.beginQuery(ext.TIME_ELAPSED_EXT, enCours);
    },
    fin() {
      if (enCours) {
        gl.endQuery(ext.TIME_ELAPSED_EXT);
        attente.push(enCours);
        enCours = null;
      }
      // Le résultat arrive quelques images plus tard : aucune attente ici.
      const fausse = gl.getParameter(ext.GPU_DISJOINT_EXT);
      while (attente.length && gl.getQueryParameter(attente[0], gl.QUERY_RESULT_AVAILABLE)) {
        const q = attente.shift();
        if (!fausse) recentes.push(gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6);
        libres.push(q);
      }
      if (recentes.length > 120) recentes = recentes.slice(-120);
    },
    // Médiane des 120 dernières images, en millisecondes.
    mediane() {
      if (!recentes.length) return null;
      const t = recentes.slice().sort((a, b) => a - b);
      return t[t.length >> 1];
    },
    vider() {
      recentes = [];
    },
  };
}
