#!/usr/bin/env node
/** CLIPIA — auto-test sans dépendance : syntaxe, garde-fous d'évolution, démarrage du serveur. */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { cheminAutorise, extraireJson, appliquerPlan } from './evolution.mjs';

const racine = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
let ok = 0; const t = (nom, f) => { f(); ok++; console.log('  ✓ ' + nom); };

// 1. Syntaxe de tous les JS
const js = [];
(function marche(d) { for (const e of fs.readdirSync(d, { withFileTypes: true })) {
  if (['node_modules', 'data', 'dist', '.git', 'android', 'desktop'].includes(e.name)) continue;
  const p = path.join(d, e.name); e.isDirectory() ? marche(p) : /\.(js|mjs)$/.test(e.name) && js.push(p); } })(racine);
t(`syntaxe de ${js.length} fichiers`, () => { for (const f of js) { const r = spawnSync(process.execPath, ['--check', f]); assert.equal(r.status, 0, f + '\n' + r.stderr); } });

// 2. Garde-fous de l'agent d'évolution
t('chemins interdits refusés', () => {
  for (const p of ['../x', '/etc/passwd', '.github/workflows/x.yml', 'package.json', '.env', 'server/../.env', 'data/x', 'scripts/evolution.mjs', 'server/', 'a\\b', ''])
    assert.equal(cheminAutorise(p), false, p);
});
t('chemins autorisés acceptés', () => { for (const p of ['server/noyau/x.js', 'web/app.js', 'docs/a.md', 'README.md']) assert.equal(cheminAutorise(p), true, p); });
t('extraction JSON', () => { assert.deepEqual(extraireJson('```json\n{"a":1}\n```'), { a: 1 }); assert.equal(extraireJson('rien'), null); });
t('plan appliqué / ambigu refusé', () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'evo-')); fs.mkdirSync(path.join(d, 'web'));
  fs.writeFileSync(path.join(d, 'web/a.js'), 'x=1;y=1;');
  assert.throws(() => appliquerPlan({ edits: [{ chemin: 'web/a.js', ancien: '1', nouveau: '2' }] }, d), /ambigu/);
  assert.throws(() => appliquerPlan({ fichiers: [{ chemin: '.github/workflows/p.yml', contenu: 'x' }] }, d), /refusé/);
  appliquerPlan({ edits: [{ chemin: 'web/a.js', ancien: 'x=1', nouveau: 'x=2' }], fichiers: [{ chemin: 'web/b.js', contenu: 'ok' }] }, d);
  assert.equal(fs.readFileSync(path.join(d, 'web/a.js'), 'utf8'), 'x=2;y=1;');
  fs.rmSync(d, { recursive: true });
});

