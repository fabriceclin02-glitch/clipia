/* =========================================================
   Clipia Communauté — chat en temps réel, multi-appareils
   Réseau ouvert Nostr : pas de serveur central, pas d'e-mail.
   Le compte = pseudo + mot de passe (clé dérivée localement par scrypt).
   Version intégrée à Clipia X10 Ultra (app-plus/communaute/) : 18 ans minimum (date de naissance,
   jamais envoyée), acceptation des CGU et de la charte, Clipia comme contact, signalement,
   masquage, suppression de ses messages et de son compte, modération par les modérateurs.
   ========================================================= */
const K = window.NostrKit;
const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const qs = new URLSearchParams(location.search);
const RELAYS = qs.get('relay') ? qs.getAll('relay') : ['wss://relay.damus.io', 'wss://nos.lol', 'wss://relay.primal.net', 'wss://relay.nostr.band'];
const CHANNELS = [
  { slug: 'general', name: 'Général', ic: '💬', desc: 'Bienvenue ! Présentez-vous et discutez de tout.' },
  { slug: 'musique', name: 'Musique & clips', ic: '🎵', desc: 'CLENDAX, vos morceaux, vos clips, vos idées.' },
  { slug: 'entraide', name: 'Entraide', ic: '🤝', desc: 'Questions, astuces, coups de main.' },
  { slug: 'projets', name: 'Projets & business', ic: '🚀', desc: 'Vos projets, vos entreprises, vos réussites.' },
  { slug: 'clipia', name: 'Clipia & Nova', ic: '🔮', desc: 'Tout sur Clipia et le navigateur Clipia Nova.' }
];
/* Modérateurs : clés publiques (hex) dont les signalements masquent un message pour tout le monde.
   Fab ajoute la sienne ici (affichée dans son profil : « Mon identifiant complet »). */
const MODERATEURS = (window.CLIPIA_MODERATEURS || []).concat(qs.getAll('mod'));
const SEUIL_SIGNALEMENTS = 3;               // 3 membres différents signalent → message masqué
const DANS_CLIPIA = window.parent !== window;
const MOTS_INTERDITS = /\b(pédo|pedo|viol(?:er|eur)?|nazi|terroris\w*|suicide-toi|crève)\b/i;
const EMOJIS = ['🦊', '🐼', '🦁', '🐺', '🐙', '🦄', '🐸', '🐯', '🦉', '🐬', '🎧', '🎸', '🚀', '⚡', '🔥', '🌙', '🌸', '💎', '👾', '🤖'];
const COLORS = ['#3b82f6', '#8b5cf6', '#d946ef', '#ec4899', '#f59e0b', '#10b981', '#06b6d4', '#ef4444'];
const enc = new TextEncoder();
const hex = (b) => K.bytesToHex(b);
const chanId = (slug) => hex(K.sha256(enc.encode('clipia-communaute/v1/' + slug)));
CHANNELS.forEach(c => c.id = chanId(c.slug));

let SK = null, PK = null, ME = null, pool = null;
let view = { type: 'chan', id: CHANNELS[0].id };
const store = { chan: {}, dm: {} };          // id -> [events]
const seen = new Set();
const profiles = {};                          // pk -> profil
const pendingProfiles = new Set();
const unread = {};
const lastSeenAt = JSON.parse(localStorage.getItem('cc.seen') || '{}');
const muted = new Set(JSON.parse(localStorage.getItem('cc.muted') || '[]'));
const masques = new Set(JSON.parse(localStorage.getItem('cc.masques') || '[]'));   // messages que JE ne veux plus voir
const signalements = {};                     // id du message -> Set(clés qui l'ont signalé)
const supprimes = new Set();                 // messages effacés par leur auteur (NIP-09)
const modMasque = (id) => { const r = signalements[id]; if (!r) return false; if ([...r].some(k => MODERATEURS.includes(k))) return true; return r.size >= SEUIL_SIGNALEMENTS; };
let emojiPick = EMOJIS[0];

function toast(t) { const e = $('#toast'); e.textContent = t; e.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => e.classList.remove('on'), 2800); }

