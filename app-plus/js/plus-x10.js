'use strict';
/* Clipia X10 10.1.0 — enveloppe comme plus.js : rien n'est supprimé, on remplace
   seulement ce qu'il faut.
   1. Onglet « Chat » (Clipia Chat : 10 agents, appels vocaux, sans Claude ni crédit).
   2. Bip doux, court et grave à la place du bip aigu du micro Android.
   3. Cycle de conversation : écoute (1 bip) → fin de ta question (bip) → réponse
      → fin de la réponse (bip) → remise à l'écoute. Le bouton micro relance le cycle. */

/* ═══ 1. ONGLET CHAT ═══════════════════════════════════════════════════════ */
const ouvrirChat=()=>{try{stopParole();arreterEcoute()}catch(e){}location.href='chat/index.html'};
{
  const nav=document.querySelector('nav.tabs');
  if(nav&&!nav.querySelector('[data-v="chat"]')){
    const b=document.createElement('button');b.dataset.v='chat';b.innerHTML='<span>💬</span>Chat';
    const ag=nav.querySelector('[data-v="agents"]');nav.insertBefore(b,ag?ag.nextSibling:null);
    b.onclick=e=>{e.stopPropagation();ouvrirChat()};
  }
  const st=document.createElement('style');
  st.textContent='nav.tabs button span{font-size:19px}';
  document.head.appendChild(st);
  /* l'onglet est aussi dans le menu de gauche */
  if(window.OUTILS_PLUS&&Array.isArray(OUTILS_PLUS)&&!OUTILS_PLUS.some(o=>o.id==='chat'))
    OUTILS_PLUS.unshift({id:'chat',ico:'💬',nom:'Clipia Chat (10 agents)',ouvrir:ouvrirChat});
}

/* ═══ 2. BIP DOUX ══════════════════════════════════════════════════════════ */
let _acBip=null;
function bipDoux(){
  try{
    _acBip=_acBip||new (window.AudioContext||window.webkitAudioContext)();if(_acBip.state==='suspended')_acBip.resume();
    const t=_acBip.currentTime+.01,o=_acBip.createOscillator(),f=_acBip.createBiquadFilter(),g=_acBip.createGain();
    o.type='sine';o.frequency.setValueAtTime(330,t);o.frequency.exponentialRampToValueAtTime(300,t+.15);   // grave (mi 3), légère descente
    f.type='lowpass';f.frequency.value=900;                                                                 // aucun aigu
    g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(.06,t+.025);g.gain.exponentialRampToValueAtTime(.0001,t+.17);  // court, attaque douce
    o.connect(f);f.connect(g);g.connect(_acBip.destination);o.start(t);o.stop(t+.19);
  }catch(e){}
}
window.bipDoux=bipDoux;

/* ═══ 3. CYCLE DE CONVERSATION ═════════════════════════════════════════════ */
/* cycle : 'repos' → 'ecoute' → 'reponse' → (bip) 'ecoute' … */
let cycle='repos',relancesMuettes=0;
const MAX_RELANCES=4;   // environ 25 s de silence : Clipia se met en pause, le bouton micro relance
const _demarrerEcoute=demarrerEcoute;
demarrerEcoute=()=>{
  if(E.ecoute)return;
  if(!E.conversation){_demarrerEcoute();return}                         // mot de réveil : sans bip
  if(cycle==='ecoute'){                                                 // silence : on réécoute sans bip
    if(++relancesMuettes>MAX_RELANCES){
      E.conversation=false;cycle='repos';relancesMuettes=0;majMode();
      majEtat('En pause : touche le micro pour reprendre');return}
    _demarrerEcoute();return}
  cycle='ecoute';relancesMuettes=0;bipDoux();                          // un seul bip : « je t'écoute »
  setTimeout(()=>{if(E.conversation&&!E.occupe&&!E.parle&&!E.ecoute)_demarrerEcoute()},260);
};
/* fin de ta question → bip, puis Clipia réfléchit et répond */
const _demanderX10=window.demander;
window.demander=function(texte,opts){
  if(E.conversation&&String(texte||'').trim()&&!E.occupe){cycle='reponse';relancesMuettes=0;bipDoux()}
  return _demanderX10(texte,opts)};
/* le bouton micro (et la sphère) : démarre, relance si Clipia ne s'est pas remise à l'écoute, ou arrête */
window.basculeConv=function(){
  if(E.parle){stopParole();E.conversation=true;majMode();cycle='reponse';demarrerEcoute();return}
  if(E.conversation&&!E.ecoute&&!E.occupe){cycle='reponse';demarrerEcoute();return}   // bloquée : on relance le cycle
  E.conversation=!E.conversation;majMode();
  if(E.conversation){cycle='repos';demarrerEcoute()}
  else{cycle='repos';relancesMuettes=0;arreterEcoute();stopParole();majEtat('Prête')}
};
{const bm=document.getElementById('bMicro');if(bm)bm.onclick=()=>window.basculeConv()}

