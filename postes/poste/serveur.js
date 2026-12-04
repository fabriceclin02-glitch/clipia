/* Poste de travail d'un agent Clipia.
   Un petit ordinateur Linux isolé (un conteneur Docker par agent) :
   navigateur web, commandes, fichiers et boîte mail en lecture seule.
   L'app Clipia X10 l'appelle avec :
     POST /do            (en-tête Authorization: Bearer <jeton>, corps JSON {action, ...}) → {resultat}
     GET  /view?t=<jeton> page qui montre l'écran du poste en direct
   Variables : AGENT, JETON, PORT (8100), IMAP_HOTE, IMAP_PORT, IMAP_UTILISATEUR, IMAP_MOT_DE_PASSE */
'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { execFile } = require('child_process');

const AGENT = process.env.AGENT || 'agent';
const JETON = process.env.JETON || '';
const PORT = Number(process.env.PORT || 8100);
const MAISON = process.env.MAISON || '/home/poste';
const TRAVAIL = path.join(MAISON, 'travail');
const PROFIL = path.join(MAISON, 'navigateur');
const VEILLE_MS = 10 * 60 * 1000; // le navigateur se ferme après 10 min sans usage (économie de mémoire)
const MAX = 8000;

if (!JETON || JETON.length < 16) { console.error('JETON manquant ou trop court : le poste refuse de démarrer.'); process.exit(1); }
fs.mkdirSync(TRAVAIL, { recursive: true });
fs.mkdirSync(PROFIL, { recursive: true });

/* ── journal des dernières actions (affiché dans la vue) ── */
const journal = [];
function noter(t) { journal.push({ h: new Date().toISOString().slice(11, 19), t: String(t).slice(0, 300) }); if (journal.length > 40) journal.shift(); }

/* ── navigateur (lancé à la demande) ── */
let contexte = null, page = null, minuterie = null, lancement = null;
async function navigateur() {
  clearTimeout(minuterie);
  minuterie = setTimeout(fermerNavigateur, VEILLE_MS);
  if (page && !page.isClosed()) return page;
  if (!lancement) lancement = (async () => {
    const { chromium } = require('playwright');
    contexte = await chromium.launchPersistentContext(PROFIL, {
      headless: true, viewport: { width: 1280, height: 800 }, locale: 'fr-FR',
      args: ['--disable-dev-shm-usage', '--no-sandbox'],
    });
    page = contexte.pages()[0] || await contexte.newPage();
    page.setDefaultTimeout(30000);
    contexte.on('page', p => { page = p; }); // un lien qui ouvre un onglet devient l'onglet courant
    return page;
  })().finally(() => { lancement = null; });
  return lancement;
}
async function fermerNavigateur() { const c = contexte; contexte = null; page = null; if (c) { try { await c.close(); } catch {} noter('Navigateur mis en veille'); } }

const couper = (s, n = MAX) => { s = String(s == null ? '' : s); return s.length > n ? s.slice(0, n) + '\n… (coupé)' : s; };
async function etat(p) { return 'Page : ' + (await p.title().catch(() => '')) + '\nAdresse : ' + p.url(); }
async function texteDe(p) { return couper(await p.evaluate(() => document.body ? document.body.innerText : '').catch(() => '')); }
async function attendre(p) { await p.waitForLoadState('domcontentloaded', { timeout: 15000 }).catch(() => {}); await p.waitForTimeout(800); }
function chemin(c) { if (!c) return TRAVAIL; return path.isAbsolute(c) ? c : path.join(TRAVAIL, c); }

/* ── boîte mail en lecture seule (facultatif) ── */
async function mail(fn) {
  if (!process.env.IMAP_HOTE || !process.env.IMAP_UTILISATEUR) return 'Boîte mail non configurée sur ce poste.';
  const { ImapFlow } = require('imapflow');
  const cl = new ImapFlow({ host: process.env.IMAP_HOTE, port: Number(process.env.IMAP_PORT || 993), secure: true, logger: false,
    auth: { user: process.env.IMAP_UTILISATEUR, pass: process.env.IMAP_MOT_DE_PASSE || '' } });
  await cl.connect();
  const verrou = await cl.getMailboxLock('INBOX', { readOnly: true });
  try { return await fn(cl); } finally { verrou.release(); await cl.logout().catch(() => {}); }
}