/* ---------- Sphère animée (logo) ---------- */
(function orb() {
  const cv = $('#orb'), ctx = cv.getContext('2d'), N = 500, g = Math.PI * (3 - Math.sqrt(5)), pts = [];
  for (let i = 0; i < N; i++) { const y = 1 - i / (N - 1) * 2, r = Math.sqrt(1 - y * y); pts.push([Math.cos(g * i) * r, y, Math.sin(g * i) * r]); }
  let a = 0;
  (function f(t) {
    if ($('#login').classList.contains('hidden')) return;
    const d = devicePixelRatio || 1, W = cv.clientWidth * d, H = cv.clientHeight * d; if (cv.width !== W) { cv.width = W; cv.height = H; }
    ctx.clearRect(0, 0, W, H); a += .01; const R = W * .38 * (1 + Math.sin(t / 600) * .03), ca = Math.cos(a), sa = Math.sin(a);
    for (const [x0, y0, z0] of pts) { const x = x0 * ca - z0 * sa, z = x0 * sa + z0 * ca, dd = (z + 1.6) / 2.6; ctx.fillStyle = `hsla(${215 + (y0 + 1) * 45},90%,${55 + dd * 20}%,${.15 + dd * .85})`; ctx.beginPath(); ctx.arc(W / 2 + x * R, H / 2 + y0 * R, (.6 + dd * 1.6) * d, 0, 7); ctx.fill(); }
    requestAnimationFrame(f);
  })(0);
})();

/* ---------- Connexion ---------- */
let mode = 'create';
$('#emos').innerHTML = EMOJIS.map(e => `<button type="button" data-e="${e}" class="${e === emojiPick ? 'on' : ''}">${e}</button>`).join('');
$('#emos').onclick = e => { const b = e.target.closest('[data-e]'); if (!b) return; emojiPick = b.dataset.e; document.querySelectorAll('#emos button').forEach(x => x.classList.toggle('on', x === b)); };
function setMode(m) {
  mode = m; $('#tCreate').classList.toggle('on', m === 'create'); $('#tLogin').classList.toggle('on', m === 'login');
  $('#confBox').classList.toggle('hidden', m !== 'create'); $('#emoBox').classList.toggle('hidden', m !== 'create');
  $('#loginBtn').textContent = m === 'create' ? 'Créer mon compte' : 'Me connecter'; $('#lErr').textContent = '';
}
$('#tCreate').onclick = () => setMode('create'); $('#tLogin').onclick = () => setMode('login');
['#lName', '#lPass', '#lPass2'].forEach(s => $(s).addEventListener('keydown', e => { if (e.key === 'Enter') $('#loginBtn').click(); }));

