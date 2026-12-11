/**
 * CLIPIA — Pipeline MUSIQUE → CLIP VIDÉO.
 *
 *  1. Analyse  : durée, BPM, énergie, détection des temps forts (ffmpeg)
 *  2. Paroles  : transcription horodatée mot à mot (Whisper / AssemblyAI / whisper.cpp)
 *  3. Scénario : un LLM découpe le morceau en scènes visuelles synchronisées
 *  4. Visuels  : génération des images/plans (Flux, SDXL, ComfyUI local…)
 *  5. Animation: image→vidéo (Luma, Runway, Kling) OU mouvement Ken Burns local
 *  6. Montage  : assemblage ffmpeg sur les temps forts + sous-titres karaoké
 *  7. Export   : 16:9 YouTube, 9:16 TikTok/Shorts/Reels, 1:1 Instagram
 *
 * Tout fonctionne hors ligne si vous utilisez Ollama + ComfyUI + whisper.cpp.
 */
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { MEDIA_DIR } from '../providers/media.js';
import { generateImage, generateVideo, pollVideo, transcribe } from '../providers/media.js';
import { chat } from '../providers/gateway.js';
import { store, uid } from '../lib/store.js';
import { env, ffmpegBin, ffprobeBin } from '../lib/env.js';

const FFMPEG = () => ffmpegBin();
import { sondeJson } from '../lib/sonde.js';
import { analyserRythme, bornesSurLeRythme, imagesParPlan } from '../sciences/tempo.js';
const FFPROBE = () => ffprobeBin();
const FPS = 30;

export function run(bin, args, { onLog } = {}) {
  return new Promise((resolve, reject) => {
    const ps = spawn(bin, args);
    let out = '', err = '';
    ps.stdout.on('data', d => { out += d; onLog?.(d.toString()); });
    ps.stderr.on('data', d => { err += d; onLog?.(d.toString()); });
    ps.on('error', e => reject(e.code === 'ENOENT'
      ? new Error(`L'outil « ${String(bin).replace(/\.exe$/i, '').split(/[\\/]/).pop()} » n'est pas installé sur cet ordinateur. Ouvre « Installation guidée » dans le menu : Clipia peut l'installer pour toi (ou place-le dans le dossier « outils » de Clipia).`)
      : e));
    ps.on('close', code => code === 0 ? resolve({ out, err }) : reject(new Error(`${bin} code ${code}\n${err.slice(-1500)}`)));
  });
}

export const RATIOS = {
  'youtube':   { w: 1920, h: 1080, label: '16:9 — YouTube' },
  'tiktok':    { w: 1080, h: 1920, label: '9:16 — TikTok / Shorts / Reels' },
  'instagram': { w: 1080, h: 1080, label: '1:1 — Instagram' },
  'cinema':    { w: 1920, h: 816,  label: '2.35:1 — cinéma' }
};

/**
 * ÉTAPE 1 — Analyse audio : durée, tempo précis, position des temps, attaques.
 *
 * L'ancienne version lisait `astats=reset=0.1` en croyant mesurer toutes les
 * 100 ms. Or `reset` compte des IMAGES : 0,1 tombait à zéro, le niveau restait
 * cumulé sur tout le morceau (et « -inf » au début n'était même pas lu). Aucun
 * pic n'était trouvé, le tempo retombait toujours sur 120, et les coupes
 * n'avaient aucun rapport avec la musique. On s'appuie désormais sur le module
 * de rythme (autocorrélation + affinage tempo/phase), déjà validé ailleurs.
 */
export async function analyzeAudio(audioPath) {
  const meta = sondeJson(audioPath);
  const audio = meta.streams?.find(s => s.codec_type === 'audio') || meta.streams?.[0] || {};
  let r = null;
  try { r = await analyserRythme(audioPath); } catch { /* ffmpeg absent ou fichier illisible : on garde la durée */ }
  const duration = parseFloat(meta.format?.duration || 0) || r?.duree || 0;

  return {
    duration,
    bpm: r?.bpm ? Math.round(r.bpm) : 120,       // valeur affichée / donnée au scénario
    bpmPrecis: r?.bpm || null,                   // null = aucun rythme net détecté
    phase: r?.phase || 0,                        // instant du premier temps (s)
    beats: r?.temps || [],                       // grille des temps (s)
    peaks: (r?.attaques || []).slice(0, 4000),   // attaques réelles (s)
    bitrate: meta.format?.bit_rate,
    channels: audio.channels,
    sampleRate: audio.sample_rate
  };
}

