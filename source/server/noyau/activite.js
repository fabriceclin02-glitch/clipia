/**
 * CLIPIA — Activité des agents, en direct.
 *
 * Chaque agent de Clipia raconte déjà ce qu'il fait, mais chacun à sa façon et
 * seulement à l'écran qui l'a lancé. Ce module rassemble tout dans un seul fil :
 * qui travaille, sur quoi, à quelle étape, et avec quel résultat. Le tableau de
 * bord (/agents) s'y abonne et se met à jour tout seul.
 *
 * Rien n'est inventé ici : on ne fait que recopier les événements que les agents
 * émettent réellement. Les textes sont tronqués et les champs qui ressemblent à
 * des secrets sont masqués avant diffusion.
 */
import crypto from 'node:crypto';

/** Les agents connus, dans l'ordre d'affichage. */
export const AGENTS = {
  travaux:       { nom: 'Travailleurs',          role: 'Missions longues lancées en arrière-plan (jusqu’à 3 en parallèle).' },
  file:          { nom: 'File de tâches',         role: 'Clips, images, vidéos, voix, musique, transcriptions, publications.' },
  autonome:      { nom: 'Cerveau autonome',       role: 'Comprend un objectif, planifie, agit, vérifie et conclut.' },
  pilote:        { nom: 'Pilote du studio',       role: 'Enchaîne les capacités du studio pour atteindre un objectif.' },
  developpeur:   { nom: 'Agent développeur',      role: 'Écrit du code et des sites dans les projets.' },
  cycle:         { nom: 'Conseil des 7 rôles',    role: 'Stratège, Chercheur, Développeur, Auditeur, Innovateur, Analyste, Coordinateur.' },
  planificateur: { nom: 'Planificateur',          role: 'Lance les missions programmées à l’heure prévue.' },
  veille:        { nom: 'Veille système',         role: 'Surveille la machine toutes les 30 minutes.' }
};

const MAX = 600;                    // événements gardés en mémoire
const evenements = [];
const abonnes = new Set();
const etats = new Map();            // agent -> { statut, maintenant, depuis, actifs:Set, total, erreurs }

const SECRET = /(key|token|jeton|secret|password|mot.?de.?passe|authorization|cookie)/i;
function propre(v, n = 280) {
  if (v == null) return '';
  let s = typeof v === 'string' ? v : (() => { try { return JSON.stringify(v, (k, x) => (k && SECRET.test(k) ? '•••' : x)); } catch { return String(v); } })();
  s = s.replace(/\b(sk|gsk|pk|rk|xox[bp])[-_][A-Za-z0-9_\-]{12,}/g, '•••').replace(/\s+/g, ' ').trim();
  return s.length > n ? s.slice(0, n - 1) + '…' : s;
}

function etat(agent) {
  if (!etats.has(agent)) etats.set(agent, { statut: 'repos', maintenant: '', depuis: null, actifs: new Set(), total: 0, erreurs: 0 });
  return etats.get(agent);
}

/**
 * Note un événement.
 * @param {string} agent  clé de AGENTS
 * @param {object} e      { type: 'debut'|'etape'|'outil'|'resultat'|'info'|'fin'|'erreur', texte, ref, titre, pct }
 */
export function noter(agent, e = {}) {
  if (!AGENTS[agent]) agent = 'travaux';
  const type = e.type || 'info';
  const evt = {
    id: crypto.randomBytes(5).toString('hex'), t: new Date().toISOString(), agent, type,
    ref: e.ref ? String(e.ref).slice(0, 40) : null, titre: propre(e.titre, 90), texte: propre(e.texte),
    pct: Number.isFinite(e.pct) ? Math.max(0, Math.min(100, Math.round(e.pct))) : null
  };
  evenements.push(evt); if (evenements.length > MAX) evenements.splice(0, evenements.length - MAX);

  const s = etat(agent);
  const cle = evt.ref || '_';
  if (type === 'debut') { s.actifs.add(cle); s.total++; }
  if (type === 'fin' || type === 'erreur') { s.actifs.delete(cle); if (type === 'erreur') s.erreurs++; }
  if (type !== 'debut' && type !== 'fin' && type !== 'erreur' && evt.ref) s.actifs.add(cle);
  s.maintenant = evt.texte || evt.titre || s.maintenant;
  s.depuis = evt.t;
  s.statut = s.actifs.size ? 'travaille' : (type === 'erreur' ? 'erreur' : 'repos');

  for (const f of [...abonnes]) { try { f(evt); } catch { abonnes.delete(f); } }
  return evt;
}

export function abonner(f) { abonnes.add(f); return () => abonnes.delete(f); }

/** Photographie : chaque agent, son statut, et les derniers événements. */
export function instantane(n = 200) {
  return {
    agents: Object.entries(AGENTS).map(([id, a]) => {
      const s = etat(id);
      return { id, ...a, statut: s.statut, actifs: s.actifs.size, maintenant: s.maintenant, depuis: s.depuis, total: s.total, erreurs: s.erreurs };
    }),
    evenements: evenements.slice(-n),
    serveur: { demarre: DEMARRE, memoireMo: Math.round(process.memoryUsage().rss / 1048576) }
  };
}
const DEMARRE = new Date().toISOString();

/** Vide tout (tests). */
export function _reinitialiser() { evenements.length = 0; etats.clear(); }

/* ── Traducteurs : événements propres à chaque agent → fil commun ───────── */

/**
 * Enveloppe un « onEvent » d'agent (autonome, pilote, développeur) : l'original
 * reçoit toujours tout, et le fil commun en reçoit une version lisible.
 */
