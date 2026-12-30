/**
 * CLIPIA — Le rythme d'un morceau : tempo PRÉCIS, position des temps, attaques.
 *
 * POURQUOI CE FICHIER EXISTE
 * Un clip est synchronisé quand les changements de plan tombent SUR les temps
 * de la musique. Pour ça, connaître le tempo arrondi ne suffit pas :
 *   - un tempo arrondi (117 au lieu de 117,4) dérive : sur trois minutes,
 *     l'écart atteint 0,6 s, soit plus d'un temps entier — les coupes finissent
 *     à contretemps ;
 *   - il faut aussi la PHASE : à quel instant tombe le premier temps. Un tempo
 *     juste mais décalé de 200 ms coupe systématiquement à côté.
 *
 * MÉTHODE
 *   1. décodage en échantillons bruts mono (ffmpeg) ;
 *   2. énergie par fenêtres de 5,8 ms, puis seules les HAUSSES (attaques) ;
 *   3. autocorrélation → tempo grossier, corrigé des erreurs d'octave ;
 *   4. affinage : on balaie le tempo au centième de BPM et la phase à la
 *      fenêtre près, et on garde la grille qui tombe le plus sur les attaques ;
 *   5. la grille des temps, puis la liste des attaques réelles, servent à
 *      caler les coupes.
 *
 * Les fonctions de calcul sont pures (aucun fichier, aucun processus) : elles
 * se testent sur un signal synthétique.
 */
import { spawn } from 'node:child_process';
import { ffmpegBin } from '../lib/env.js';

export const SR = 22050;
export const SAUT = 128;                       // 5,8 ms par fenêtre

/** Décode n'importe quel fichier audio/vidéo en échantillons mono flottants. */
export function decoderMono(chemin, { sr = SR } = {}) {
  return new Promise((ok, ko) => {
    const pr = spawn(ffmpegBin(), ['-v', 'error', '-i', chemin, '-vn', '-ac', '1', '-ar', String(sr), '-f', 's16le', '-'],
      { windowsHide: true });
    const morceaux = []; let err = '';
    pr.stdout.on('data', d => morceaux.push(d));
    pr.stderr.on('data', d => { err = (err + d).slice(-2000); });
    pr.on('error', ko);
    pr.on('close', code => {
      if (code !== 0) return ko(new Error('Décodage audio impossible : ' + err.trim().slice(-300)));
      const b = Buffer.concat(morceaux), n = Math.floor(b.length / 2);
      const s = new Float32Array(n);
      for (let i = 0; i < n; i++) s[i] = b.readInt16LE(i * 2) / 32768;
      ok(s);
    });
  });
}

/** Courbe des attaques : hausses d'énergie, tendance lente retirée. */
export function enveloppeAttaques(echantillons, { sr = SR, saut = SAUT } = {}) {
  const trames = Math.floor(echantillons.length / saut);
  const energie = new Float32Array(trames);
  for (let t = 0; t < trames; t++) {
    let q = 0;
    for (let i = t * saut; i < (t + 1) * saut; i++) q += echantillons[i] * echantillons[i];
    energie[t] = Math.sqrt(q / saut);
  }
  const flux = new Float32Array(trames);
  for (let t = 1; t < trames; t++) flux[t] = Math.max(0, energie[t] - energie[t - 1]);

  // Moyenne glissante (≈ 0,28 s) par somme cumulée : O(n) même sur un long morceau.
  const F = Math.round(0.14 * sr / saut);
  const cumul = new Float64Array(trames + 1);
  for (let t = 0; t < trames; t++) cumul[t + 1] = cumul[t] + flux[t];
  const net = new Float32Array(trames);
  for (let t = 0; t < trames; t++) {
    const a = Math.max(0, t - F), b = Math.min(trames, t + F);
    net[t] = Math.max(0, flux[t] - (cumul[b] - cumul[a]) / ((b - a) || 1));
  }
  return { net, parSeconde: sr / saut };
}