/** ÉTAPE 2 — Paroles horodatées. */
export async function extractLyrics(audioPath, { provider = 'openai-whisper', language = 'fr' } = {}) {
  if (provider === 'whispercpp') {
    const bin = env('WHISPERCPP_BIN', '');
    if (!bin) throw new Error('WHISPERCPP_BIN non défini');
    const outBase = path.join(MEDIA_DIR, uid('lyr'));
    await run(bin, ['-m', env('WHISPERCPP_MODEL','models/ggml-base.bin'), '-f', audioPath,
      '-l', language, '-oj', '-ml', '1', '-of', outBase]);
    const j = JSON.parse(fs.readFileSync(outBase + '.json', 'utf8'));
    const words = (j.transcription || []).map(s => ({
      word: s.text.trim(), start: s.offsets.from / 1000, end: s.offsets.to / 1000
    }));
    return { text: words.map(w => w.word).join(' '), words, provider };
  }
  return transcribe({ provider, filePath: audioPath, language, wordTimestamps: true });
}

/** ÉTAPE 3 — Scénario : le LLM découpe la musique en scènes. */
export async function storyboard({ analysis, lyrics, style, provider = 'ollama', model = 'llama3.3', sceneCount, secondesParPlan = 8, genre = 'clip' }) {
  const n = sceneCount || Math.max(3, Math.min(30, Math.round(analysis.duration / secondesParPlan)));
  const ROLES = {
    clip: 'directeur artistique de clips musicaux',
    lyric: 'concepteur de lyric videos',
    explicative: 'réalisateur de vidéos explicatives',
    audiogramme: 'monteur d\'extraits de podcast',
    pub: 'directeur de création publicitaire',
    narratif: 'réalisateur de courts métrages',
    formation: 'concepteur pédagogique vidéo',
    diaporama: 'monteur de diaporamas'
  };
  const system = `Tu es ${ROLES[genre] || ROLES.clip}. Tu produis UNIQUEMENT du JSON valide, sans texte autour.`;
  const prompt = `Découpe cette piste sonore en ${n} scènes visuelles.
Durée totale : ${analysis.duration.toFixed(1)} s. BPM : ${analysis.bpm}.
Style visuel demandé : ${style || 'cinématographique, contrasté, grain argentique'}.
${lyrics?.text ? `Transcription :\n${lyrics.text.slice(0, 3000)}` : 'Piste sans paroles : appuie-toi sur le rythme et l\'ambiance.'}

Réponds avec ce JSON exact :
{"title":"...","palette":["#hex","#hex","#hex"],"scenes":[
 {"index":1,"start":0,"end":8,"prompt":"description visuelle riche en anglais pour un générateur d'images",
  "camera":"zoom lent avant","mood":"tendu","transition":"cut"}]}
Les scènes doivent couvrir 0 à ${analysis.duration.toFixed(1)} s sans trou ni chevauchement.`;

  const r = await chat(provider, { model, system, messages: [{ role: 'user', content: prompt }], temperature: 0.9, maxTokens: 4000 });
  const m = r.text.match(/\{[\s\S]*\}/);
  if (!m) throw new Error('Le modèle n\'a pas renvoyé de JSON exploitable.');
  const sb = JSON.parse(m[0]);
  if (!Array.isArray(sb.scenes) || !sb.scenes.length) throw new Error('Le scénario ne contient aucune scène.');
  sb.scenes = calerScenes(sb.scenes, analysis);
  return sb;
}

/**
 * Cale les scènes sur la musique.
 *
 * Avant : les bornes du modèle étaient jetées et remplacées par un découpage
 * régulier (durée ÷ nombre de scènes) — les coupes tombaient n'importe où par
 * rapport aux temps. Maintenant : on garde les coupes proposées par le modèle
 * si elles sont cohérentes (croissantes, dans le morceau), sinon un découpage
 * régulier, puis chaque coupe est ramenée sur un début de mesure, et sur
 * l'attaque réelle la plus proche. Un plan trop court est fusionné au suivant.
 */