async function deriveKey(name, pass) {
  const salt = enc.encode('clipia-communaute:v1:' + name.trim().toLowerCase());
  let k = await K.scryptAsync(enc.encode(pass), salt, { N: 2 ** 15, r: 8, p: 1, dkLen: 32 });
  for (let i = 0; i < 5; i++) { try { K.getPublicKey(k); return k; } catch { k = K.sha256(k); } }
  return k;
}
function age(dateIso) {
  const d = new Date(dateIso + 'T00:00:00'); if (isNaN(d)) return -1;
  const n = new Date(); let a = n.getFullYear() - d.getFullYear();
  if (n.getMonth() < d.getMonth() || (n.getMonth() === d.getMonth() && n.getDate() < d.getDate())) a--;
  return a;
}
window.__ageCommunaute = age;
$('#loginBtn').onclick = async () => {
  const name = $('#lName').value.trim(), pass = $('#lPass').value, err = $('#lErr');
  err.textContent = '';
  const nais = $('#lNais').value, a = age(nais);
  if (!nais || a < 0 || a > 120) return err.textContent = 'Indiquez votre date de naissance.';
  if (a < 18) { localStorage.setItem('cc.mineur', String(Date.now())); return err.textContent = 'Désolé : la communauté Clipia est réservée aux personnes de 18 ans et plus.'; }
  if (Date.now() - (+localStorage.getItem('cc.mineur') || 0) < 24 * 3600e3) return err.textContent = 'Une date de naissance de moins de 18 ans vient d\'être saisie sur cet appareil. Réessayez plus tard.';
  if (!$('#lCgu').checked) return err.textContent = 'Acceptez les conditions d\'utilisation et la charte pour continuer.';
  if (!$('#lPublic').checked) return err.textContent = 'Cochez la case sur les messages publics pour continuer.';
  if (!/^[\p{L}\p{N}_.\- ]{3,24}$/u.test(name)) return err.textContent = 'Pseudo : 3 à 24 caractères (lettres, chiffres, _ . -).';
  if (pass.length < 10) return err.textContent = 'Mot de passe : 10 caractères minimum.';
  if (mode === 'create' && pass !== $('#lPass2').value) return err.textContent = 'Les deux mots de passe ne sont pas identiques.';
  const btn = $('#loginBtn'); btn.disabled = true; btn.textContent = 'Sécurisation de votre compte…';
  try {
    const sk = await deriveKey(name, pass);
    startPool();
    const pk = K.getPublicKey(sk);
    btn.textContent = 'Recherche de votre compte…';
    const prof = await fetchProfile(pk, 4500);
    if (mode === 'login' && !prof) { err.textContent = 'Aucun compte trouvé avec ce pseudo et ce mot de passe. Vérifiez-les, ou créez votre compte.'; return; }
    SK = sk; PK = pk;
    if (prof) ME = prof;
    else { ME = { name, emoji: emojiPick, color: COLORS[Math.floor(Math.random() * COLORS.length)] }; await publishProfile(); }
    if (mode === 'create' && prof) toast('Ce compte existe déjà : vous êtes connecté.');
    localStorage.setItem('cc.sk', hex(SK));
    localStorage.setItem('cc.majeur', JSON.stringify({ oui: true, le: new Date().toISOString().slice(0, 10), cgu: 1 }));
    enterApp();
  } catch (e) { err.textContent = 'Erreur : ' + (e.message || e); }
  finally { btn.disabled = false; btn.textContent = mode === 'create' ? 'Créer mon compte' : 'Me connecter'; }
};
$('#logout').onclick = () => { if (!confirm('Se déconnecter de cet appareil ?')) return; localStorage.removeItem('cc.sk'); location.reload(); };

/* ---------- Réseau ---------- */
function startPool() {
  if (pool) return;
  pool = new K.SimplePool({ enablePing: true, enableReconnect: true });
  setInterval(netStatus, 3000);
}
function netStatus() {
  let n = 0; try { pool.listConnectionStatus().forEach(v => { if (v) n++; }); } catch {}
  $('#netDot').classList.toggle('ok', n > 0);
  $('#netTxt').textContent = n ? `Connecté en temps réel (${n} relais)` : 'Connexion au réseau…';
}
function parseProfile(ev) {
  try { const c = JSON.parse(ev.content); return { name: (c.display_name || c.name || 'Anonyme').slice(0, 30), emoji: c.clipia?.emoji || '👤', color: c.clipia?.color || '#4b5563', about: c.about || '', at: ev.created_at }; } catch { return null; }
}
function fetchProfile(pk, ms = 3000) {
  return new Promise(res => {
    let best = null; const sub = pool.subscribe(RELAYS, { kinds: [0], authors: [pk], limit: 2 }, {
      onevent(ev) { const p = parseProfile(ev); if (p && (!best || p.at > best.at)) best = p; },
      oneose() { if (best) { sub.close(); res(best); } }
    });
    setTimeout(() => { try { sub.close(); } catch {} res(best); }, ms);
  });
}
async function publishProfile() {
  const ev = K.finalizeEvent({ kind: 0, created_at: Math.floor(Date.now() / 1000), tags: [['t', 'clipia-communaute']], content: JSON.stringify({ name: ME.name, display_name: ME.name, about: 'Membre de Clipia Communauté', clipia: { emoji: ME.emoji, color: ME.color } }) }, SK);
  profiles[PK] = { ...ME, at: ev.created_at };
  await Promise.any(pool.publish(RELAYS, ev)).catch(() => toast('Profil enregistré localement, publication en attente du réseau'));
}
function wantProfile(pk) {
  if (profiles[pk] || pendingProfiles.has(pk)) return;
  pendingProfiles.add(pk); clearTimeout(wantProfile.t);
  wantProfile.t = setTimeout(() => {
    const list = [...pendingProfiles].filter(p => !profiles[p]); pendingProfiles.clear(); if (!list.length) return;
    const sub = pool.subscribe(RELAYS, { kinds: [0], authors: list }, {
      onevent(ev) { const p = parseProfile(ev); if (p && (!profiles[ev.pubkey] || p.at > profiles[ev.pubkey].at)) { profiles[ev.pubkey] = p; refresh(); } },
      oneose() { setTimeout(() => sub.close(), 500); }
    });
  }, 300);
}
const who = (pk) => profiles[pk] || { name: 'Membre ' + pk.slice(0, 4), emoji: '👤', color: '#374151' };
const tag = (pk) => '#' + pk.slice(-4);