/** Valeur de la courbe à une position fractionnaire, avec une petite tolérance (±1 trame). */
function lire(net, pos) {
  const i = Math.round(pos);
  let m = 0;
  for (let k = i - 1; k <= i + 1; k++) if (k >= 0 && k < net.length && net[k] > m) m = net[k];
  return m;
}

/** Score d'une grille (période et phase en trames) : énergie d'attaque tombant sur les temps. */
function scoreGrille(net, periode, phase) {
  let s = 0, n = 0;
  for (let p = phase; p < net.length; p += periode) { s += lire(net, p); n++; }
  return n ? s / n : 0;
}

/**
 * Tempo et phase. Renvoie null si aucun rythme net n'est présent
 * (parole seule, nappe, silence) : mieux vaut l'avouer que d'inventer.
 */
export function estimerTempo(net, parSeconde, { min = 55, max = 200 } = {}) {
  const lagMin = Math.floor(parSeconde * 60 / max);
  const lagMax = Math.ceil(parSeconde * 60 / min);
  if (net.length < lagMax * 4) return null;

  // 1. Autocorrélation grossière.
  let meilleur = 0, meilleurLag = 0, somme = 0, compte = 0;
  const ac = new Float64Array(lagMax + 2);
  for (let lag = lagMin; lag <= Math.min(lagMax, net.length - 2); lag++) {
    let r = 0;
    for (let t = 0; t + lag < net.length; t++) r += net[t] * net[t + lag];
    r /= (net.length - lag);
    ac[lag] = r; somme += r; compte++;
    if (r > meilleur) { meilleur = r; meilleurLag = lag; }
  }
  if (!meilleurLag || !compte) return null;
  const confiance = meilleur / (somme / compte + 1e-12);
  if (confiance <= 1.8) return null;

  // Interpolation parabolique : le pic tombe rarement pile sur une trame.
  let lag = meilleurLag;
  const a = ac[lag - 1], b = ac[lag], c = ac[lag + 1];
  if (a && c && (a - 2 * b + c) !== 0) lag += 0.5 * (a - c) / (a - 2 * b + c);

  let bpm = 60 * parSeconde / lag;
  // Erreur d'octave : un rythme à 120 se corrèle aussi à 60 et à 240.
  while (bpm < 70) bpm *= 2;
  while (bpm > 180) bpm /= 2;

  // 2. Affinage conjoint tempo + phase : ±3 % au centième, phase à la trame.
  let mieux = { score: -1, bpm, phase: 0 };
  const essai = (cand) => {
    const per = 60 * parSeconde / cand;
    for (let ph = 0; ph < per; ph += 1) {
      const s = scoreGrille(net, per, ph);
      if (s > mieux.score) mieux = { score: s, bpm: cand, phase: ph };
    }
  };
  for (let d = -0.03; d <= 0.0301; d += 0.0025) essai(bpm * (1 + d));     // pas grossier
  const base = mieux.bpm;
  for (let d = -0.003; d <= 0.00301; d += 0.0002) essai(base * (1 + d));  // pas fin

  return {
    bpm: +mieux.bpm.toFixed(2),
    phase: +(mieux.phase / parSeconde).toFixed(4),      // secondes jusqu'au premier temps
    confiance: +confiance.toFixed(2)
  };
}

/** Instants (s) des attaques franches : maxima locaux nettement au-dessus de la moyenne. */
export function detecterAttaques(net, parSeconde, { facteur = 2.2, ecartMin = 0.1 } = {}) {
  const moy = net.reduce((x, y) => x + y, 0) / (net.length || 1);
  const seuil = moy * facteur, ecart = ecartMin * parSeconde;
  const out = []; let dernier = -Infinity;
  for (let t = 1; t < net.length - 1; t++) {
    if (net[t] > seuil && net[t] >= net[t - 1] && net[t] > net[t + 1] && t - dernier >= ecart) {
      out.push(+(t / parSeconde).toFixed(3)); dernier = t;
    }
  }
  return out;
}