/* le mot de réveil relançait le micro toutes les 2 s (et donc le bip) : désormais coupé par défaut,
   le bouton 👂 le réactive */
if(window.PLUS&&PLUS.veille){
  PLUS.veille.on=M.lire('veille10',false);
  const bw=document.getElementById('bWake');
  if(bw){bw.style.opacity=PLUS.veille.on?1:.45;bw.style.boxShadow=PLUS.veille.on?'0 0 12px #43e6a8':'none';
    bw.onclick=()=>{PLUS.veille.on=!PLUS.veille.on;M.ecrire('veille10',PLUS.veille.on);bw.style.opacity=PLUS.veille.on?1:.45;bw.style.boxShadow=PLUS.veille.on?'0 0 12px #43e6a8':'none';
      toast(PLUS.veille.on?'👂 Dis « Clipia » : elle t\'écoute dans cet écran.':'Mot de réveil désactivé.')}}
}

/* ═══ 4. COMFYUI (cerveau images / vidéo sur ton PC, gratuit) ══════════════ */
/* ComfyUI tourne sur le PC ; le téléphone l'appelle par son adresse (Wi-Fi ou tunnel Cloudflare).
   Mode simple : image à partir d'un modèle (checkpoint) du PC.
   Mode « workflow » : tu colles un workflow exporté de ComfyUI (Save (API)) contenant %PROMPT% :
   il peut produire une image, un GIF ou une vidéo (Wan, LTX-Video…). */
const cfgComfy=()=>M.lire('comfy',{url:'',ckpt:'',workflow:''});
const baseComfy=()=>String(cfgComfy().url||'').trim().replace(/\/+$/,'');
async function comfyJson(chemin,opts){const r=await net(baseComfy()+chemin,Object.assign({delai:30000},opts||{}));if(!r.ok)throw new Error('ComfyUI : '+messageHttp(r,'ComfyUI'));return JSON.parse(r.texte||'{}')}
async function comfyModeles(){const j=await comfyJson('/object_info/CheckpointLoaderSimple');const n=j.CheckpointLoaderSimple||Object.values(j)[0]||{};return((n.input&&n.input.required&&n.input.required.ckpt_name)||[[]])[0]||[]}
function workflowSimple(prompt,ckpt,w,h){
  const rapide=/flux|schnell|turbo|lightning|lcm|sdxl_?turbo/i.test(ckpt);
  return{
    '4':{class_type:'CheckpointLoaderSimple',inputs:{ckpt_name:ckpt}},
    '6':{class_type:'CLIPTextEncode',inputs:{text:prompt,clip:['4',1]}},
    '7':{class_type:'CLIPTextEncode',inputs:{text:'flou, déformé, texte, filigrane, blurry, watermark',clip:['4',1]}},
    '5':{class_type:'EmptyLatentImage',inputs:{width:w,height:h,batch_size:1}},
    '3':{class_type:'KSampler',inputs:{seed:Math.floor(Math.random()*1e9),steps:rapide?6:25,cfg:rapide?1.5:7,sampler_name:rapide?'euler':'dpmpp_2m',scheduler:rapide?'simple':'karras',denoise:1,model:['4',0],positive:['6',0],negative:['7',0],latent_image:['5',0]}},
    '8':{class_type:'VAEDecode',inputs:{samples:['3',0],vae:['4',2]}},
    '9':{class_type:'SaveImage',inputs:{filename_prefix:'Clipia',images:['8',0]}}};
}
async function comfyGenerer(prompt,{format='carre',info}={}){
  const c=cfgComfy();if(!baseComfy())throw new Error('ComfyUI : adresse non réglée.');
  const [w,h]=(typeof FORMATS!=='undefined'&&FORMATS[format])||[1024,1024];
  let wf;
  if(c.workflow&&c.workflow.trim()){wf=JSON.parse(c.workflow.replace(/%PROMPT%/g,JSON.stringify(prompt).slice(1,-1)).replace(/%SEED%/g,String(Math.floor(Math.random()*1e9))))}
  else{let ck=c.ckpt;if(!ck){const l=await comfyModeles();ck=l[0];if(!ck)throw new Error('ComfyUI : aucun modèle (checkpoint) trouvé sur le PC.')}wf=workflowSimple(prompt,ck,Math.min(w,1024),Math.min(h,1024))}
  if(info)info('ComfyUI (ton PC) prépare la création…');
  const j=await comfyJson('/prompt',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({prompt:wf,client_id:'clipia-x10'})});
  if(!j.prompt_id)throw new Error('ComfyUI a refusé le travail'+(j.error?' : '+(j.error.message||JSON.stringify(j.error)).slice(0,160):'.'));
  const t0=Date.now();
  while(Date.now()-t0<15*60e3){
    await attends(2500);
    const hst=await comfyJson('/history/'+j.prompt_id);const it=hst[j.prompt_id];
    if(!it){if(info)info('ComfyUI calcule… '+Math.round((Date.now()-t0)/1000)+' s');continue}
    if(it.status&&it.status.status_str==='error')throw new Error('ComfyUI : le travail a échoué (voir la console de ComfyUI).');
    for(const out of Object.values(it.outputs||{})){
      const f=[...(out.images||[]),...(out.gifs||[]),...(out.videos||[])][0];
      if(f){const r=await net(baseComfy()+'/view?filename='+encodeURIComponent(f.filename)+'&subfolder='+encodeURIComponent(f.subfolder||'')+'&type='+encodeURIComponent(f.type||'output'),{binaire:true,delai:120000});
        if(!r.ok||!r.blob)throw new Error('ComfyUI : impossible de récupérer le fichier ('+r.status+').');return r.blob}
    }
    if(it.status&&it.status.completed)throw new Error('ComfyUI a fini sans rien produire.');
  }
  throw new Error('ComfyUI : délai dépassé (15 min).');
}
window.comfyGenerer=comfyGenerer;
const _genererImage=genererImage;
window.genererImage=async function(prompt,opts){
  if(!M.lire('imagesActives',true))throw new Error('Les images et clips vidéo sont désactivés (Réglages → Images).');
  if(baseComfy()){try{return await comfyGenerer(prompt,opts||{})}catch(e){if(opts&&opts.info)opts.info(e.message+' → service gratuit en ligne à la place.')}}
  return _genererImage(prompt,opts)};