/* ---------- Application ---------- */
function enterApp() {
  if (new URLSearchParams(location.search).get('retour') === 'clips') { location.href = 'clips.html'; return; }
  profiles[PK] = ME;
  $('#login').classList.add('hidden'); $('#app').classList.remove('hidden');
  $('#meAv').textContent = ME.emoji; $('#meAv').style.background = ME.color;
  $('#meName').textContent = ME.name; $('#meId').textContent = tag(PK) + ' · votre identifiant';
  const since = Math.floor(Date.now() / 1000) - 30 * 86400;
  pool.subscribe(RELAYS, { kinds: [42], '#e': CHANNELS.map(c => c.id), since, limit: 600 }, { onevent: onChan, oneose: () => { loaded.chan = true; refresh(); } });
  pool.subscribe(RELAYS, { kinds: [4], '#p': [PK], since: since - 60 * 86400, limit: 400 }, { onevent: onDm, oneose: () => { loaded.dm = true; refresh(); } });
  pool.subscribe(RELAYS, { kinds: [4], authors: [PK], since: since - 60 * 86400, limit: 400 }, { onevent: onDm });
  pool.subscribe(RELAYS, { kinds: [1984], '#t': ['clipia-communaute'], since, limit: 500 }, { onevent: onSignalement });
  pool.subscribe(RELAYS, { kinds: [5], '#t': ['clipia-communaute'], since, limit: 500 }, { onevent: onSuppression });
  if (DANS_CLIPIA) { $('#fermer').classList.remove('hidden'); $('#fermer2').classList.remove('hidden'); open('clipia', 'clipia'); } else open('chan', CHANNELS[0].id);
  netStatus();
}
const loaded = { chan: false, dm: false };
function onSignalement(ev) {
  if (!K.verifyEvent(ev)) return;
  ev.tags.filter(t => t[0] === 'e').forEach(t => { (signalements[t[1]] ||= new Set()).add(ev.pubkey); });
  refresh();
}
function onSuppression(ev) {
  if (!K.verifyEvent(ev)) return;
  ev.tags.filter(t => t[0] === 'e').forEach(t => {
    const id = t[1]; for (const l of Object.values(store.chan)) { const m = l.find(x => x.id === id); if (m && m.pubkey === ev.pubkey) supprimes.add(id); }
  });
  refresh();
}
function onChan(ev) {
  if (seen.has(ev.id) || !K.verifyEvent(ev)) return; seen.add(ev.id);
  const root = (ev.tags.find(t => t[0] === 'e') || [])[1]; if (!CHANNELS.some(c => c.id === root)) return;
  (store.chan[root] ||= []).push(ev); wantProfile(ev.pubkey);
  if (!(view.type === 'chan' && view.id === root) && ev.pubkey !== PK && ev.created_at > (lastSeenAt[root] || 0)) unread[root] = (unread[root] || 0) + 1;
  refresh();
}
async function onDm(ev) {
  if (seen.has(ev.id) || !K.verifyEvent(ev)) return; seen.add(ev.id);
  const other = ev.pubkey === PK ? (ev.tags.find(t => t[0] === 'p') || [])[1] : ev.pubkey; if (!other) return;
  let text; try { text = await K.nip04.decrypt(SK, other, ev.content); } catch { return; }
  ev._text = text; (store.dm[other] ||= []).push(ev); wantProfile(other);
  if (!(view.type === 'dm' && view.id === other) && ev.pubkey !== PK && ev.created_at > (lastSeenAt[other] || 0)) { unread[other] = (unread[other] || 0) + 1; notify(who(other).name, text); }
  refresh();
}
function notify(title, body) {
  if (document.hasFocus()) return;
  try { if (Notification.permission === 'granted') new Notification('💬 ' + title, { body: body.slice(0, 120), icon: 'icone.png' }); } catch {}
}