/* ── les actions ── */
const ACTIONS = {
  async goto(m) { const p = await navigateur(); let u = String(m.url || '').trim(); if (!u) return 'Donne une adresse.'; if (!/^https?:\/\//i.test(u)) u = 'https://' + u;
    await p.goto(u, { waitUntil: 'domcontentloaded' }); await attendre(p); return (await etat(p)) + '\n\n' + couper(await texteDe(p), 3000); },
  async search(m) { const p = await navigateur(); const q = String(m.q || m.text || '').trim(); if (!q) return 'Rien à chercher.';
    await p.goto('https://html.duckduckgo.com/html/?q=' + encodeURIComponent(q), { waitUntil: 'domcontentloaded' });
    const r = await p.$$eval('.result', els => els.slice(0, 10).map(e => {
      const a = e.querySelector('.result__a'), s = e.querySelector('.result__snippet');
      let h = a ? a.href : ''; try { const u = new URL(h); if (u.searchParams.get('uddg')) h = u.searchParams.get('uddg'); } catch {}
      return (a ? a.innerText.trim() : '') + '\n' + h + '\n' + (s ? s.innerText.trim() : ''); })).catch(() => []);
    return r.length ? 'Résultats pour « ' + q + ' » :\n\n' + r.map((x, i) => (i + 1) + '. ' + x).join('\n\n') : (await etat(p)) + '\n\n' + couper(await texteDe(p), 3000); },
  async text() { const p = await navigateur(); return (await etat(p)) + '\n\n' + await texteDe(p); },
  async links() { const p = await navigateur();
    const l = await p.$$eval('a[href]', as => as.map(a => ((a.innerText || a.title || '').trim().replace(/\s+/g, ' ').slice(0, 80)) + ' → ' + a.href).filter(x => !x.startsWith(' →')).slice(0, 80));
    return (await etat(p)) + '\n\n' + l.join('\n'); },
  async click(m) { const p = await navigateur();
    if (m.selector) await p.locator(m.selector).first().click(); else if (m.text) await p.getByText(String(m.text), { exact: false }).first().click(); else return 'Indique le texte ou le sélecteur à cliquer.';
    await attendre(p); return 'Cliqué.\n' + await etat(p); },
  async type(m) { const p = await navigateur(); const t = String(m.text || '');
    if (m.selector) await p.locator(m.selector).first().fill(t); else await p.keyboard.type(t, { delay: 20 });
    if (m.enter) { await p.keyboard.press('Enter'); await attendre(p); } return 'Saisi.\n' + await etat(p); },
  async press(m) { const p = await navigateur(); await p.keyboard.press(String(m.key || 'Enter')); await attendre(p); return 'Touche appuyée.\n' + await etat(p); },
  shell(m) { const cmd = String(m.cmd || '').trim(); if (!cmd) return 'Commande vide.';
    return new Promise(ok => execFile('bash', ['-lc', cmd], { cwd: TRAVAIL, timeout: 90000, maxBuffer: 4 * 1024 * 1024, env: { ...process.env, JETON: '', IMAP_MOT_DE_PASSE: '' } },
      (err, so, se) => ok(couper((so || '') + (se ? '\n[erreurs]\n' + se : '') + '\n[code de sortie : ' + (err ? (err.killed ? 'arrêté (trop long)' : err.code) : 0) + ']')))); },
  write(m) { const f = chemin(m.path); if (!m.path) return 'Indique path.'; fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, String(m.content || '')); return 'Fichier écrit : ' + f; },
  read(m) { const f = chemin(m.path); return couper(fs.readFileSync(f, 'utf8')); },
  ls(m) { const d = chemin(m.path); const l = fs.readdirSync(d, { withFileTypes: true }).map(e => (e.isDirectory() ? '📁 ' : '📄 ') + e.name); return d + ' :\n' + (l.join('\n') || '(vide)'); },
  mail_list(m) { const n = Math.min(Number(m.n) || 10, 30);
    return mail(async cl => { const tot = cl.mailbox.exists; if (!tot) return 'Boîte vide.'; const out = [];
      const plage = m.query ? (await cl.search({ or: [{ subject: m.query }, { from: m.query }, { body: m.query }] })).slice(-n) : (Math.max(1, tot - n + 1) + ':*');
      if (Array.isArray(plage) && !plage.length) return 'Aucun mail trouvé.';
      for await (const x of cl.fetch(plage, { envelope: true, uid: true })) out.push('id ' + x.uid + ' · ' + (x.envelope.date ? x.envelope.date.toISOString().slice(0, 16).replace('T', ' ') : '') + ' · ' + ((x.envelope.from || [])[0] || {}).address + ' · ' + x.envelope.subject);
      return out.reverse().join('\n'); }); },
  mail_read(m) { if (!m.id) return 'Indique l\'id du mail.';
    return mail(async cl => { const x = await cl.fetchOne(String(m.id), { envelope: true, source: true }, { uid: true }); if (!x) return 'Mail introuvable.';
      let s = x.source.toString('utf8'); const i = s.indexOf('\r\n\r\n'); s = i > 0 ? s.slice(i + 4) : s;
      return 'De : ' + ((x.envelope.from || [])[0] || {}).address + '\nSujet : ' + x.envelope.subject + '\n\n' + couper(s.replace(/<[^>]+>/g, ' ').replace(/[ \t]+/g, ' ')); }); },
};

