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
  if((cc.voixMoteur!=='qwen'&&cc.voixMoteur!=='qwen-ligne')||(!E.voixActive&&!vx.force))return _parlerX10(t,vx);
  const texte=(typeof nettoyerParole==='function'?nettoyerParole(t):String(t)).replace(/[*#_`]/g,'');
  (async()=>{
    try{
      let blob;
      if(cc.voixMoteur==='qwen-ligne')blob=await qwenEnLigne(texte,cc.qwenVoixLigne);
      else{const r=await net(String(cc.qwenUrl).replace(/\/+$/,'')+'/v1/audio/speech',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({input:texte.slice(0,1500),voice:(vx.qwen)||cc.qwenVoix||'Serena',language:'French'}),binaire:true,delai:90000});
        if(!r.ok||!r.blob)throw new Error('qwen '+r.status);blob=r.blob}
      const r={blob};
      try{_audioQwen&&_audioQwen.pause()}catch(e){}
      const u=URL.createObjectURL(r.blob);_audioQwen=new Audio(u);E.parle=true;majEtat('Clipia parle…','att');
      _audioQwen.onended=_audioQwen.onerror=()=>{URL.revokeObjectURL(u);_audioQwen=null;finParole()};
      await _audioQwen.play();
    }catch(e){if(!lireCC()._prevenu){ecrireCC({_prevenu:true});toast('Voix Qwen injoignable : voix d\'Android utilisée.')}_parlerX10(t,vx)}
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