export function suivre(agent, titre, onEvent = () => {}) {
  const ref = agent.slice(0, 3) + '_' + crypto.randomBytes(4).toString('hex');
  noter(agent, { type: 'debut', ref, titre, texte: 'Démarrage : ' + propre(titre, 160) });
  let fini = false;
  const f = (e = {}) => {
    try { onEvent(e); } catch {}
    try {
      const lu = lire(e);
      if (!lu) return;
      if (lu.type === 'fin' || lu.type === 'erreur') fini = true;
      noter(agent, { ...lu, ref, titre });
    } catch {}
  };
  f.terminer = (texte = 'Terminé.', erreur = false) => { if (!fini) { fini = true; noter(agent, { type: erreur ? 'erreur' : 'fin', ref, titre, texte }); } };
  return f;
}

/** Lit un événement d'agent, quelle que soit sa forme. */
export function lire(e) {
  const t = e.type;
  switch (t) {
    case 'plan': return { type: 'etape', texte: e.plan?.etapes ? `Plan : ${e.plan.etapes.length} étape(s).` : (e.etapes ? `Plan : ${e.etapes.length} étape(s).` : 'Plan établi.') };
    case 'etape': return { type: 'etape', texte: e.titre ? `Étape ${(e.index ?? 0) + 1}${e.total ? '/' + e.total : ''} : ${e.titre}` : `Phase : ${e.nom || ''}` };
    case 'phase': return { type: 'etape', texte: e.texte || e.nom || 'Nouvelle phase' };
    case 'reflexion': return { type: 'etape', texte: `Réflexion (tour ${e.etape}${e.total ? '/' + e.total : ''})` };
    case 'pensee': case 'message': return { type: 'info', texte: e.texte };
    case 'outil': return { type: 'outil', texte: `Outil ${e.outil}${e.parametres ? ' — ' + propre(e.parametres, 120) : ''}` };
    case 'action': return { type: 'outil', texte: `Action ${e.tache}${e.pensee ? ' — ' + e.pensee : ''}` };
    case 'resultat': return { type: 'resultat', texte: `${e.ok === false ? 'Échec' : 'Résultat'}${e.outil || e.tache ? ' (' + (e.outil || e.tache) + ')' : ''} : ${propre(e.resultat, 200)}` };
    case 'verdict': return { type: 'resultat', texte: e.ok ? 'Étape vérifiée : OK.' : `Étape à reprendre : ${e.raison || ''}` };
    case 'diagnostic': return { type: 'info', texte: `Diagnostic : ${e.cause || ''} ${e.explication || ''}` };
    case 'critique': return { type: 'info', texte: `Relecture : ${propre(e.critique, 200)}` };
    case 'question': return { type: 'info', texte: `Question à la personne : ${e.question}` };
    case 'alerte': return { type: 'info', texte: e.message || (e.manques ? 'Il manque : ' + e.manques.join(', ') : 'Alerte') };
    case 'attente': case 'accord': return { type: 'info', texte: `En attente d’un accord : ${e.resume || e.outil || ''}` };
    case 'fin': case 'termine': return { type: 'fin', texte: e.resume || e.synthese || e.conclusion || 'Terminé.' };
    case 'erreur': return { type: 'erreur', texte: e.message || e.erreur || 'Erreur' };
    default: {
      const texte = e.texte || e.message || e.quoi || (t ? t : '');
      return texte ? { type: 'info', texte } : null;
    }
  }
}

/** Branche la file de tâches (jobs/queue.js → observer). */
export function brancherFile(observer) {
  const vus = new Map();   // jobId -> { statut, nSteps }
  return observer((job) => {
    if (!job || !job.id) return;
    const avant = vus.get(job.id) || { statut: null, n: 0 };
    const titre = `${job.type}${job.payload?.prompt ? ' — ' + propre(job.payload.prompt, 60) : ''}`;
    if (job.status !== avant.statut) {
      if (job.status === 'en cours') noter('file', { type: 'debut', ref: job.id, titre, texte: `Démarrage : ${titre}`, pct: job.pct });
      else if (job.status === 'terminé') noter('file', { type: 'fin', ref: job.id, titre, texte: `Terminé : ${titre}${job.result?.url ? ' → ' + job.result.url : ''}`, pct: 100 });
      else if (job.status === 'échec') noter('file', { type: 'erreur', ref: job.id, titre, texte: `Échec : ${job.error || ''}` });
      else if (job.status === 'annulé') noter('file', { type: 'fin', ref: job.id, titre, texte: 'Annulé.' });
    }
    const steps = job.steps || [];
    if (steps.length > avant.n && job.status === 'en cours') {
      const s = steps[steps.length - 1];
      noter('file', { type: 'etape', ref: job.id, titre, texte: s.log || s.step || 'progression', pct: job.pct });
    }
    vus.set(job.id, { statut: job.status, n: steps.length });
    if (vus.size > 500) vus.delete(vus.keys().next().value);
  });
}

/** Branche les travailleurs (noyau/travaux.js → abonner). */
export function brancherTravaux(abonnerTravaux) {
  return abonnerTravaux((e) => {
    if (!e || !e.id) return;
    const titre = e.titre || e.job?.titre || 'Mission';
    if (e.type === 'nouveau') return noter('travaux', { type: 'debut', ref: e.id, titre, texte: 'Mission lancée : ' + (e.job?.mission || titre) });
    if (e.type === 'fin') return noter('travaux', { type: /echec|erreur|échec/i.test(e.statut || '') ? 'erreur' : 'fin', ref: e.id, titre, texte: `Fin (${e.statut || 'terminé'})${e.job?.resultat ? ' : ' + e.job.resultat : ''}` });
    if (e.texte) return noter('travaux', { type: 'etape', ref: e.id, titre, texte: e.texte });
  });
}