function open(type, id) {
  view = { type, id }; unread[id] = 0; lastSeenAt[id] = Math.floor(Date.now() / 1000); localStorage.setItem('cc.seen', JSON.stringify(lastSeenAt));
  $('#side').classList.remove('open');
  $('#composer').classList.remove('hidden');
  if (type === 'clipia') { $('#cTitle').textContent = '✨ Clipia'; $('#cSub').textContent = DANS_CLIPIA ? 'Ton assistante IA : cette conversation reste sur ton appareil' : 'Ouvre la communauté depuis l\'application Clipia pour lui parler'; $('#muteBtn').classList.add('hidden'); $('#txt').placeholder = 'Écrire à Clipia…'; }
  else if (type === 'chan') { const c = CHANNELS.find(x => x.id === id); $('#cTitle').textContent = c.ic + ' ' + c.name; $('#cSub').textContent = c.desc; $('#muteBtn').classList.add('hidden'); $('#txt').placeholder = 'Écrire dans ' + c.name + '…'; }
  else { const p = who(id); $('#cTitle').textContent = p.emoji + ' ' + p.name + ' ' + tag(id); $('#cSub').textContent = '🔒 Conversation privée chiffrée'; $('#muteBtn').classList.remove('hidden'); $('#txt').placeholder = 'Message privé à ' + p.name + '…'; }
  refresh(true);
  if (window.Notification && Notification.permission === 'default') Notification.requestPermission().catch(() => {});
}
let refreshT = null;
function refresh(scroll) { clearTimeout(refreshT); refreshT = setTimeout(() => render(scroll), 40); }
function render(forceScroll) {
  // salons
  $('#chans').innerHTML = CHANNELS.map(c => `<button class="item ${view.type === 'chan' && view.id === c.id ? 'on' : ''}" data-chan="${c.id}"><span>${c.ic}</span><span class="nm">${c.name}</span>${unread[c.id] ? `<span class="badge">${unread[c.id]}</span>` : ''}</button>`).join('');
  // conversations privées
  const dms = Object.entries(store.dm).filter(([pk]) => !muted.has(pk)).sort((a, b) => last(b[1]) - last(a[1]));
  $('#dms').innerHTML = dms.length ? dms.map(([pk]) => { const p = who(pk); return `<button class="item ${view.type === 'dm' && view.id === pk ? 'on' : ''}" data-dm="${pk}"><span class="av" style="background:${p.color}">${p.emoji}</span><span class="nm">${esc(p.name)}</span>${unread[pk] ? `<span class="badge">${unread[pk]}</span>` : ''}</button>`; }).join('') : '<p class="note" style="margin:.2rem .5rem">Touchez un membre pour lui écrire en privé.</p>';
  // membres actifs (auteurs récents)
  const recent = new Map();
  Object.values(store.chan).flat().forEach(ev => { if (ev.pubkey !== PK && !muted.has(ev.pubkey)) recent.set(ev.pubkey, Math.max(recent.get(ev.pubkey) || 0, ev.created_at)); });
  $('#members').innerHTML = [...recent.entries()].sort((a, b) => b[1] - a[1]).slice(0, 30).map(([pk, t]) => { const p = who(pk); const on = Date.now() / 1000 - t < 900; return `<button class="item" data-dm="${pk}"><span class="av" style="background:${p.color}">${p.emoji}</span><span class="nm">${esc(p.name)} <small style="color:#7d78b3">${tag(pk)}</small></span>${on ? '<span class="dot ok"></span>' : ''}</button>`; }).join('') || '<p class="note" style="margin:.2rem .5rem">Les membres apparaissent ici dès qu\'ils écrivent.</p>';
  document.querySelectorAll('[data-clipia]').forEach(b => b.classList.toggle('on', view.type === 'clipia'));
  // messages
  const box = $('#msgs'); const atBottom = box.scrollHeight - box.scrollTop - box.clientHeight < 80;
  if (view.type === 'clipia') {
    box.innerHTML = (clipiaFil.length ? '' : `<div class="empty">✨ Bonjour ${esc(ME ? ME.name : '')} ! Je suis Clipia. Pose-moi une question, ou demande-moi de t'aider à écrire un message pour la communauté.</div>`) +
      clipiaFil.map(m => `<div class="m ${m.moi ? 'mine' : ''}"><div class="av ${m.moi ? '' : 'cl-av'}" style="${m.moi ? 'background:' + ME.color : ''}">${m.moi ? ME.emoji : '✨'}</div><div class="b"><div class="h"><b>${m.moi ? esc(ME.name) : 'Clipia'}</b><small>${new Date(m.t).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}</small></div><div class="t">${m.attente ? '…' : linkify(esc(m.texte))}</div></div></div>`).join('');
    box.scrollTop = box.scrollHeight; return;
  }
  const list = (view.type === 'chan' ? store.chan[view.id] : store.dm[view.id]) || [];
  const evs = list.filter(e => !muted.has(e.pubkey)).sort((a, b) => a.created_at - b.created_at);
  let html = '', prevDay = '', prev = null;
  for (const ev of evs) {
    const d = new Date(ev.created_at * 1000), day = d.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
    if (day !== prevDay) { html += `<div class="day">${day}</div>`; prevDay = day; prev = null; }
    const p = who(ev.pubkey), cont = prev && prev.pubkey === ev.pubkey && ev.created_at - prev.created_at < 300;
    const cache = view.type === 'chan' && (supprimes.has(ev.id) || modMasque(ev.id) || masques.has(ev.id));
    const brut = view.type === 'dm' ? ev._text : ev.content;
    const text = cache ? (supprimes.has(ev.id) ? 'Message supprimé par son auteur.' : 'Message masqué (signalé).') : (MOTS_INTERDITS.test(brut) ? brut.replace(new RegExp(MOTS_INTERDITS.source, 'gi'), '•••') : brut);
    const act = view.type === 'chan' && !cache ? (ev.pubkey === PK ? `<button data-suppr="${ev.id}" title="Supprimer mon message">🗑</button>` : `<button data-signal="${ev.id}" data-auteur="${ev.pubkey}" title="Signaler ce message">⚑ Signaler</button><button data-bloque="${ev.pubkey}" title="Bloquer cette personne">🚫</button>`) : '';
    html += `<div class="m ${cont ? 'cont' : ''} ${ev.pubkey === PK ? 'mine' : ''} ${cache ? 'masque' : ''}"><div class="av" style="background:${p.color}" data-dm="${ev.pubkey}">${p.emoji}</div><div class="b"><div class="h"><b data-dm="${ev.pubkey}">${esc(p.name)}</b><small>${tag(ev.pubkey)} · ${d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}</small><span class="act">${act}</span></div><div class="t">${linkify(esc(text))}</div></div></div>`;
    prev = ev;
  }
  if (!evs.length) html = `<div class="empty">${(view.type === 'chan' ? loaded.chan : loaded.dm) ? (view.type === 'chan' ? 'Aucun message pour le moment.<br>Lancez la discussion ! 👋' : '🔒 Vos messages privés sont chiffrés : seuls vous et votre correspondant pouvez les lire.') : 'Chargement des messages…'}</div>`;
  box.innerHTML = html;
  if (forceScroll || atBottom) box.scrollTop = box.scrollHeight;
}
const last = (arr) => Math.max(0, ...arr.map(e => e.created_at));
const linkify = (s) => s.replace(/https?:\/\/[^\s<]+/g, u => `<a href="${u}" target="_blank" rel="noopener noreferrer" style="color:#93c5fd">${u}</a>`);