/* ── serveur http ── */
function egal(a, b) { const x = Buffer.from(String(a || '')), y = Buffer.from(JETON); return x.length === y.length && crypto.timingSafeEqual(x, y); }
function envoyer(res, code, type, corps) { res.writeHead(code, { 'Content-Type': type, 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'Authorization, Content-Type', 'Cache-Control': 'no-store' }); res.end(corps); }
const json = (res, code, o) => envoyer(res, code, 'application/json; charset=utf-8', JSON.stringify(o));
const echap = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function vue(t) { return `<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Poste de ${echap(AGENT)}</title><style>body{margin:0;background:#080a1c;color:#dfe3ff;font:14px system-ui,sans-serif}
#u{padding:8px 12px;opacity:.8;word-break:break-all}#e{width:100%;display:block;background:#000;min-height:120px}
#j{padding:8px 12px;font:12px ui-monospace,monospace;white-space:pre-wrap;opacity:.85}</style></head><body>
<div id="u">…</div><img id="e" alt="Écran du poste (le navigateur dort tant que l'agent ne l'utilise pas)"><div id="j"></div>
<script>const t=${JSON.stringify(t)};async function maj(){try{const r=await fetch('etat?t='+encodeURIComponent(t));const j=await r.json();
document.getElementById('u').textContent=j.url?('🌐 '+j.titre+' — '+j.url):'💤 Navigateur en veille';
document.getElementById('j').textContent=j.journal.map(x=>x.h+'  '+x.t).reverse().join('\\n');
if(j.url)document.getElementById('e').src='ecran.png?t='+encodeURIComponent(t)+'&n='+Date.now();}catch(e){}}
maj();setInterval(maj,2500);</script></body></html>`; }

http.createServer(async (req, res) => {
  const u = new URL(req.url, 'http://x');
  if (req.method === 'OPTIONS') return envoyer(res, 204, 'text/plain', '');
  if (u.pathname === '/sante') return json(res, 200, { ok: true, agent: AGENT });
  const jeton = (req.headers.authorization || '').replace(/^Bearer\s+/i, '') || u.searchParams.get('t');
  if (!egal(jeton, JETON)) return json(res, 401, { erreur: 'jeton refusé' });
  try {
    if (u.pathname === '/view') return envoyer(res, 200, 'text/html; charset=utf-8', vue(jeton));
    if (u.pathname === '/etat') return json(res, 200, { agent: AGENT, url: page && !page.isClosed() ? page.url() : '', titre: page && !page.isClosed() ? await page.title().catch(() => '') : '', journal });
    if (u.pathname === '/ecran.png') { if (!page || page.isClosed()) return envoyer(res, 404, 'text/plain', 'veille'); return envoyer(res, 200, 'image/png', await page.screenshot({ type: 'png' })); }
    if (u.pathname === '/do' && req.method === 'POST') {
      let corps = ''; for await (const c of req) { corps += c; if (corps.length > 2e6) return json(res, 413, { erreur: 'trop gros' }); }
      const m = JSON.parse(corps || '{}'), act = String(m.action || '').toLowerCase();
      if (!ACTIONS[act]) return json(res, 400, { resultat: 'Action inconnue : ' + act + '. Actions : ' + Object.keys(ACTIONS).join(', ') });
      noter(act + ' ' + (m.url || m.q || m.cmd || m.path || m.text || m.key || m.id || '').toString().slice(0, 120));
      let r; try { r = await ACTIONS[act](m); } catch (e) { r = 'Échec : ' + (e && e.message ? e.message.split('\n')[0] : e); }
      return json(res, 200, { resultat: String(r) });
    }
    envoyer(res, 404, 'text/plain', 'introuvable');
  } catch (e) { json(res, 500, { erreur: String(e && e.message || e) }); }
}).listen(PORT, () => console.log('Poste de ' + AGENT + ' prêt sur le port ' + PORT));
process.on('SIGTERM', async () => { await fermerNavigateur(); process.exit(0); });
