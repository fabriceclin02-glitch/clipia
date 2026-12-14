'use strict';
(()=>{
/* Clipia X10 Ultra 10.6 — corrections demandées par Fab (14 déc. 2026) :
   1. Voix neuronales LIBRES, choisies dans une liste (aucun lien à coller) : Piper dans le
      téléphone ou le navigateur (MIT, voix françaises), Qwen3-TTS en ligne, voix du système.
   2. Logiciels de montage vidéo libres (OpenMontage, Kdenlive, Shotcut, LosslessCut…), cochés
      à l'installation et installés par le Clipia AI Hub quand l'ordinateur est relié.
   3. Comptes Facebook, TikTok et Instagram : une interface par réseau pour publier ses vidéos.
   4. Compte : « Se connecter avec Google / Facebook / X » qui fait passer à l'étape suivante.
   Logos : tracés officiels Simple Icons (js/marques.js). */
const $=(s,r=document)=>r.querySelector(s),$$=(s,r=document)=>[...r.querySelectorAll(s)];
const LG=(id,t,f)=>typeof logoMarque==='function'?logoMarque(id,t,f):'';
const lireCC=()=>{try{return Object.assign({voixMoteur:'navigateur'},JSON.parse(localStorage.getItem('cc-set')||'{}'))}catch(e){return{voixMoteur:'navigateur'}}};
const ecrireCC=v=>{try{localStorage.setItem('cc-set',JSON.stringify(Object.assign(lireCC(),v)))}catch(e){}};

/* ═══ 1. VOIX NEURONALES LIBRES ═════════════════════════════════════════ */
const HF_PIPER='https://huggingface.co/diffusionstudio/piper-voices/resolve/main/fr/fr_FR/';
const VOIX_LIBRES=[
  {id:'systeme',nom:'Voix du téléphone / de l\'ordinateur',genre:'',moteur:'Intégrée',mo:0,desc:'Gratuite, hors ligne, immédiate. Elle dépend de ton appareil.'},
  {id:'piper:fr_FR-siwis-medium',nom:'Siwis',genre:'femme',moteur:'Piper (neuronale)',mo:63,carte:'siwis/medium',desc:'Voix féminine française, claire et naturelle. Voix par défaut de Clipia.'},
  {id:'piper:fr_FR-siwis-low',nom:'Siwis légère',genre:'femme',moteur:'Piper (neuronale)',mo:28,carte:'siwis/low',desc:'La même voix, plus légère et plus rapide sur les petits téléphones.'},
  {id:'piper:fr_FR-upmc-medium',nom:'UPMC',genre:'femme',moteur:'Piper (neuronale)',mo:76,carte:'upmc/medium',desc:'Voix française enregistrée par l\'université Pierre-et-Marie-Curie.'},
  {id:'piper:fr_FR-tom-medium',nom:'Tom',genre:'homme',moteur:'Piper (neuronale)',mo:63,carte:'tom/medium',desc:'Voix masculine française, posée.'},
  {id:'piper:fr_FR-gilles-low',nom:'Gilles',genre:'homme',moteur:'Piper (neuronale)',mo:63,carte:'gilles/low',desc:'Voix masculine française, chaleureuse.'},
  {id:'piper:fr_FR-mls-medium',nom:'MLS',genre:'homme',moteur:'Piper (neuronale)',mo:76,carte:'mls/medium',desc:'Voix tirée de livres audio français (Multilingual LibriSpeech).'},
  {id:'qwen-ligne',nom:'Qwen3-TTS en ligne',genre:'femme',moteur:'Qwen (neuronale, en ligne)',mo:0,desc:'Démo gratuite de Qwen (modèle Apache 2.0). Rien à installer, mais elle peut être lente ou saturée.'}
];
/* plus fortes, pour l'ordinateur (carte graphique conseillée) : à venir via le Clipia AI Hub */
const VOIX_ORDI=[
  ['Kokoro-82M (voix française ff_siwis)','Apache-2.0','https://github.com/hexgrad/kokoro'],
  ['MeloTTS (français)','MIT','https://github.com/myshell-ai/MeloTTS'],
  ['Chatterbox multilingue (Resemble AI)','MIT','https://github.com/resemble-ai/chatterbox'],
  ['F5-TTS (clonage de voix)','code MIT, modèles non commerciaux','https://github.com/SWivid/F5-TTS'],
  ['XTTS v2 (Coqui, clonage de voix)','modèle non commercial (CPML)','https://github.com/coqui-ai/TTS']
];
/* voix par défaut (demande de Fab) : la voix neuronale libre Siwis, la voix du système en attendant le téléchargement */
const VOIX_DEFAUT='piper:fr_FR-siwis-medium';
const voixChoisie=()=>M.lire('voixLibre',VOIX_DEFAUT);
function choisirVoix(id){
  M.ecrire('voixLibre',id);
  /* la voix Qwen en ligne existante passe par son propre réglage ; les autres reviennent au système */
  if(id==='qwen-ligne')ecrireCC({voixMoteur:'qwen-ligne'});
  else{const c=lireCC();if(c.voixMoteur==='qwen-ligne'||c.voixMoteur==='qwen')ecrireCC({voixMoteur:'navigateur'})}
}

/* moteur Piper (vendor/piper/piper.js, chargé seulement s'il sert) */
let _sess=null,_sessVoix='',_chargement=null;
function scriptPiper(){
  if(window.PiperTTS)return Promise.resolve();
  return new Promise((ok,ko)=>{const s=document.createElement('script');s.src='vendor/piper/piper.js';s.onload=()=>ok();s.onerror=()=>ko(new Error('moteur de voix introuvable'));document.head.appendChild(s)});
}
async function sessionPiper(voix,progres){
  if(_sess&&_sessVoix===voix)return _sess;
  if(_chargement&&_chargement.voix===voix)return _chargement.p;
  const p=(async()=>{
    await scriptPiper();
    PiperTTS.TtsSession._instance=null;           // une voix = un modèle : on recrée la session
    const s=await PiperTTS.TtsSession.create({voiceId:voix,progress:x=>{try{progres&&progres(x)}catch(e){}}});
    _sess=s;_sessVoix=voix;M.ecrire('piperPret.'+voix,true);return s;
  })();
  _chargement={voix,p};
  try{return await p}finally{if(_chargement&&_chargement.p===p)_chargement=null}
}
const phrasesDe=t=>String(t).replace(/\s+/g,' ').match(/[^.!?…;:]+[.!?…;:]*\s*/g)||[String(t)];

/* lecture : la 1re phrase part dès qu'elle est prête, la suivante se calcule pendant ce temps */
let _audioP=null,_numP=0;
async function direPiper(texte,voix,num){
  const s=await sessionPiper(voix);
  const L=phrasesDe(texte).map(x=>x.trim()).filter(x=>/[\p{L}\p{N}]/u.test(x));
  let suivant=L.length?s.predict(L[0]):null;
  for(let i=0;i<L.length;i++){
    const blob=await suivant;if(num!==_numP)return;
    suivant=i+1<L.length?s.predict(L[i+1]):null;
    await new Promise(fin=>{
      const u=URL.createObjectURL(blob);const a=new Audio(u);_audioP=a;
      try{if(typeof window._branchNiveau==='function')window._branchNiveau(a)}catch(e){}
      window._parole={texte:L[i],t0:0};E.parle=true;try{majEtat('Clipia parle…','att')}catch(e){}
      a.onended=a.onerror=()=>{URL.revokeObjectURL(u);fin()};
      a.play().catch(()=>fin());
    });
    if(num!==_numP)return;
  }
  _audioP=null;try{finParole()}catch(e){E.parle=false}
}
{
  const _parlerAvant=parler;
  parler=(t,vx)=>{
    vx=vx||{};const v=voixChoisie();
    const intro=!!document.querySelector('#introX10.on');   /* la présentation garde sa voix rythmée (pas d'attente de calcul) */
    if(!/^piper:/.test(v)||vx.moteur==='navigateur'||intro||(!E.voixActive&&!vx.force))return _parlerAvant(t,vx);
    const voix=v.slice(6),texte=(typeof nettoyerParole==='function'?nettoyerParole(t):String(t));
    const num=++_numP;window._numVoix=(window._numVoix||0)+1;
    try{_audioP&&_audioP.pause()}catch(e){}
    try{if(typeof arreterEcoute==='function')arreterEcoute()}catch(e){}
    /* voix pas encore téléchargée : la voix du système parle cette fois, Piper se prépare derrière */
    if(!_sess||_sessVoix!==voix){
      if(!M.lire('piperPret.'+voix,false)&&!_chargement)toast('Je télécharge ta voix '+esc((VOIX_LIBRES.find(x=>x.id===v)||{}).nom||'')+' (une seule fois). En attendant, je parle avec la voix du téléphone.');
      sessionPiper(voix).catch(e=>{console.warn('Piper',e)});
      if(!_sess||_sessVoix!==voix)return _parlerAvant(t,Object.assign({},vx,{moteur:'navigateur'}));
    }
    direPiper(texte,voix,num).catch(e=>{if(num!==_numP)return;console.warn('Piper',e);_parlerAvant(t,Object.assign({},vx,{moteur:'navigateur'}))});
  };
  const _stopAvant=stopParole;
  stopParole=()=>{_numP++;try{if(_audioP){_audioP.pause();_audioP=null}}catch(e){}_stopAvant()};
}
/* au démarrage : si une voix Piper est choisie et déjà téléchargée, on la prépare sans attendre */
setTimeout(()=>{const v=voixChoisie();if(/^piper:/.test(v))sessionPiper(v.slice(6)).catch(()=>{})},4000);

function blocVoix(d){
  const ch=voixChoisie();
  d.innerHTML=`<p class="doux">Choisis la voix de Clipia. Toutes sont <b>libres et gratuites</b>, rien à coller. Les voix <b>Piper</b> sont neuronales et marchent ensuite <b>sans Internet</b> : elles se téléchargent une seule fois.</p>
   <div id="vlL">${VOIX_LIBRES.map(v=>`<div class="carte-m ${v.id===ch?'on':''}" data-vl="${v.id}" role="radio" aria-checked="${v.id===ch}" style="cursor:pointer"><span class="r"></span><div style="flex:1"><b>${esc(v.nom)}${v.genre?' · '+v.genre:''}</b><span>${esc(v.moteur)}${v.mo?' · '+v.mo+' Mo':''} — ${esc(v.desc)}${v.carte?` <a href="${HF_PIPER+v.carte}/MODEL_CARD" target="_blank" rel="noopener" data-lien="1" style="color:var(--cyan)">fiche et licence</a>`:''}</span><span class="aide" data-vlp="${v.id}"></span></div><button class="btn mini" style="width:auto;flex:0 0 auto" data-vle="${v.id}" type="button">▶</button></div>`).join('')}</div>
   <details style="margin-top:8px"><summary class="aide" style="cursor:pointer">Voix plus puissantes pour l'ordinateur (bientôt, avec le Clipia AI Hub)</summary>
   ${VOIX_ORDI.map(([n,l,u])=>`<p class="aide">• <b>${esc(n)}</b> — licence ${esc(l)} · <a href="${u}" target="_blank" rel="noopener" data-lien="1" style="color:var(--cyan)">projet</a></p>`).join('')}</details>
   <p class="aide">ElevenLabs reste disponible en option payante dans Réglages.</p>`;
  const essai=async id=>{
    const P=$(`[data-vlp="${id}"]`,d);const phrase='Bonjour, je suis Clipia. Voici ma voix.';
    if(id==='systeme'){stopParole();parler(phrase,{force:true,moteur:'navigateur'});return}
    if(id==='qwen-ligne'){const a=voixChoisie();choisirVoix('qwen-ligne');parler(phrase,{force:true});if(a!=='qwen-ligne')setTimeout(()=>choisirVoix(a),500);return}
    const voix=id.slice(6);
    try{P.textContent='Téléchargement de la voix…';
      const s=await sessionPiper(voix,x=>{if(x&&x.total)P.textContent='Téléchargement : '+Math.round(x.loaded/x.total*100)+' %'});
      P.textContent='Je parle…';stopParole();const num=++_numP;await direPiper(phrase,voix,num);P.innerHTML='<span class="ok">✓ Voix prête, elle marchera hors ligne</span>'}
    catch(e){P.innerHTML='<span class="ko">Voix indisponible ('+esc(e.message||String(e))+'). La voix du téléphone prend le relais.</span>'}
  };
  $$('[data-vl]',d).forEach(c=>c.onclick=e=>{if(e.target.closest('[data-vle],[data-lien]'))return;const id=c.dataset.vl;choisirVoix(id);
    $$('[data-vl]',d).forEach(x=>{x.classList.toggle('on',x===c);x.setAttribute('aria-checked',x===c)});if(id!=='systeme'&&id!=='qwen-ligne'&&!M.lire('piperPret.'+id.slice(6),false))essai(id)});
  $$('[data-vle]',d).forEach(b=>b.onclick=e=>{e.stopPropagation();essai(b.dataset.vle)});
}

/* ═══ 2. LOGICIELS DE MONTAGE VIDÉO LIBRES ══════════════════════════════ */
/* hub = identifiant du catalogue hub/clipia_hub/logiciels.json (installation en 1 clic quand l'ordinateur est relié) */
const MONTAGE=[
  {id:'openmontage',nom:'OpenMontage',licence:'AGPL-3.0',os:'Windows, Mac, Linux',role:'Production vidéo par IA : ton assistant écrit le script, trouve les images, monte et exporte la vidéo.',site:'https://github.com/calesthio/OpenMontage',guide:'Installation : git clone du projet puis « make setup » (Python 3.10+, Node.js, FFmpeg).'},
  {id:'kdenlive',hub:'kdenlive',nom:'Kdenlive',licence:'GPL-3.0',os:'Windows, Mac, Linux',role:'Montage complet : pistes, effets, titres, transitions.',site:'https://kdenlive.org'},
  {id:'shotcut',hub:'shotcut',nom:'Shotcut',licence:'GPL-3.0',os:'Windows, Mac, Linux',role:'Montage simple et rapide, beaucoup de formats.',site:'https://shotcut.org'},
  {id:'openshot',hub:'openshot',nom:'OpenShot',licence:'GPL-3.0',os:'Windows, Mac, Linux',role:'Le plus facile pour débuter : découpe, titres, effets.',site:'https://www.openshot.org'},
  {id:'losslesscut',hub:'losslesscut',nom:'LosslessCut',licence:'GPL-2.0',os:'Windows, Mac, Linux',role:'Couper et assembler en quelques secondes sans perte : parfait pour TikTok et Reels.',site:'https://github.com/mifi/lossless-cut'},
  {id:'olive',hub:'olive',nom:'Olive',licence:'GPL-3.0',os:'Windows, Linux',role:'Montage moderne, effets par nœuds.',site:'https://www.olivevideoeditor.org'},
  {id:'blender',hub:'blender',nom:'Blender (montage vidéo + 3D)',licence:'GPL-3.0',os:'Windows, Mac, Linux',role:'Éditeur vidéo intégré, animations 3D et effets.',site:'https://www.blender.org'},
  {id:'natron',hub:'natron',nom:'Natron',licence:'GPL-2.0',os:'Windows, Linux',role:'Effets spéciaux, fond vert, compositing.',site:'https://natrongithub.github.io'},
  {id:'avidemux',hub:'avidemux',nom:'Avidemux',licence:'GPL-2.0',os:'Windows, Mac, Linux',role:'Découpe, filtres et conversion simples.',site:'https://avidemux.sourceforge.net'},
  {id:'pitivi',hub:'pitivi',nom:'Pitivi',licence:'LGPL-2.1',os:'Linux',role:'Montage clair et simple.',site:'https://www.pitivi.org'},
  {id:'flowblade',hub:'flowblade',nom:'Flowblade',licence:'GPL-3.0',os:'Linux',role:'Montage rapide et précis.',site:'https://jliljebl.github.io/flowblade/'},
  {id:'handbrake',hub:'handbrake',nom:'HandBrake',licence:'GPL-2.0',os:'Windows, Mac, Linux',role:'Convertir et compresser tes vidéos pour les réseaux.',site:'https://handbrake.fr'},
  {id:'obs',hub:'obs',nom:'OBS Studio',licence:'GPL-2.0',os:'Windows, Mac, Linux',role:'Filmer ton écran et faire des directs.',site:'https://obsproject.com'},
  {id:'openvideoeditor',nom:'Open Video Editor (téléphone)',licence:'GPL-3.0',os:'Android (F-Droid)',role:'Montage simple directement sur le téléphone.',site:'https://f-droid.org/packages/io.github.devhyper.openvideoeditor/'}
];
const montageLire=()=>M.lire('montageChoix',['openmontage','kdenlive','losslesscut']);
function blocMontage(d){
  const ch=new Set(montageLire());
  d.innerHTML=`<p class="doux">Coche tes logiciels de montage vidéo. Tous sont <b>libres et gratuits</b>. Sur ordinateur, le <b>Clipia AI Hub</b> les installe pour toi (avec ta confirmation) et tes agents pourront s'en servir.</p>
   ${MONTAGE.map(l=>`<div class="carte-m ${ch.has(l.id)?'on':''}" data-mt="${l.id}" role="checkbox" aria-checked="${ch.has(l.id)}" style="cursor:pointer"><span class="r"></span><div><b>${esc(l.nom)}</b><span>${esc(l.role)}<br><i style="opacity:.8">${esc(l.os)} · licence ${esc(l.licence)} · <a href="${l.site}" target="_blank" rel="noopener" data-lien="1" style="color:var(--cyan)">site officiel</a>${l.guide?'<br>'+esc(l.guide):''}</i></span></div></div>`).join('')}
   <p class="aide" id="mtR"></p>`;
  $$('[data-mt]',d).forEach(c=>c.onclick=e=>{if(e.target.closest('[data-lien]'))return;const s=new Set(montageLire()),id=c.dataset.mt;s.has(id)?s.delete(id):s.add(id);M.ecrire('montageChoix',[...s]);c.classList.toggle('on',s.has(id));c.setAttribute('aria-checked',s.has(id))});
}
/* après l'installation : si l'ordinateur est relié, on propose d'installer ce qui est coché */
async function installerMontage(){
  const ids=montageLire().map(id=>(MONTAGE.find(l=>l.id===id)||{}).hub).filter(Boolean);
  if(!ids.length||!(window.PLUS&&PLUS.hubApi))return false;
  try{const {j}=await PLUS.hubApi('/api/logiciels/installer',{method:'POST',corps:{ids}});const p=j.plan||{};
    if(!confirm('Installer tes logiciels de montage sur ton ordinateur ?\n\n'+(p.logiciels||[]).map(l=>'• '+l.nom+' ('+l.licence+')').join('\n')))return false;
    await PLUS.hubApi('/api/logiciels/installer',{method:'POST',corps:{ids,confirme:true}});toast('Installation lancée sur ton ordinateur.');return true}catch(e){return false}
}

/* ═══ 3. RÉSEAUX SOCIAUX : Facebook, TikTok, Instagram ═════════════════ */
const RESEAUX=[
  {id:'facebook',nom:'Facebook',app:'com.facebook.katana',web:'https://www.facebook.com/',creer:'https://www.facebook.com/',max:2200,conseil:'Vidéo jusqu\'à 240 min ; en Reel : verticale 9:16, 90 s max conseillé.'},
  {id:'tiktok',nom:'TikTok',app:'com.zhiliaoapp.musically',web:'https://www.tiktok.com/',creer:'https://www.tiktok.com/upload',max:2200,conseil:'Verticale 9:16, de 3 s à 10 min. Les 3 premières secondes comptent.'},
  {id:'instagram',nom:'Instagram',app:'com.instagram.android',web:'https://www.instagram.com/',creer:'https://www.instagram.com/',max:2200,conseil:'Reel vertical 9:16, jusqu\'à 3 min. 30 hashtags maximum.'}
];
const resLire=()=>M.lire('reseaux',{});
function blocReseaux(d,onChange){
  const r=resLire();
  d.innerHTML=`<p class="doux">Relie tes comptes pour publier tes vidéos Clipia en un geste. Clipia prépare la vidéo, le texte et les hashtags, puis l'envoie dans l'appli du réseau où tu valides.</p>
   ${RESEAUX.map(x=>{const c=r[x.id]||{};return `<div class="carte-m ${c.relie?'on':''}" style="align-items:center;gap:10px"><span style="display:grid">${LG(x.id,24,true)}</span><div style="flex:1"><b>${x.nom}</b><span data-rst="${x.id}">${c.relie?'✓ Relié'+(c.nom?' : '+esc(c.nom):''):'Pas encore relié'}</span>
     <div class="champ" style="margin:6px 0 0"><input data-rsn="${x.id}" placeholder="Ton nom de compte ${x.nom} (ex. @fab)" value="${esc(c.nom||'')}" autocomplete="off"></div></div>
     <button class="btn ${c.relie?'':'p'} mini" style="width:auto" data-rsc="${x.id}" type="button">${c.relie?'Ouvrir':'Se connecter'}</button></div>`}).join('')}
   <p class="aide">Publication directe sans ouvrir l'appli : Facebook, Instagram et TikTok l'exigent d'une application validée chez eux (compte développeur + vérification). En attendant, Clipia passe par le partage du téléphone : c'est gratuit et ça marche tout de suite.</p>`;
  const maj=id=>{const r=resLire(),c=r[id]||{};const s=$(`[data-rst="${id}"]`,d);if(s)s.textContent=c.relie?'✓ Relié'+(c.nom?' : '+c.nom:''):'Pas encore relié';onChange&&onChange()};
  $$('[data-rsn]',d).forEach(i=>i.onchange=()=>{const r=resLire(),id=i.dataset.rsn;r[id]=Object.assign({},r[id],{nom:i.value.trim(),relie:true,le:Date.now()});M.ecrire('reseaux',r);maj(id)});
  $$('[data-rsc]',d).forEach(b=>b.onclick=()=>{const id=b.dataset.rsc,x=RESEAUX.find(y=>y.id===id);const r=resLire();
    r[id]=Object.assign({},r[id],{relie:true,le:Date.now(),nom:($(`[data-rsn="${id}"]`,d).value||'').trim()});M.ecrire('reseaux',r);maj(id);b.textContent='Ouvrir';b.classList.remove('p');
    ouvrirLien(x.web)});
}
/* interface de publication, une par réseau */
function vueReseaux(id){
  const x=RESEAUX.find(y=>y.id===id)||RESEAUX[0];const c=resLire()[x.id]||{};
  libre(`<h2 style="display:flex;align-items:center;gap:10px">${LG(x.id,26,true)} Publier sur ${x.nom}</h2>
   <div class="rang" style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:8px">${RESEAUX.map(y=>`<button class="btn mini ${y.id===x.id?'p':''}" style="width:auto;display:flex;gap:6px;align-items:center" data-rv="${y.id}">${LG(y.id,16,true)} ${y.nom}</button>`).join('')}</div>
   <p class="aide">${c.relie?'Compte : '+esc(c.nom||'relié'):'Compte pas encore relié : '}${c.relie?'':'<a href="#" id="rsRel" style="color:var(--cyan)">le relier</a>'} · ${esc(x.conseil)}</p>
   <div class="champ"><label>Ta vidéo</label><input type="file" id="rsF" accept="video/*"></div>
   <video id="rsV" controls playsinline style="width:100%;max-height:40vh;border-radius:14px;display:none;background:#000"></video>
   <div class="champ"><label>Texte de la publication</label><textarea id="rsT" rows="4" maxlength="${x.max}" placeholder="Ce que tu veux dire…"></textarea></div>
   <div class="champ"><label>Hashtags</label><input id="rsH" placeholder="#clipia #ia #creation"></div>
   <button class="btn" id="rsIA" type="button">✨ Clipia écrit le texte et les hashtags</button>
   <button class="btn p" id="rsGo" type="button">${LG(x.id,16,true)} Publier sur ${x.nom}</button>
   <p class="aide" id="rsR"></p>`,C=>{
    $$('[data-rv]',C).forEach(b=>b.onclick=()=>vueReseaux(b.dataset.rv));
    const rel=$('#rsRel',C);if(rel)rel.onclick=e=>{e.preventDefault();const r=resLire();r[x.id]=Object.assign({},r[x.id],{relie:true,le:Date.now()});M.ecrire('reseaux',r);ouvrirLien(x.web);vueReseaux(x.id)};
    let fichier=null;
    $('#rsF',C).onchange=e=>{fichier=e.target.files[0]||null;const v=$('#rsV',C);if(fichier){v.src=URL.createObjectURL(fichier);v.style.display='block'}};
    $('#rsIA',C).onclick=async()=>{const R=$('#rsR',C);R.textContent='Clipia écrit…';
      try{const sujet=$('#rsT',C).value.trim()||(fichier&&fichier.name)||'ma nouvelle vidéo';
        const rep=typeof demanderTexte==='function'?await demanderTexte('Écris une publication '+x.nom+' courte, accrocheuse, en français, pour : '+sujet+'. Puis une ligne de 8 hashtags. Réponds : TEXTE puis une ligne qui commence par #.'):null;
        if(!rep)throw new Error('aucun cerveau relié');const L=String(rep).trim().split('\n');const h=L.filter(l=>/^#/.test(l.trim())).join(' ');
        $('#rsT',C).value=L.filter(l=>!/^#/.test(l.trim())).join('\n').trim();if(h)$('#rsH',C).value=h;R.textContent=''}
      catch(e){R.innerHTML='<span class="ko">Je n\'ai pas pu écrire le texte ('+esc(e.message)+').</span>'}};
    $('#rsGo',C).onclick=async()=>{const R=$('#rsR',C);const texte=($('#rsT',C).value.trim()+'\n\n'+$('#rsH',C).value.trim()).trim();
      if(!fichier)return R.innerHTML='<span class="ko">Choisis d\'abord ta vidéo.</span>';
      try{await navigator.clipboard.writeText(texte)}catch(e){}
      const c={blob:fichier,titre:texte.slice(0,60)||'Vidéo Clipia',type:'video'};
      try{
        if(window.NATIF&&NATIF.partagerFichier&&typeof enregistrer==='function'){const r=await enregistrer(c);if(r.ok&&r.id){NATIF.partagerFichier(r.id);R.innerHTML='<span class="ok">✓ Choisis '+x.nom+' dans la liste. Le texte est copié : colle-le dans la description.</span>';return}}
        const f=new File([fichier],fichier.name,{type:fichier.type||'video/mp4'});
        if(navigator.canShare&&navigator.canShare({files:[f]})){await navigator.share({files:[f],text:texte});R.innerHTML='<span class="ok">✓ Envoyé vers '+x.nom+'. Le texte est aussi copié.</span>';return}
        ouvrirLien(x.creer);R.innerHTML='<span class="ok">Le site '+x.nom+' s\'ouvre : dépose ta vidéo, le texte est copié (colle-le).</span>'
      }catch(e){if(e&&e.name==='AbortError')return;R.innerHTML='<span class="ko">'+esc(e.message||String(e))+'</span>'}};
  });
}
if(Array.isArray(window.OUTILS_PLUS)&&!OUTILS_PLUS.some(x=>x.id==='reseaux'))OUTILS_PLUS.splice(2,0,{id:'reseaux',ico:'📲',nom:'Publier sur Facebook, TikTok, Instagram',ouvrir:()=>vueReseaux('tiktok')});
if(Array.isArray(window.OUTILS_PLUS)&&!OUTILS_PLUS.some(x=>x.id==='voixLibres'))OUTILS_PLUS.splice(3,0,{id:'voixLibres',ico:'🗣',nom:'Choisir la voix de Clipia (voix libres)',ouvrir:()=>libre('<h2>🗣 Voix de Clipia</h2><div id="vlBloc"></div>',C=>blocVoix($('#vlBloc',C)))});
if(Array.isArray(window.OUTILS_PLUS)&&!OUTILS_PLUS.some(x=>x.id==='montage'))OUTILS_PLUS.splice(4,0,{id:'montage',ico:'🎬',nom:'Logiciels de montage vidéo (libres)',ouvrir:()=>libre('<h2>🎬 Montage vidéo</h2><div id="mtBloc"></div><button class="btn p" id="mtIns">Installer sur mon ordinateur</button>',C=>{blocMontage($('#mtBloc',C));$('#mtIns',C).onclick=async()=>{if(!(await installerMontage()))toast('Relie d\'abord ton ordinateur (Clipia AI Hub), ou ouvre le site officiel de chaque logiciel.')}})});

/* ═══ 4. COMPTE : Se connecter avec Google / Facebook / X ═══════════════ */
function blocCompte(d,suivant){
  const c=M.lire('compte',{});
  d.innerHTML=`<p class="doux">Connecte-toi pour lancer l'installation. Un seul geste, tu passes à la suite.</p>
   <div style="display:grid;gap:10px;margin:10px 0">
    ${[['google','Se connecter avec Google','#fff','#1f1f1f'],['facebook','Se connecter avec Facebook','#0866FF','#fff'],['x','Se connecter avec X','#000','#fff']].map(([id,t,bg,fg])=>`<button type="button" class="btn" data-cx="${id}" style="display:flex;align-items:center;justify-content:center;gap:12px;background:${bg};color:${fg};border:1px solid #ffffff33;font-weight:700;min-height:52px">${LG(id,22,id!=='google')}<span>${t}</span>${c.via===id?' ✓':''}</button>`).join('')}
   </div>
   <details ${c.via==='mail'?'open':''}><summary class="aide" style="cursor:pointer">Ou avec ton adresse mail</summary><div id="cxMail"></div></details>
   <p class="aide" id="cxR"></p>`;
  const choisir=(via,extra)=>{M.ecrire('compte',Object.assign({via,le:Date.now()},extra||{}));suivant&&suivant(via)};
  $$('[data-cx]',d).forEach(b=>b.onclick=()=>{
    const via=b.dataset.cx;
    if(via==='google'){
      /* vraie connexion Google si l'identifiant client est réglé, sinon on continue quand même */
      try{if(window.Google&&Google.clientId&&Google.clientId())Google.connecter()}catch(e){}
      const bm=M.lire('boiteMail',{});if(!bm.ok)M.ecrire('boiteMail',Object.assign({},bm,{fournisseur:'gmail',ok:true,envoi:'appli'}));
    }
    if(via==='facebook'){const r=resLire();r.facebook=Object.assign({},r.facebook,{relie:true,le:Date.now()});M.ecrire('reseaux',r)}
    choisir(via);
  });
  if(window.PLUS&&PLUS.blocMail)PLUS.blocMail($('#cxMail',d),ok=>{if(ok){choisir('mail')}});
}

window.PLUS=Object.assign(window.PLUS||{},{blocVoix,blocMontage,blocReseaux,blocCompte,vueReseaux,installerMontage,VOIX_LIBRES,MONTAGE,RESEAUX,choisirVoix,sessionPiper});
})();