// 3. Le serveur démarre et répond ; Clipia est gratuite (aucun 402), l'option développeur est inactive par défaut
async function lancer(env) {
  const port = 4700 + Math.floor(Math.random() * 200);
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'clipia-data-'));
  const srv = spawn(process.execPath, ['server/index.js'], { cwd: racine, env: { ...process.env, PORT: String(port), CLIPIA_DATA_DIR: dataDir, ...env }, stdio: 'ignore' });
  let statut = 0, licence = null, agents = null;
  for (let i = 0; i < 40 && !statut; i++) {
    await new Promise(r => setTimeout(r, 250));
    try { const r = await fetch(`http://127.0.0.1:${port}/api/etat`); statut = r.status; licence = await (await fetch(`http://127.0.0.1:${port}/api/licence/etat`)).json(); agents = await (await fetch(`http://127.0.0.1:${port}/api/agents/activite`)).json(); } catch {}
  }
  srv.kill();
  await new Promise(r => { srv.once('exit', r); setTimeout(r, 1500); });
  try { fs.rmSync(dataDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch {}
  return { statut, licence, agents };
}
const avec = await lancer({ CLIPIA_TEST_SANS_LICENCE: '1' });
t('le serveur répond sur /api/etat', () => assert.equal(avec.statut, 200, 'serveur injoignable'));
const sans = await lancer({ CLIPIA_TEST_SANS_LICENCE: '' });
t('gratuite : l\'API répond sans licence (pas de 402) et l\'option développeur est inactive', () => { assert.equal(sans.statut, 200); assert.equal(sans.licence?.active, true); assert.equal(sans.licence?.dev, false); });
t('tableau de bord : /api/agents/activite liste les agents', () => { assert.ok(Array.isArray(avec.agents?.agents)); assert.ok(avec.agents.agents.some(a => a.id === 'travaux')); });
const act = await import(new URL('../server/noyau/activite.js', import.meta.url));
t('activité : les secrets sont masqués et les étapes suivies', () => {
  act._reinitialiser();
  const suivi = act.suivre('developpeur', 'essai');
  suivi({ type: 'outil', outil: 'executer', parametres: { commande: 'ls', api_key: 'gsk_abcdefghijklmnop1234' } });
  suivi.terminer('ok');
  const i = act.instantane();
  assert.equal(i.evenements.length, 3);
  assert.ok(!JSON.stringify(i).includes('gsk_abcdefghijklmnop1234'));
  assert.equal(i.agents.find(a => a.id === 'developpeur').statut, 'repos');
});
const { verifier } = await import(new URL('../server/noyau/licence.js', import.meta.url));
t('un faux code de licence est rejeté', () => { assert.equal(verifier('CLIPX-AAAAA-BBBBB-CCCCC', 'a@b.fr').ok, false); assert.equal(verifier('n\'importe quoi'.repeat(12), 'a@b.fr').ok, false); });

// 4. Synchronisation audio/vidéo des clips (calcul pur, sans ffmpeg)
const tempo = await import(new URL('../server/sciences/tempo.js', import.meta.url));
t('rythme : tempo précis au centième et phase du premier temps', () => {
  const sr = tempo.SR, bpm = 117.4, phase = 0.37, duree = 60, per = 60 / bpm;
  const s = new Float32Array(sr * duree);
  for (let i = 0; i < s.length; i++) {
    const x = i / sr - phase, dt = x - Math.floor(x / per) * per;
    s[i] = (x >= 0 && dt < 0.03 ? Math.sin(2 * Math.PI * 1000 * i / sr) : 0) + 0.02 * (Math.random() - 0.5);
  }
  const { net, parSeconde } = tempo.enveloppeAttaques(s);
  const r = tempo.estimerTempo(net, parSeconde);
  assert.ok(r && Math.abs(r.bpm - bpm) < 0.15, 'tempo ' + r?.bpm);
  assert.ok(Math.abs(r.phase - phase) < 0.02, 'phase ' + r?.phase);
});
t('rythme : coupes sur les débuts de mesure, durées en images sans dérive', () => {
  const temps = tempo.grilleDesTemps({ bpm: 120, phase: 0.37, duree: 30 });
  const b = tempo.bornesSurLeRythme({ duree: 30, n: 6, temps, bpm: 120 });
  assert.equal(b[0], 0); assert.equal(b[b.length - 1], 30);
  for (const x of b.slice(1, -1)) assert.ok(Math.abs(((x - 0.37) / 2) - Math.round((x - 0.37) / 2)) < 1e-6, 'coupe hors mesure ' + x);
  const im = tempo.imagesParPlan([0, 7.83, 15.66, 23.49, 31.33], 30);
  assert.equal(im.reduce((x, y) => x + y, 0), Math.round(31.33 * 30));
});
const m2c = await import(new URL('../server/pipelines/music-to-clip.js', import.meta.url));
t('karaoké : la surbrillance inclut les pauses et reste calée sur la voix', () => {
  const words = [{ word: 'un', start: 1.0, end: 1.2 }, { word: 'deux', start: 2.0, end: 2.3 }, { word: 'trois', start: 3.5, end: 3.9 }];
  const ass = m2c.buildKaraoke(words, { w: 1920, h: 1080 });
  const ks = [...ass.matchAll(/\\k(\d+)/g)].map(m => +m[1]);
  assert.deepEqual(ks, [100, 150, 40]);              // 1,0→2,0 · 2,0→3,5 · 3,5→3,9
  assert.ok(ass.includes('Dialogue: 0,0:00:01.00,0:00:04.05'));
  assert.ok(!/:60\.00/.test(m2c.buildKaraoke([{ word: 'x', start: 59.996, end: 60.2 }], { w: 10, h: 10 })));
});
t('scénario : les scènes couvrent tout le morceau et coupent sur les mesures', () => {
  const beats = tempo.grilleDesTemps({ bpm: 100, phase: 0.2, duree: 90 });
  const sc = m2c.calerScenes(Array.from({ length: 9 }, (_, i) => ({ start: i * 10, prompt: 'p' + i })),
    { duration: 90, beats, peaks: [], bpmPrecis: 100 });
  assert.equal(sc[0].start, 0); assert.equal(sc[sc.length - 1].end, 90);
  for (let i = 1; i < sc.length; i++) assert.equal(sc[i].start, sc[i - 1].end);
  for (const s of sc.slice(1)) assert.ok(Math.abs(((s.start - 0.2) / 2.4) - Math.round((s.start - 0.2) / 2.4)) < 1e-3, 'coupe ' + s.start);
});

console.log(`\n${ok} vérifications réussies`);