export function calerScenes(scenes, analysis) {
  const duree = analysis.duration;
  const n = scenes.length;
  const proposees = scenes.slice(1).map(s => Number(s.start));
  const coherentes = proposees.every((t, i) => Number.isFinite(t) && t > 0 && t < duree && (i === 0 || t > proposees[i - 1]));
  const bornes = bornesSurLeRythme({
    duree, n, cibles: coherentes ? proposees : null,
    temps: analysis.beats || [], attaques: analysis.peaks || [], bpm: analysis.bpmPrecis || null,
    planMin: Math.min(1.5, duree / n / 2)
  });
  // Moins de bornes que de scènes = des plans ont été fusionnés : on garde les premières.
  return bornes.slice(0, -1).map((start, i) => ({
    ...scenes[i], index: i + 1, start, end: bornes[i + 1]
  }));
}

/** ÉTAPE 4+5 — Visuels puis animation de chaque scène. */
export async function renderScenes(sb, { imageProvider = 'fal', imageModel, videoProvider = null, videoModel, ratio = 'youtube', onProgress } = {}) {
  const R = RATIOS[ratio] || RATIOS.youtube;
  const shots = [];
  for (const sc of sb.scenes) {
    onProgress?.({ step: 'image', scene: sc.index, total: sb.scenes.length });
    const full = `${sc.prompt}. ${sc.mood || ''}. ${sc.camera || ''}. cinematic, high detail, ${R.w}x${R.h}`;
    const imgs = await generateImage({ provider: imageProvider, model: imageModel, prompt: full, size: `${R.w}x${R.h}` });
    const img = imgs[0];
    let shot = { ...sc, image: img.url || img.file, duration: sc.end - sc.start };

    if (videoProvider) {
      onProgress?.({ step: 'animation', scene: sc.index, total: sb.scenes.length });
      const v = await generateVideo({ provider: videoProvider, model: videoModel, prompt: sc.prompt,
        imageUrl: img.url, duration: Math.min(10, Math.ceil(shot.duration)), ratio: ratio === 'tiktok' ? '9:16' : '16:9' });
      if (v.poll) {
        for (let i = 0; i < 100; i++) {
          await new Promise(r => setTimeout(r, 5000));
          const s = await pollVideo(v);
          if (s.url) { shot.video = s.url; break; }
          if (/fail|error/i.test(s.state)) break;
        }
      } else shot.video = v.url;
    }
    shots.push(shot);
  }
  return shots;
}

/** Télécharge une URL distante dans le dossier média. */
async function fetchTo(url, ext) {
  if (!/^https?:/.test(url)) return url; // déjà local
  const r = await fetch(url);
  const file = path.join(MEDIA_DIR, `${uid('dl')}.${ext}`);
  fs.writeFileSync(file, Buffer.from(await r.arrayBuffer()));
  return file;
}

/** ÉTAPE 6 — Sous-titres karaoké (.ass) mot à mot. */
export function buildKaraoke(words, { w, h, fontSize = 64, primary = '&H00FFFFFF', accent = '&H0000D7FF' }) {
  const head = `[Script Info]
ScriptType: v4.00+
PlayResX: ${w}
PlayResY: ${h}
WrapStyle: 2

[V4+ Styles]
Format: Name,Fontname,Fontsize,PrimaryColour,SecondaryColour,OutlineColour,BackColour,Bold,Italic,Underline,StrikeOut,ScaleX,ScaleY,Spacing,Angle,BorderStyle,Outline,Shadow,Alignment,MarginL,MarginR,MarginV,Encoding
Style: Clipia,Montserrat,${fontSize},${primary},${accent},&H00101010,&H88000000,-1,0,0,0,100,100,0,0,1,3.5,2,2,80,80,${Math.round(h*0.09)},1

[Events]
Format: Layer,Start,End,Style,Name,MarginL,MarginR,MarginV,Effect,Text
`;
  // En centièmes entiers : « 59,996 s » donnait « 0:00:60.00 », horodatage invalide.
  const ts = s => {
    const c = Math.max(0, Math.round(s * 100));
    const hh = Math.floor(c / 360000), mm = Math.floor((c % 360000) / 6000), ss = Math.floor((c % 6000) / 100), cc = c % 100;
    return `${hh}:${String(mm).padStart(2,'0')}:${String(ss).padStart(2,'0')}.${String(cc).padStart(2,'0')}`;
  };
  // Regroupement en lignes de 6 mots max / 3,5 s max
  const lines = []; let cur = [];
  for (const w2 of words) {
    cur.push(w2);
    const span = cur[cur.length-1].end - cur[0].start;
    if (cur.length >= 6 || span > 3.5) { lines.push(cur); cur = []; }
  }
  if (cur.length) lines.push(cur);

  const events = lines.map(line => {
    const start = line[0].start, end = line[line.length - 1].end + 0.15;
    /**
     * Chaque \k doit couvrir le mot ET le silence qui le suit jusqu'au mot
     * suivant. Avant, seule la durée du mot comptait : à chaque pause, la
     * surbrillance prenait de l'avance sur la voix, et l'écart s'accumulait
     * jusqu'à la fin de la ligne. On calcule donc depuis les instants absolus,
     * en centièmes arrondis une seule fois : aucune dérive possible.
     */
    const c0 = Math.round(start * 100);
    let pos = c0;
    const txt = line.map((wd, i) => {
      const fin = i < line.length - 1 ? line[i + 1].start : wd.end;
      const cible = Math.max(pos + 1, Math.round(fin * 100));
      const cs = cible - pos; pos = cible;
      return `{\\k${cs}}${wd.word.replace(/[{}\\]/g, '')} `;
    }).join('');
    return `Dialogue: 0,${ts(start)},${ts(end)},Clipia,,0,0,0,,{\\fad(120,120)}${txt.trim()}`;
  });
  return head + events.join('\n') + '\n';
}