/** Grille des temps entre 0 et la durée. */
export function grilleDesTemps({ bpm, phase = 0, duree }) {
  if (!bpm || !duree) return [];
  const p = 60 / bpm, out = [];
  for (let t = phase % p; t <= duree + 1e-6; t += p) out.push(+t.toFixed(3));
  return out;
}

/** Analyse complète d'un fichier : tempo précis, phase, temps, attaques. */
export async function analyserRythme(chemin) {
  const s = await decoderMono(chemin);
  const duree = s.length / SR;
  const { net, parSeconde } = enveloppeAttaques(s);
  const tempo = estimerTempo(net, parSeconde);
  return {
    duree,
    bpm: tempo?.bpm ?? null,
    phase: tempo?.phase ?? 0,
    confiance: tempo?.confiance ?? 0,
    temps: tempo ? grilleDesTemps({ bpm: tempo.bpm, phase: tempo.phase, duree }) : [],
    attaques: detecterAttaques(net, parSeconde)
  };
}

/**
 * Bornes de scènes calées sur la musique.
 *
 * `cibles` : instants souhaités (s) pour les coupes intérieures — ceux du
 * scénario si le modèle en a proposé de cohérents, sinon un découpage régulier.
 * Chaque coupe est ramenée sur le début de mesure le plus proche (tous les
 * `tempsParMesure` temps) ; à défaut de tempo, sur l'attaque la plus proche ;
 * à défaut d'attaque, elle reste où elle est. Les bornes renvoyées commencent
 * à 0, finissent à `duree`, et chaque plan dure au moins `planMin` secondes.
 */
export function bornesSurLeRythme({ duree, n, cibles = null, temps = [], attaques = [], bpm = null, tempsParMesure = 4, planMin = 1 }) {
  n = Math.max(1, Math.round(n));
  let ints = Array.isArray(cibles) && cibles.length === n - 1 ? cibles.slice() : null;
  if (!ints) ints = Array.from({ length: n - 1 }, (_, i) => (i + 1) * duree / n);

  const mesures = temps.filter((_, i) => i % tempsParMesure === 0);
  const proche = (liste, t, tol) => {
    let best = null, d = Infinity;
    for (const x of liste) { const e = Math.abs(x - t); if (e < d) { d = e; best = x; } }
    return best != null && d <= tol ? best : null;
  };
  const periode = bpm ? 60 / bpm : null;

  const bornes = [0];
  for (const t of ints) {
    let c = t;
    if (mesures.length && periode) {
      const m = proche(mesures, t, periode * tempsParMesure / 2 + 1e-6);
      c = m ?? proche(temps, t, periode) ?? t;
      // Dernier ajustement : l'attaque réelle la plus proche du temps (±60 ms).
      c = proche(attaques, c, 0.06) ?? c;
    } else if (attaques.length) {
      c = proche(attaques, t, 0.5) ?? t;
    }
    const prec = bornes[bornes.length - 1];
    if (c - prec < planMin || duree - c < planMin) continue;  // plan trop court : on fusionne
    bornes.push(+c.toFixed(3));
  }
  bornes.push(+duree.toFixed(3));
  return bornes;
}

/**
 * Durées en IMAGES, sans dérive : chaque plan reçoit
 * round(fin × fps) − round(début × fps). La somme vaut exactement
 * round(durée × fps), et chaque coupe tombe à l'image près sur son instant.
 * (Arrondir chaque plan séparément accumulait jusqu'à ½ image d'erreur par
 * plan : sur 30 plans, le dernier tombait à côté du temps.)
 */
export function imagesParPlan(bornes, fps = 30) {
  const out = [];
  for (let i = 0; i < bornes.length - 1; i++)
    out.push(Math.max(1, Math.round(bornes[i + 1] * fps) - Math.round(bornes[i] * fps)));
  return out;
}