function configComfy(){
  const c=cfgComfy();
  libre(`<h2>🎨 ComfyUI (mon PC)</h2><p class="doux">Images (et vidéos avec un workflow) créées gratuitement par ton ordinateur, sans crédit.</p>
  <ol class="aide" style="padding-left:18px;margin-top:0"><li>Sur le PC, lance ComfyUI avec <code>--listen --enable-cors-header</code>.</li><li>Pour le téléphone hors de chez toi : <code>cloudflared tunnel --url http://localhost:8188</code>.</li><li>Colle ici l'adresse (http://IP-du-PC:8188 ou l'adresse https du tunnel).</li></ol>
  <div class="champ"><label>Adresse de ComfyUI</label><input type="url" id="cfU" value="${esc(c.url||'')}" placeholder="https://xxx.trycloudflare.com"></div>
  <button class="btn" id="cfL">Chercher les modèles</button>
  <div class="champ"><label>Modèle (checkpoint)</label><select id="cfM"><option value="">${esc(c.ckpt||'(le premier trouvé)')}</option></select></div>
  <div class="champ"><label>Workflow personnalisé (facultatif, format API, avec %PROMPT%) : pour la vidéo, Flux, Wan, LTX…</label><textarea id="cfW" rows="4" placeholder='{"3":{"class_type":"KSampler",…}}'>${esc(c.workflow||'')}</textarea></div>
  <button class="btn p" id="cfT">Enregistrer et tester</button><button class="btn" id="cfX">Ne plus utiliser ComfyUI</button><div class="aide" id="cfMsg">Si ComfyUI ne répond pas, Clipia repasse au service d'images gratuit en ligne.</div>`,r=>{
    const msg=$('#cfMsg',r);const garder=()=>{const v={url:$('#cfU',r).value.trim(),ckpt:$('#cfM',r).value||c.ckpt||'',workflow:$('#cfW',r).value.trim()};if(v.workflow){try{JSON.parse(v.workflow.replace(/%PROMPT%/g,'x').replace(/%SEED%/g,'1'))}catch(e){msg.innerHTML='<span class="ko">Le workflow n\'est pas du JSON valide.</span>';return null}}M.ecrire('comfy',v);return v};
    $('#cfL',r).onclick=async()=>{if(!garder())return;msg.textContent='Recherche…';try{const l=await comfyModeles();$('#cfM',r).innerHTML=l.map(x=>`<option ${x===c.ckpt?'selected':''}>${esc(x)}</option>`).join('');msg.textContent=l.length+' modèle(s) sur ton PC.'}catch(e){msg.innerHTML='<span class="ko">'+esc(e.message)+'</span>'}};
    $('#cfT',r).onclick=async()=>{if(!garder())return;msg.textContent='Je teste ComfyUI (statut du PC)…';try{const s=await comfyJson('/system_stats');const d=(s.devices||[])[0];msg.innerHTML='<span class="ok">✓ ComfyUI répond'+(d?' · '+esc(d.name||d.type):'')+'. Les images passeront par ton PC.</span>'}catch(e){msg.innerHTML='<span class="ko">'+esc(e.message)+'</span>'}};
    $('#cfX',r).onclick=()=>{M.ecrire('comfy',{url:'',ckpt:'',workflow:''});msg.textContent='ComfyUI retiré.'}})}
window.configComfy=configComfy;