document.addEventListener('click', async e => {
  const doc = e.target.closest('a[href^="../docs/"]');
  if (doc && DANS_CLIPIA) { e.preventDefault(); window.parent.postMessage({ type: 'clipia-doc', page: doc.getAttribute('href').replace('../docs/', '').replace('.html', '') }, '*'); return; }
  const sg = e.target.closest('[data-signal]');
  if (sg) {
    const motif = prompt('Pourquoi signalez-vous ce message ? (ex. : harcèlement, haine, arnaque, contenu sexuel, mineur, autre)', 'autre'); if (motif === null) return;
    const ev = K.finalizeEvent({ kind: 1984, created_at: Math.floor(Date.now() / 1000), tags: [['e', sg.dataset.signal, 'other'], ['p', sg.dataset.auteur, 'other'], ['t', 'clipia-communaute']], content: String(motif).slice(0, 300) }, SK);
    masques.add(sg.dataset.signal); localStorage.setItem('cc.masques', JSON.stringify([...masques])); onSignalement(ev);
    try { await Promise.any(pool.publish(RELAYS, ev)); toast('Merci : message signalé et masqué pour vous.'); } catch { toast('Signalement enregistré sur cet appareil (réseau indisponible).'); }
    if (window.parent !== window) window.parent.postMessage({ type: 'clipia-signalement', id: sg.dataset.signal, motif: String(motif).slice(0, 300) }, '*');
    return;
  }
  const bl = e.target.closest('[data-bloque]');
  if (bl) { if (!confirm('Bloquer cette personne ? Vous ne verrez plus ses messages, sur cet appareil.')) return; muted.add(bl.dataset.bloque); localStorage.setItem('cc.muted', JSON.stringify([...muted])); toast('Personne bloquée.'); refresh(); return; }
  const su = e.target.closest('[data-suppr]');
  if (su) {
    if (!confirm('Supprimer ce message ? Il disparaît de Clipia ; les serveurs du réseau le retirent en général aussi, sans garantie.')) return;
    const ev = K.finalizeEvent({ kind: 5, created_at: Math.floor(Date.now() / 1000), tags: [['e', su.dataset.suppr], ['t', 'clipia-communaute']], content: 'supprimé par son auteur' }, SK);
    onSuppression(ev); try { await Promise.any(pool.publish(RELAYS, ev)); } catch {} return;
  }
  if (e.target.closest('[data-clipia]')) return open('clipia', 'clipia');
  const c = e.target.closest('[data-chan]'); if (c) return open('chan', c.dataset.chan);
  const d = e.target.closest('[data-dm]'); if (d && d.dataset.dm !== PK) return open('dm', d.dataset.dm);
});
$('#menuBtn').onclick = () => $('#side').classList.toggle('open');
$('#muteBtn').onclick = () => { if (view.type !== 'dm' || !confirm('Masquer cette personne ? Vous ne verrez plus ses messages sur cet appareil.')) return; muted.add(view.id); localStorage.setItem('cc.muted', JSON.stringify([...muted])); open('chan', CHANNELS[0].id); };
$('#emojiBtn').onclick = () => { const t = $('#txt'); const e = ['😀', '😂', '🔥', '❤️', '👍', '🙏', '🎵', '🚀', '✨', '😎'][Math.floor(Math.random() * 10)]; t.value += e; t.focus(); };
$('#txt').addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); $('#composer').requestSubmit(); } });
$('#txt').addEventListener('input', e => { e.target.style.height = 'auto'; e.target.style.height = Math.min(140, e.target.scrollHeight) + 'px'; });
$('#composer').onsubmit = async e => {
  e.preventDefault(); const t = $('#txt'), text = t.value.trim(); if (!text) return;
  t.value = ''; t.style.height = 'auto';
  if (view.type === 'clipia') { parlerAClipia(text); return; }
  if (view.type === 'chan' && MOTS_INTERDITS.test(text)) { t.value = text; return toast('Ce message contient des mots interdits par la charte.'); }
  let ev;
  if (view.type === 'chan') ev = K.finalizeEvent({ kind: 42, created_at: Math.floor(Date.now() / 1000), tags: [['e', view.id, RELAYS[0], 'root'], ['t', 'clipia-communaute']], content: text }, SK);
  else ev = K.finalizeEvent({ kind: 4, created_at: Math.floor(Date.now() / 1000), tags: [['p', view.id]], content: await K.nip04.encrypt(SK, view.id, text) }, SK);
  if (view.type === 'chan') onChan(ev); else { ev._text = text; seen.add(ev.id); (store.dm[view.id] ||= []).push(ev); refresh(true); }
  try { await Promise.any(pool.publish(RELAYS, ev)); } catch { toast('⚠ Message non envoyé : vérifiez votre connexion'); }
};