/** ÉTAPE 7 — Montage final ffmpeg. */
export async function assemble({ audioPath, shots, analysis, lyrics, ratio = 'youtube', outName,
  karaoke = true, kenBurns = true, onLog } = {}) {
  const R = RATIOS[ratio] || RATIOS.youtube;
  const work = path.join(MEDIA_DIR, uid('clip'));
  fs.mkdirSync(work, { recursive: true });

  /**
   * 1) Chaque plan devient un segment d'un nombre EXACT d'images.
   *
   * Les durées en images viennent des bornes absolues des scènes (voir
   * imagesParPlan) : la coupe n°k tombe à l'image près sur son instant, quel
   * que soit le nombre de plans avant elle. Avant, chaque plan était arrondi
   * de son côté (« -t 7.83 ») et les erreurs s'additionnaient.
   *
   * Un clip animé plus COURT que sa scène (le fournisseur rend 5 s pour une
   * scène de 8 s, cas courant) faisait remonter tout le reste du montage de
   * 3 s : toutes les coupes suivantes tombaient en avance sur la musique. On
   * prolonge donc la dernière image (tpad) jusqu'au compte exact.
   */
  const bornes = [0];
  for (const s of shots) bornes.push(bornes[bornes.length - 1] + Math.max(0.5, s.end != null && s.start != null ? s.end - s.start : s.duration));
  // Si les scènes portent leurs instants absolus, on les utilise tels quels.
  if (shots.every(s => Number.isFinite(s.start) && Number.isFinite(s.end))) {
    bornes.length = 0; bornes.push(shots[0].start, ...shots.map(s => s.end));
  }
  const images = imagesParPlan(bornes, FPS);
  const segs = [];
  for (let i = 0; i < shots.length; i++) {
    const s = shots[i];
    const seg = path.join(work, `seg${String(i).padStart(3,'0')}.mp4`);
    const n = images[i], d = n / FPS;
    const commun = ['-frames:v', String(n), '-r', String(FPS), '-c:v','libx264','-pix_fmt','yuv420p',
      '-video_track_timescale', String(FPS * 512), '-an', seg];
    if (s.video) {
      const src = await fetchTo(s.video, 'mp4');
      await run(FFMPEG(), ['-y','-i',src,
        '-vf',`scale=${R.w}:${R.h}:force_original_aspect_ratio=increase,crop=${R.w}:${R.h},fps=${FPS},` +
              `tpad=stop_mode=clone:stop_duration=${(d + 1).toFixed(3)},setsar=1`,
        ...commun], { onLog });
    } else {
      const src = await fetchTo(s.image, 'png');
      // Ken Burns : zoom/panoramique lent pour donner vie à une image fixe
      const zp = kenBurns
        ? `zoompan=z='min(zoom+0.0012,1.25)':d=${n}:x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':s=${R.w}x${R.h}:fps=${FPS}`
        : `scale=${R.w}:${R.h}`;
      await run(FFMPEG(), ['-y','-loop','1','-framerate',String(FPS),'-i',src,
        '-vf',`scale=${R.w*2}:-2,${zp},format=yuv420p,setsar=1`,
        ...commun], { onLog });
    }
    segs.push(seg);
  }
  const dureeAudio = analysis?.duration || (bornes[bornes.length - 1] - bornes[0]);

  // 2) Concaténation
  const listFile = path.join(work, 'list.txt');
  fs.writeFileSync(listFile, segs.map(s => `file '${s}'`).join('\n'));
  const silent = path.join(work, 'video.mp4');
  await run(FFMPEG(), ['-y','-f','concat','-safe','0','-i',listFile,'-c','copy',silent], { onLog });

  // 3) Sous-titres karaoké
  let vfilter = [];
  if (karaoke && lyrics?.words?.length) {
    const ass = path.join(work, 'lyrics.ass');
    fs.writeFileSync(ass, buildKaraoke(lyrics.words, { w: R.w, h: R.h, fontSize: ratio === 'tiktok' ? 72 : 56 }));
    vfilter.push(`subtitles='${ass.replace(/'/g, "\\'")}'`);
  }
  // Léger étalonnage + vignettage pour un rendu "clip"
  vfilter.push('eq=contrast=1.08:saturation=1.12', 'vignette=PI/5');
  // Filet de sécurité : si l'image finit avant le son, on tient la dernière image.
  vfilter.push('tpad=stop_mode=clone:stop_duration=2');

  /**
   * Durée finale = durée du SON, pas « -shortest ». Avec -shortest, une vidéo
   * un peu courte coupait la fin du morceau, et une piste plus longue que la
   * vidéo était tronquée sans prévenir. On cale sur la musique, à l'image près.
   */
  const out = path.join(MEDIA_DIR, `${outName || uid('final')}.mp4`);
  await run(FFMPEG(), ['-y','-i',silent,'-i',audioPath,
    '-map','0:v:0','-map','1:a:0',
    '-vf', vfilter.join(','),
    '-t', dureeAudio.toFixed(3),
    '-c:v','libx264','-preset','medium','-crf','20','-pix_fmt','yuv420p','-r',String(FPS),
    '-c:a','aac','-b:a','192k','-movflags','+faststart', out], { onLog });

  fs.rmSync(work, { recursive: true, force: true });
  const stat = fs.statSync(out);
  return store.insert('assets', {
    file: out, ext: 'mp4', bytes: stat.size, kind: 'video',
    url: `/media/${path.basename(out)}`, ratio, duration: analysis?.duration, scenes: shots.length
  });
}