/* ═══ 5. VOIX QWEN3-TTS (ton PC) POUR CLIPIA ═══════════════════════════════ */
/* Réglage partagé avec Clipia Chat (même stockage « cc-set ») : une seule adresse, une voix au choix. */
const QWEN_VOIX=['Serena','Vivian','Ryan','Aiden','Eric','Dylan','Uncle_Fu','Ono_Anna','Sohee'];
/* Qwen3-TTS EN LIGNE, sans PC : démo officielle gratuite de Qwen sur Hugging Face (API Gradio). */
const QWEN_EN_LIGNE='https://qwen-qwen3-tts-demo.hf.space';
const QWEN_VOIX_LIGNE=['Cherry / 芊悦','Serena / 苏瑶','Ethan / 晨煦','Chelsie / 千雪','Momo / 茉兔','Vivian / 十三','Moon / 月白','Maia / 四月','Kai / 凯','Bella / 萌宝','Jennifer / 詹妮弗'];
async function qwenEnLigne(texte,voix){
  const h={'content-type':'application/json'};if(aCle('hf'))h.authorization='Bearer '+E.cles.hf;
  const r=await net(QWEN_EN_LIGNE+'/gradio_api/call/tts_interface',{method:'POST',headers:h,body:JSON.stringify({data:[texte.slice(0,600),voix||QWEN_VOIX_LIGNE[0],'French / 法语']}),delai:30000});
  if(!r.ok)throw new Error('Qwen en ligne : '+r.status);const id=JSON.parse(r.texte).event_id;
  const ev=await net(QWEN_EN_LIGNE+'/gradio_api/call/tts_interface/'+id,{headers:h,delai:90000});
  const m=/event:\s*complete\s*\ndata:\s*(.+)/.exec(ev.texte||'');if(!m)throw new Error('Qwen en ligne : pas de voix ('+String(ev.texte||'').slice(0,80)+')');
  const d=JSON.parse(m[1]);const f=Array.isArray(d)?d[0]:d;const url=f&&(f.url||(f.path&&QWEN_EN_LIGNE+'/gradio_api/file='+f.path));
  if(!url)throw new Error('Qwen en ligne : réponse vide.');
  const a=await net(url,{headers:h,binaire:true,delai:60000});if(!a.ok||!a.blob)throw new Error('Qwen en ligne : audio '+a.status);return a.blob}