/* ---------- Clipia dans la communauté ---------- */
const clipiaFil = JSON.parse(localStorage.getItem('cc.clipia') || '[]').slice(-60);
const sauverClipia = () => localStorage.setItem('cc.clipia', JSON.stringify(clipiaFil.filter(m => !m.attente).slice(-60)));
function parlerAClipia(texte) {
  clipiaFil.push({ moi: true, texte, t: Date.now() });
  if (!DANS_CLIPIA) { clipiaFil.push({ texte: 'Je réponds seulement quand la communauté est ouverte depuis l\'application Clipia X10 Ultra.', t: Date.now() }); sauverClipia(); return refresh(true); }
  const id = Math.random().toString(36).slice(2), att = { texte: '', attente: true, t: Date.now(), id }; clipiaFil.push(att); refresh(true);
  window.parent.postMessage({ type: 'clipia-communaute-question', id, texte, historique: clipiaFil.filter(m => !m.attente).slice(-10).map(m => ({ role: m.moi ? 'user' : 'assistant', content: m.texte })) }, '*');
}
addEventListener('message', e => {
  const d = e.data || {}; if (d.type !== 'clipia-communaute-reponse') return;
  const m = clipiaFil.find(x => x.id === d.id); if (!m) return;
  m.attente = false; m.texte = String(d.texte || '…'); m.t = Date.now(); sauverClipia(); refresh(true);
});
$('#fermer').onclick = () => window.parent.postMessage({ type: 'clipia-communaute-fermer' }, '*');
$('#fermer2').onclick = () => window.parent.postMessage({ type: 'clipia-communaute-fermer' }, '*');
$('#supprCompte').onclick = async () => {
  if (!confirm('Supprimer votre compte ? Votre profil est effacé et une demande de suppression de vos messages est envoyée au réseau. Cette action ne peut pas être annulée.')) return;
  try {
    const mesIds = Object.values(store.chan).flat().filter(x => x.pubkey === PK).map(x => x.id);
    const evs = [K.finalizeEvent({ kind: 0, created_at: Math.floor(Date.now() / 1000), tags: [['t', 'clipia-communaute']], content: JSON.stringify({ name: 'Compte supprimé', deleted: true }) }, SK)];
    if (mesIds.length) evs.push(K.finalizeEvent({ kind: 5, created_at: Math.floor(Date.now() / 1000), tags: [...mesIds.map(i => ['e', i]), ['t', 'clipia-communaute']], content: 'compte supprimé' }, SK));
    for (const ev of evs) await Promise.any(pool.publish(RELAYS, ev)).catch(() => {});
  } catch {}
  ['cc.sk', 'cc.clipia', 'cc.seen', 'cc.majeur'].forEach(k => localStorage.removeItem(k)); toast('Compte supprimé.'); setTimeout(() => location.reload(), 900);
};
$('#meId').title = 'Mon identifiant complet : ' + (PK || '');
$('#meId').onclick = () => { if (PK) prompt('Votre identifiant complet (à donner à Fab pour devenir modérateur) :', PK); };

/* ---------- Session mémorisée ---------- */
(async function resume() {
  const s = localStorage.getItem('cc.sk'); if (!s) return;
  if (!localStorage.getItem('cc.majeur')) { localStorage.removeItem('cc.sk'); return; }
  try {
    SK = K.hexToBytes(s); PK = K.getPublicKey(SK); startPool();
    $('#login').classList.add('hidden');
    ME = await fetchProfile(PK, 4000) || { name: 'Moi', emoji: '👤', color: '#4b5563' };
    profiles[PK] = ME; enterApp();
  } catch { localStorage.removeItem('cc.sk'); $('#login').classList.remove('hidden'); }
})();