/** Orchestration complète. */
export async function musicToClip(opts) {
  const { audioPath, style, ratio = 'youtube', genre = 'clip', secondesParPlan = 8,
    llm = { provider: 'ollama', model: 'llama3.3' },
    imageProvider = 'fal', imageModel, videoProvider = null, videoModel,
    lyricsProvider = 'openai-whisper', language = 'fr', withLyrics = true, onProgress } = opts;

  onProgress?.({ step: 'analyse', pct: 5 });
  const analysis = await analyzeAudio(audioPath);

  let lyrics = null;
  if (withLyrics) {
    onProgress?.({ step: 'paroles', pct: 15 });
    try { lyrics = await extractLyrics(audioPath, { provider: lyricsProvider, language }); }
    catch (e) { onProgress?.({ step: 'paroles', warn: e.message }); }
  }

  onProgress?.({ step: 'scénario', pct: 30 });
  const sb = await storyboard({ analysis, lyrics, style, genre, secondesParPlan, provider: llm.provider, model: llm.model });

  onProgress?.({ step: 'visuels', pct: 40 });
  const shots = await renderScenes(sb, { imageProvider, imageModel, videoProvider, videoModel, ratio,
    onProgress: p => onProgress?.({ ...p, pct: 40 + Math.round(40 * p.scene / p.total) }) });

  onProgress?.({ step: 'montage', pct: 85 });
  const asset = await assemble({ audioPath, shots, analysis, lyrics, ratio, karaoke: withLyrics });

  onProgress?.({ step: 'terminé', pct: 100 });
  return { asset, analysis, storyboard: sb, shots, lyrics };
}