window.qwenEnLigne=qwenEnLigne;
const lireCC=()=>{try{return Object.assign({voixMoteur:'navigateur',qwenUrl:'http://localhost:8880',qwenVoix:'Serena'},JSON.parse(localStorage.getItem('cc-set')||'{}'))}catch(e){return{voixMoteur:'navigateur',qwenUrl:'http://localhost:8880',qwenVoix:'Serena'}}};
const ecrireCC=v=>{try{localStorage.setItem('cc-set',JSON.stringify(Object.assign(lireCC(),v)))}catch(e){}};
let _audioQwen=null;
const _parlerX10=parler;
parler=(t,vx)=>{
  const cc=lireCC();vx=vx||{};
  if(vx.moteur==='navigateur'||(cc.voixMoteur!=='qwen'&&cc.voixMoteur!=='qwen-ligne')||(!E.voixActive&&!vx.force))return _parlerX10(t,vx);
  const texte=(typeof nettoyerParole==='function'?nettoyerParole(t):String(t)).replace(/[*#_`]/g,'');
  const num=window._numVoix=(window._numVoix||0)+1;
  (async()=>{
    try{
      let blob;
      if(cc.voixMoteur==='qwen-ligne')blob=await qwenEnLigne(texte,cc.qwenVoixLigne);
      else{const r=await net(String(cc.qwenUrl).replace(/\/+$/,'')+'/v1/audio/speech',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({input:texte.slice(0,1500),voice:(vx.qwen)||cc.qwenVoix||'Serena',language:'French'}),binaire:true,delai:90000});
        if(!r.ok||!r.blob)throw new Error('qwen '+r.status);blob=r.blob}
      if(num!==window._numVoix||(window._voixPerime||0)>=num)return;   /* déjà dit par la voix du téléphone */
      const r={blob};
      try{_audioQwen&&_audioQwen.pause()}catch(e){}
      const u=URL.createObjectURL(r.blob);_audioQwen=new Audio(u);E.parle=true;majEtat('Clipia parle…','att');
      _audioQwen.onended=_audioQwen.onerror=()=>{URL.revokeObjectURL(u);_audioQwen=null;finParole()};
      await _audioQwen.play();
    }catch(e){if(num!==window._numVoix||(window._voixPerime||0)>=num)return;if(!lireCC()._prevenu){ecrireCC({_prevenu:true});toast('Voix Qwen injoignable : voix d\'Android utilisée.')}_parlerX10(t,vx)}
  })();
};
const _stopParoleX10=stopParole;
stopParole=()=>{try{if(_audioQwen){_audioQwen.pause();_audioQwen=null}}catch(e){}_stopParoleX10()};

/* ═══ 6. RÉGLAGES : voix Qwen, ComfyUI, images ═════════════════════════════ */
const _majReglagesX10=window.majReglages;
window.majReglages=function(){
  const r=_majReglagesX10.apply(this,arguments);
  try{
    const zone=document.querySelector('#v-reglages .plein')||document.getElementById('v-reglages');if(!zone)return r;
    let d=document.getElementById('reglX10');if(d)d.remove();d=document.createElement('div');d.id='reglX10';
    const cc=lireCC(),c=cfgComfy();
    d.innerHTML=`<h3>🗣 Voix de Clipia</h3><div class="seg" id="rxVm" style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn ${cc.voixMoteur!=='qwen'&&cc.voixMoteur!=='qwen-ligne'?'p':''}" data-v="navigateur">Voix d'Android</button><button class="btn ${cc.voixMoteur==='qwen-ligne'?'p':''}" data-v="qwen-ligne">Qwen3-TTS en ligne (gratuit)</button><button class="btn ${cc.voixMoteur==='qwen'?'p':''}" data-v="qwen">Qwen3-TTS (mon PC)</button></div>
    <div id="rxQL" style="${cc.voixMoteur==='qwen-ligne'?'':'display:none'}"><div class="champ"><label>Voix Qwen en ligne</label><select id="rxQLv">${QWEN_VOIX_LIGNE.map(v=>`<option ${v===cc.qwenVoixLigne?'selected':''}>${v}</option>`).join('')}</select></div><button class="btn" id="rxQLt">▶ Écouter un essai</button><p class="aide">Sans PC : démo gratuite de Qwen sur Hugging Face. Elle peut être lente ou saturée : la voix d'Android prend alors le relais.</p></div>
    <div id="rxQ" style="${cc.voixMoteur==='qwen'?'':'display:none'}"><div class="champ"><label>Adresse du serveur de voix Qwen</label><input type="url" id="rxQu" value="${esc(cc.qwenUrl)}"></div>
    <div class="champ"><label>Voix Qwen de Clipia</label><select id="rxQv">${QWEN_VOIX.map(v=>`<option ${v===cc.qwenVoix?'selected':''}>${v}</option>`).join('')}</select></div>
    <button class="btn" id="rxQt">▶ Écouter un essai</button><p class="aide">Lance <code>PC/Lancer-voix-Qwen.bat</code> sur ton PC. Même réglage que dans le Chat. Si le PC ne répond pas, la voix d'Android prend le relais.</p></div>
    <h3>🎨 Images et vidéos</h3><div class="carte-m ${M.lire('imagesActives',true)?'on':''}" id="rxImg" style="cursor:pointer"><span class="r"></span><div><b>Images et clips vidéo</b><span>Touche pour activer ou couper.</span></div></div>
    <button class="btn" id="rxCf">🎨 ComfyUI (mon PC) : ${c.url?'relié ✓':'à relier'}</button>
    <h3>📊 Résultats des agents</h3><button class="btn" id="rxWr">Ouvrir le tableau de bord Web Rénov ↗</button>`;
    zone.appendChild(d);
    $$('#rxVm button',d).forEach(b=>b.onclick=()=>{ecrireCC({voixMoteur:b.dataset.v});$$('#rxVm button',d).forEach(x=>x.classList.toggle('p',x===b));$('#rxQ',d).style.display=b.dataset.v==='qwen'?'':'none';$('#rxQL',d).style.display=b.dataset.v==='qwen-ligne'?'':'none'});
    $('#rxQLv',d).onchange=e=>ecrireCC({qwenVoixLigne:e.target.value});$('#rxQLt',d).onclick=()=>parler('Bonjour, je suis Clipia. Voici ma voix Qwen en ligne.',{force:true});
    $('#rxQu',d).onchange=e=>ecrireCC({qwenUrl:e.target.value.trim()||'http://localhost:8880',_prevenu:false});
    $('#rxQv',d).onchange=e=>ecrireCC({qwenVoix:e.target.value});
    $('#rxQt',d).onclick=()=>parler('Bonjour, je suis Clipia. Voici ma voix Qwen.',{force:true});
    $('#rxImg',d).onclick=e=>{const v=!M.lire('imagesActives',true);M.ecrire('imagesActives',v);e.currentTarget.classList.toggle('on',v)};
    $('#rxCf',d).onclick=configComfy;$('#rxWr',d).onclick=()=>ouvrirLien(WEB_RENOV);
  }catch(e){}
  return r};

/* ═══ 7. TABLEAU DE BORD WEB RÉNOV (résultats des agents) ═══════════════════ */
const WEB_RENOV='https://claude.ai/artifact/DdWBXqABqyEA2W2sJgEY6h';
if(window.OUTILS_PLUS&&!OUTILS_PLUS.some(o=>o.id==='webrenov'))
  OUTILS_PLUS.splice(1,0,{id:'webrenov',ico:'📊',nom:'Web Rénov : résultats des agents',ouvrir:()=>ouvrirLien(WEB_RENOV)});
if(window.OUTILS_PLUS&&!OUTILS_PLUS.some(o=>o.id==='comfy'))
  OUTILS_PLUS.push({id:'comfy',ico:'🎨',nom:'ComfyUI (mon PC)',ouvrir:configComfy});

/* ═══ 8. STUDIO EN LIGNE GRATUIT : vidéo, musique, 3D (démos Hugging Face) ═══
   Tout part du téléphone, sans PC ni crédit. Jeton Hugging Face gratuit
   facultatif (Réglages → clé « hf ») : il donne plus de quota quotidien. */
const HF_STUDIO={
  video:'https://lightricks-ltx-video-distilled.hf.space',
  musique:'https://ace-music-ace-step.hf.space',
  d3:['https://trellis-community-trellis.hf.space']
};
function hfEntetes(json){const h={};if(json)h['content-type']='application/json';try{if(aCle('hf'))h.authorization='Bearer '+E.cles.hf.trim()}catch(e){}return h}
function messageHF(brut,quoi){
  const t=String(brut||'');
  if(/quota|exceeded|GPU limit|ZeroGPU/i.test(t))return quoi+' : quota gratuit de Hugging Face épuisé pour le moment. Ajoute un jeton Hugging Face gratuit (Réglages) ou réessaie plus tard.';
  if(/sleep|paused|building|503|502/i.test(t))return quoi+' : la démo gratuite est en pause ou se réveille. Réessaie dans 2 ou 3 minutes.';
  return quoi+' : la démo gratuite n\'a pas répondu ('+(t.replace(/\s+/g,' ').slice(0,90)||'erreur inconnue')+'). Réessaie plus tard.'}
const sessionHF=()=>Math.random().toString(36).slice(2,13);
async function gradio(host,fn,data,{quoi='Démo',delai=420000,session}={}){
  fn=fn.replace(/^\//,'');const corps={data};if(session)corps.session_hash=session;
  let r;try{r=await net(host+'/gradio_api/call/'+fn,{method:'POST',headers:hfEntetes(true),body:JSON.stringify(corps),delai:45000})}catch(e){throw new Error(messageHF(e.message,quoi))}
  if(!r.ok)throw new Error(messageHF(r.status+' '+(r.texte||''),quoi));
  let id;try{id=JSON.parse(r.texte).event_id}catch(e){}if(!id)throw new Error(messageHF(r.texte,quoi));
  let ev;try{ev=await net(host+'/gradio_api/call/'+fn+'/'+id,{headers:hfEntetes(),delai})}catch(e){throw new Error(messageHF(e.message,quoi))}
  const t=ev.texte||'';const m=/event:\s*complete\s*\r?\ndata:\s*(.+)/.exec(t);
  if(!m){const e=/event:\s*error\s*\r?\ndata:\s*(.*)/.exec(t);throw new Error(messageHF((e&&e[1]&&e[1]!=='null')?e[1]:t.slice(-200),quoi))}
  return JSON.parse(m[1])}
function urlFichierHF(host,f){if(!f)return null;if(f.video)f=f.video;if(typeof f==='string')return /^https?:/.test(f)?f:host+'/gradio_api/file='+f;return f.url||(f.path?host+'/gradio_api/file='+f.path:null)}
async function telechargerHF(host,f,quoi){const u=urlFichierHF(host,f);if(!u)throw new Error(quoi+' : la démo n\'a rendu aucun fichier.');
  const r=await net(u,{headers:hfEntetes(),binaire:true,delai:120000});if(!r.ok||!r.blob)throw new Error(quoi+' : téléchargement impossible ('+r.status+').');return r.blob}
async function envoyerHF(host,blob,nom){
  const b='----clipia'+Date.now().toString(36);
  const corps=new Blob(['--'+b+'\r\nContent-Disposition: form-data; name="files"; filename="'+nom+'"\r\nContent-Type: '+(blob.type||'application/octet-stream')+'\r\n\r\n',blob,'\r\n--'+b+'--\r\n']);
  const h=hfEntetes();h['content-type']='multipart/form-data; boundary='+b;
  const r=await net(host+'/gradio_api/upload',{method:'POST',headers:h,blob:corps,delai:90000});
  if(!r.ok)throw new Error(messageHF(r.status+' '+(r.texte||''),'Envoi de l\'image'));const l=JSON.parse(r.texte);return l[0]}
const fichierGradio=(chemin,nom,mime)=>({path:chemin,orig_name:nom,mime_type:mime,meta:{_type:'gradio.FileData'}});

/* Vidéo (LTX-Video distillé) : un clip de 2 à 8 secondes depuis une description en anglais */
async function videoEnLigne(prompt,{duree=4,vertical=false}={}){
  const d=await gradio(HF_STUDIO.video,'text_to_video',[String(prompt).slice(0,800),'worst quality, inconsistent motion, blurry, jittery, distorted',null,null,vertical?704:512,vertical?512:704,'text-to-video',Math.max(2,Math.min(8,+duree||4)),9,42,true,1,true],{quoi:'Vidéo en ligne'});
  return telechargerHF(HF_STUDIO.video,d[0],'Vidéo en ligne')}
/* Musique (ACE-Step) : chanson ou instrumental, avec paroles facultatives */
async function musiqueEnLigne(style,paroles,duree){
  const d=await gradio(HF_STUDIO.musique,'__call__',[Math.max(10,Math.min(120,+duree||40)),String(style||'pop, piano, warm').slice(0,300),String(paroles||'[instrumental]').slice(0,2000),27,15,'euler','apg',10,null,0.5,0,3,true,false,true,null,0,0,false,0.5,null,'none'],{quoi:'Musique en ligne'});
  return telechargerHF(HF_STUDIO.musique,d[0],'Musique en ligne')}
/* 3D (TRELLIS) : image → objet 3D .glb (+ vidéo de présentation qui tourne) */
async function objet3dEnLigne(image,{info}={}){
  let err;
  for(const host of HF_STUDIO.d3){
    try{
      const s=sessionHF();info&&info('J\'envoie l\'image à l\'atelier 3D…');
      try{await gradio(host,'start_session',[],{quoi:'3D en ligne',session:s,delai:60000})}catch(e){}
      const chemin=await envoyerHF(host,image,'objet.png');let img=fichierGradio(chemin,'objet.png',image.type||'image/png');
      try{const p=await gradio(host,'preprocess_image',[img],{quoi:'3D en ligne',session:s,delai:120000});if(p&&p[0]&&p[0].path)img=fichierGradio(p[0].path,'objet.png','image/png')}catch(e){}
      info&&info('Je sculpte l\'objet 3D (1 à 3 minutes)…');
      const d=await gradio(host,'generate_and_extract_glb',[img,[],0,7.5,12,3,12,'stochastic',0.95,1024],{quoi:'3D en ligne',session:s});
      const glb=await telechargerHF(host,d[2]||d[1],'3D en ligne');let apercu=null;try{if(d[0])apercu=await telechargerHF(host,d[0],'3D en ligne')}catch(e){}
      return {glb:new Blob([glb],{type:'model/gltf-binary'}),apercu}
    }catch(e){err=e}
  }
  throw err||new Error('3D en ligne indisponible.')}
Object.assign(window,{gradio,videoEnLigne,musiqueEnLigne,objet3dEnLigne,HF_STUDIO});
try{ICO['3d']='🧊'}catch(e){}
try{EXT['3d']='glb'}catch(e){}

/* Outils des agents */
const NOUVEAUX_OUTILS={
  video_ia:['Vidéo IA (en ligne, gratuite)','<outil nom="video_ia" titre="…" duree="2-8" format="horizontal|vertical">description du clip en anglais (sujet, action, mouvement de caméra, lumière)</outil> — crée un vrai clip vidéo animé par IA (démo gratuite en ligne, 1 à 3 minutes). Pour un montage d\'images avec texte et musique, utilise plutôt « video ».'],
  musique_ia:['Chanson IA (en ligne, gratuite)','<outil nom="musique_ia" titre="…" style="genres et instruments en anglais, ex : french pop, piano, female vocal, 100 bpm" duree="10-120">paroles avec [verse] [chorus] … ou [instrumental]</outil> — crée une vraie chanson chantée ou un instrumental réaliste (démo gratuite en ligne). Le compositeur intégré « musique » reste disponible hors ligne.'],
  objet3d:['Objet 3D (en ligne, gratuit)','<outil nom="objet3d" titre="…">description de l\'objet en anglais, seul, centré, fond uni</outil> — crée une image de l\'objet puis le transforme en modèle 3D .glb (démo gratuite en ligne, 1 à 3 minutes).']
};
for(const [k,[lib,doc]] of Object.entries(NOUVEAUX_OUTILS)){if(!TOUS_OUTILS.includes(k))TOUS_OUTILS.push(k);LIBELLE_OUTIL[k]=lib;DOC_OUTILS[k]=doc}
(()=>{const donner={realisateur:['video_ia'],compositeur:['musique_ia'],illustrateur:['objet3d','video_ia']};let maj=false;
  if(M.lire('outilsHF10'))return;
  E.agents.forEach(a=>{(donner[a.id]||[]).forEach(o=>{if(!a.outils.includes(o)){a.outils.push(o);maj=true}})});M.ecrire('outilsHF10',true);if(maj)sauver()})();
const attrN=(v,d)=>{const n=parseFloat(v);return isFinite(n)?n:d};
OUTILS_SYS.video_ia=async(a,ctx)=>{const at=a.at||{},c=(a.corps||'').trim();if(!c)return 'Description du clip manquante.';
  (ctx.etape||(()=>{}))('Je tourne le clip vidéo en ligne (1 à 3 minutes)…');
  const b=await videoEnLigne(c,{duree:attrN(at.duree,4),vertical:/vert|portrait/i.test(at.format||'')});
  const cr=await nouvelleCreation('video',at.titre||'Clip IA',b,{fichier:((at.titre||'clip-ia').replace(/[^\p{L}\p{N}_-]+/gu,'-').slice(0,40))+'.mp4',source:'LTX-Video'});ctx.creations&&ctx.creations.push(cr.id);
  return `Clip vidéo créé : « ${cr.titre} ».`};
OUTILS_SYS.musique_ia=async(a,ctx)=>{const at=a.at||{};(ctx.etape||(()=>{}))('Je crée la chanson en ligne (1 à 3 minutes)…');
  const b=await musiqueEnLigne(at.style,(a.corps||'').trim(),attrN(at.duree,40));const ext=/mpeg|mp3/.test(b.type)?'mp3':'wav';
  const cr=await nouvelleCreation('musique',at.titre||'Chanson IA',b,{fichier:((at.titre||'chanson-ia').replace(/[^\p{L}\p{N}_-]+/gu,'-').slice(0,40))+'.'+ext,source:'ACE-Step'});ctx.creations&&ctx.creations.push(cr.id);
  return `Chanson créée : « ${cr.titre} ».`};
OUTILS_SYS.objet3d=async(a,ctx)=>{const at=a.at||{},c=(a.corps||'').trim();if(!c)return 'Description de l\'objet manquante.';const et=ctx.etape||(()=>{});
  et('Je dessine l\'objet…');const img=await genererImage(c+', single object, centered, plain white background, studio lighting',{format:'carre',info:et});
  const r=await objet3dEnLigne(img,{info:et});const nom=(at.titre||'objet-3d').replace(/[^\p{L}\p{N}_-]+/gu,'-').slice(0,40);
  const cr=await nouvelleCreation('3d',at.titre||'Objet 3D',r.glb,{fichier:nom+'.glb',source:'TRELLIS'});ctx.creations&&ctx.creations.push(cr.id);
  if(r.apercu){const v=await nouvelleCreation('video',(at.titre||'Objet 3D')+' (aperçu)',r.apercu,{fichier:nom+'-apercu.mp4'});ctx.creations&&ctx.creations.push(v.id)}
  return `Objet 3D créé : « ${cr.titre} » (fichier .glb à ouvrir dans une appli 3D)${r.apercu?' avec sa vidéo d\'aperçu':''}.`};

/* Studio en ligne à la main (menu Outils) */
function studioEnLigne(){
  libre(`<h2>🌐 Studio en ligne gratuit</h2><p class="doux">Vidéo, chanson et objet 3D créés par des démos open source gratuites (Hugging Face), directement depuis le téléphone. 1 à 3 minutes par création. ${aCle('hf')?'<span class="ok">Jeton Hugging Face actif ✓</span>':'Un jeton Hugging Face gratuit (Réglages) donne plus de quota.'}</p>
  <div class="seg" id="stT" style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn p" data-t="video">🎬 Vidéo</button><button class="btn" data-t="musique">🎤 Chanson</button><button class="btn" data-t="d3">🧊 3D</button></div>
  <div class="champ"><label id="stL">Décris le clip (en français ou en anglais)</label><textarea id="stP" rows="3" placeholder="un chat roux qui saute sur un canapé, lumière du soir"></textarea></div>
  <div class="champ" id="stPar" style="display:none"><label>Paroles (ou [instrumental])</label><textarea id="stPa" rows="4">[instrumental]</textarea></div>
  <button class="btn p" id="stGo">Créer</button><div class="aide" id="stMsg"></div><div id="stRes"></div>`,r=>{
    let t='video';const lab={video:'Décris le clip (en français ou en anglais)',musique:'Style (genres, instruments, voix, tempo)',d3:'Décris l\'objet'};
    $$('#stT button',r).forEach(b=>b.onclick=()=>{t=b.dataset.t;$$('#stT button',r).forEach(x=>x.classList.toggle('p',x===b));$('#stL',r).textContent=lab[t];$('#stPar',r).style.display=t==='musique'?'':'none'});
    $('#stGo',r).onclick=async()=>{const p=$('#stP',r).value.trim(),msg=$('#stMsg',r);if(!p)return toast('Écris d\'abord une description.');
      const go=$('#stGo',r);go.disabled=true;const info=x=>msg.textContent=x;const ids=[];
      try{
        const ctx={etape:info,creations:ids};
        if(t==='video')info(await OUTILS_SYS.video_ia({at:{titre:p.slice(0,30)},corps:p},ctx));
        else if(t==='musique')info(await OUTILS_SYS.musique_ia({at:{titre:p.slice(0,30),style:p},corps:$('#stPa',r).value},ctx));
        else info(await OUTILS_SYS.objet3d({at:{titre:p.slice(0,30)},corps:p},ctx));
        for(const id of ids)$('#stRes',r).appendChild(await carte(id));
      }catch(e){msg.innerHTML='<span class="ko">'+esc(e.message)+'</span>'}
      go.disabled=false}})}
window.studioEnLigne=studioEnLigne;
if(window.OUTILS_PLUS&&!OUTILS_PLUS.some(o=>o.id==='studio'))
  OUTILS_PLUS.splice(1,0,{id:'studio',ico:'🌐',nom:'Studio en ligne : vidéo, chanson, 3D',ouvrir:studioEnLigne});
