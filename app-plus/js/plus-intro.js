'use strict';
(()=>{
/* Clipia X10 10.3.0 — présentation du premier lancement (d'après la vidéo
   « Cyborg Clipia » de Fab) + configuration guidée à la voix.
   Pages, enchaînées toutes seules (bouton « Passer » à tout moment) :
   1. Clipia de profil → elle tourne la tête (vidéo d'origine) avec effets
      sonores ; de face, elle se présente, montre du doigt Windows, Mac, iOS,
      Android, Linux (une icône par geste) et dit « C'est parti, on commence ».
   2. Votre société : l'organigramme des agents.
   3 à 6. Les pages de la vidéo : orchestre, agence graphique, logiciels,
      aide aux entreprises.
   7. Une appli de location (chambres d'hôtes) vue sur un téléphone.
   8. Des agents qui montent une société de publicité, jusqu'au résultat.
   Puis la configuration : Clipia apparaît dans les zones vides et réagit
   (« Parfait », « Passons à la suite », « Remplis ce champ »…).
   Voix : ElevenLabs (voix de Fab) → Qwen3-TTS → voix Google / Android. */

const guideVocal=()=>M.lire('guideVocal',true);
const attente=ms=>new Promise(r=>setTimeout(r,ms));
const lireCCi=()=>{try{return Object.assign({voixMoteur:'navigateur'},JSON.parse(localStorage.getItem('cc-set')||'{}'))}catch(e){return{voixMoteur:'navigateur'}}};
const ecrireCCi=v=>{try{localStorage.setItem('cc-set',JSON.stringify(Object.assign(lireCCi(),v)))}catch(e){}};

/* ═══ VOIX ELEVENLABS (repli : Qwen3-TTS en ligne, puis voix Google/Android) ═══ */
const VOIX_FAB='Qnn58yUJetDd3YR2zUnD';   /* voix « clipia » créée par Fab sur ElevenLabs */
/* ID de voix ElevenLabs = 20 lettres/chiffres ; clé API = « sk_… » (ou longue suite hexadécimale) */
const estVoixId=v=>/^[A-Za-z0-9]{20}$/.test(String(v||'').trim());
const estCleEl=v=>{const x=String(v||'').replace(/[\s"']/g,'');return /^sk_[A-Za-z0-9]{16,}$/.test(x)||/^[a-f0-9]{32}$/i.test(x)};
/* répare une clé collée dans le champ « Voice ID » (ou l'inverse) : sans ça, « clé ou voix manquante » */
function reparerEleven(){try{const c=Object.assign({},M.lire('eleven',{}));let k=nettoyerCle(E.cles.elevenlabs||''),fait=false;
  if(estCleEl(c.voix)){if(!k)k=nettoyerCle(c.voix);c.voix='';c.voixNom='';fait=true}
  if(estVoixId(k)&&!estCleEl(k)){if(!estVoixId(c.voix))c.voix=k;k='';fait=true}
  if(c.voix&&!estVoixId(c.voix)){c.voix='';c.voixNom='';fait=true}
  if(k!==(E.cles.elevenlabs||'')){E.cles.elevenlabs=k;sauver()}
  if(fait)M.ecrire('eleven',c);return fait}catch(e){return false}}
const cfgEleven=()=>{reparerEleven();const c=Object.assign({voix:'',modele:'eleven_multilingual_v2'},M.lire('eleven',{}));if(!estVoixId(c.voix)){c.voix=VOIX_FAB;c.voixNom='clipia ★ (à toi)'}if(!MODELES_ELEVEN_IDS.includes(c.modele))c.modele='eleven_multilingual_v2';return c};
const MODELES_ELEVEN_IDS=['eleven_multilingual_v2','eleven_v3','eleven_flash_v2_5'];
/* message clair à partir de la réponse d'ElevenLabs */
function erreurEleven(r){let d='',st='';try{const j=JSON.parse(r.texte||'{}');const x=j.detail||j;st=(x&&x.status)||'';d=(x&&x.message)||(typeof x==='string'?x:'')}catch(e){}
  if(r.status===401){if(/permission/i.test(st+d))return 'ElevenLabs : ta clé n\'a pas le droit « Text to Speech ». Sur elevenlabs.io → API Keys, recrée une clé avec ce droit (et « Voices : lecture » pour « Mes voix »).';
    return 'ElevenLabs : clé refusée. Copie-la en entier (elle commence par sk_) dans le champ « Clé API ElevenLabs ».'}
  if(r.status===402||/quota|credit/i.test(st+d))return 'ElevenLabs : crédits épuisés ce mois-ci'+(d?' — '+d:'');
  if(r.status===404||/voice_not_found/i.test(st))return 'ElevenLabs : cette voix n\'existe pas sur ton compte. Appuie sur « ↻ Mes voix » et choisis-en une.';
  if(r.status===422)return 'ElevenLabs : demande refusée'+(d?' — '+d:'')+'. Essaie le modèle « Multilingual v2 ».';
  if(r.status===429)return 'ElevenLabs : trop de demandes en même temps, réessaie dans quelques secondes.';
  return 'ElevenLabs : erreur '+r.status+(d?' — '+d:'')}
/* dès qu'une clé ElevenLabs est là, sa voix devient la voix par défaut (une seule fois : un autre choix ensuite est respecté) */
function elevenParDefaut(){try{if((E.cles.elevenlabs||'').trim()&&!M.lire('elevenDefautFait',false)){M.ecrire('elevenDefautFait',true);ecrireCCi({voixMoteur:'elevenlabs'});E.voixActive=true;sauver()}}catch(e){}}
setTimeout(elevenParDefaut,0);
/* cache des voix : en mémoire + sur l'appareil (Cache Storage) → instantané et sans crédit la 2e fois */
const _voixMem=new Map(),_alignMem=new Map();
const cleVoix=(t,c)=>{let h=0;const k=c.voix+'|'+c.modele+'|'+t;for(let i=0;i<k.length;i++)h=(h*31+k.charCodeAt(i))|0;return 'https://voix.clipia.local/'+(h>>>0).toString(36)+'-'+k.length};
async function voixEleven(texte){
  const c=cfgEleven(),cle=cleVoix(texte,c);
  if(_voixMem.has(cle))return _voixMem.get(cle);
  const pr=(async()=>{
    try{if(window.caches){const ca=await caches.open('clipia-voix-v1');const r=await ca.match(cle);if(r){try{const a=await ca.match(cle+'.al');if(a)_alignMem.set(cle,await a.json())}catch(e){}return await r.blob()}}}catch(e){}
    const {blob:b,al}=await voixElevenReseau(texte);if(al)_alignMem.set(cle,al);
    try{if(window.caches){const ca=await caches.open('clipia-voix-v1');await ca.put(cle,new Response(b,{headers:{'content-type':'audio/mpeg'}}));if(al)await ca.put(cle+'.al',new Response(JSON.stringify(al),{headers:{'content-type':'application/json'}}))}}catch(e){}
    return b})();
  _voixMem.set(cle,pr);pr.catch(()=>_voixMem.delete(cle));return pr;
}
/* précharge des phrases à l'avance (2 à la fois) pour que la voix parte tout de suite */
let _fileVoix=[],_enCoursVoix=0;
function prechargerVoix(textes){
  if(lireCCi().voixMoteur!=='elevenlabs'||!(E.cles.elevenlabs||'').trim())return;
  for(const t of textes){const x=String(t||'').trim();if(x&&!_fileVoix.includes(x))_fileVoix.push(x)}
  const pomper=()=>{while(_enCoursVoix<2&&_fileVoix.length){const t=_fileVoix.shift();_enCoursVoix++;voixEleven(nettoyerVoix(t)).catch(()=>{}).finally(()=>{_enCoursVoix--;pomper()})}};pomper();
}
const nettoyerVoix=t=>(typeof nettoyerParole==='function'?nettoyerParole(t):String(t)).replace(/[*#_`]/g,'');
async function voixElevenReseau(texte){
  const k=(E.cles.elevenlabs||'').trim(),c=cfgEleven();
  if(!k)throw new Error('ElevenLabs : clé API manquante. Colle ta clé (sk_…) dans le champ « Clé API ElevenLabs », pas dans « Voice ID ».');
  if(!estCleEl(k))throw new Error('ElevenLabs : ce qui est dans « Clé API » ne ressemble pas à une clé (elle commence par sk_).');
  /* with-timestamps : le son + l'instant de chaque lettre (pour que les lèvres suivent les mots exactement) */
  const r=await net('https://api.elevenlabs.io/v1/text-to-speech/'+encodeURIComponent(c.voix)+'/with-timestamps?output_format=mp3_44100_128',
    {method:'POST',headers:{'content-type':'application/json','xi-api-key':k,accept:'application/json'},body:JSON.stringify({text:texte.slice(0,2500),model_id:c.modele,voice_settings:{stability:.45,similarity_boost:.8,style:.25}}),delai:60000});
  if(!r.ok)throw new Error(erreurEleven(r));
  let j;try{j=JSON.parse(r.texte||'{}')}catch(e){throw new Error('ElevenLabs : réponse illisible')}
  if(!j.audio_base64)throw new Error('ElevenLabs : pas de son dans la réponse');
  const bin=atob(j.audio_base64),u8=new Uint8Array(bin.length);for(let i=0;i<bin.length;i++)u8[i]=bin.charCodeAt(i);
  return{blob:new Blob([u8],{type:'audio/mpeg'}),al:j.alignment||j.normalized_alignment||null};
}
let _audioEleven=null;window._numVoix=0;window._voixPerime=0;
/* niveau réel de la voix (pour les lèvres et les ondes du décor) */
window._branchNiveau=a=>brancherNiveau(a);
function brancherNiveau(audio){
  try{const a=ac();if(!a||a.state!=='running')return;const src=a.createMediaElementSource(audio),an=a.createAnalyser();an.fftSize=512;src.connect(an);an.connect(a.destination);
    const buf=new Uint8Array(an.fftSize);const boucle=()=>{if(audio.paused||audio.ended){window._nivVoix=null;return}an.getByteTimeDomainData(buf);let q=0;for(const v of buf){const d=(v-128)/128;q+=d*d}window._nivVoix=Math.min(1,Math.sqrt(q/buf.length)*4.2);requestAnimationFrame(boucle)};
    audio.addEventListener('playing',()=>requestAnimationFrame(boucle));audio.addEventListener('ended',()=>{window._nivVoix=null})}catch(e){}
}
{
  const _parlerEl=parler;
  parler=(t,vx)=>{
    vx=vx||{};const cc=lireCCi();window._parole={texte:nettoyerVoix(t),t0:0};window._voixAlign=null;
    if(vx.moteur==='navigateur'||cc.voixMoteur!=='elevenlabs'||(!E.voixActive&&!vx.force))return _parlerEl(t,vx);
    const texte=nettoyerVoix(t),num=++window._numVoix;
    (async()=>{
      try{
        const b=await voixEleven(texte);if(num!==window._numVoix||window._voixPerime>=num)return;try{_audioEleven&&_audioEleven.pause()}catch(e){}
        const u=URL.createObjectURL(b);_audioEleven=new Audio(u);window._voixAlign={al:_alignMem.get(cleVoix(texte,cfgEleven()))||null,audio:_audioEleven};brancherNiveau(_audioEleven);E.parle=true;try{majEtat('Clipia parle…','att')}catch(e){}
        _audioEleven.onended=_audioEleven.onerror=()=>{URL.revokeObjectURL(u);_audioEleven=null;finParole()};
        await _audioEleven.play();
      }catch(e){
        /* déjà remplacée par la voix du téléphone (délai dépassé) : on ne parle pas une 2e fois */
        if(num!==window._numVoix||window._voixPerime>=num)return;
        if(!M.lire('elevenPrevenu',false)){M.ecrire('elevenPrevenu',true);toast(esc(e.message)+' : je prends Qwen3-TTS, puis la voix du téléphone.')}
        /* repli : Qwen en ligne si disponible, sinon voix du système */
        if(typeof qwenEnLigne==='function'){
          try{const b=await qwenEnLigne(texte,cc.qwenVoixLigne);if(num!==window._numVoix||window._voixPerime>=num)return;const u=URL.createObjectURL(b);_audioEleven=new Audio(u);E.parle=true;
            _audioEleven.onended=_audioEleven.onerror=()=>{URL.revokeObjectURL(u);_audioEleven=null;finParole()};await _audioEleven.play();return}catch(e2){}
        }
        const s=lireCCi();ecrireCCi({voixMoteur:'navigateur'});try{_parlerEl(t,vx)}finally{ecrireCCi({voixMoteur:s.voixMoteur})}
      }
    })();
  };
  const _stopEl=stopParole;
  stopParole=()=>{try{if(_audioEleven){_audioEleven.pause();_audioEleven=null}}catch(e){}_stopEl()};
}
const MODELES_ELEVEN=[['eleven_multilingual_v2','Multilingual v2 (naturel, conseillé)'],['eleven_v3','Eleven v3 (le plus expressif)'],['eleven_flash_v2_5','Flash v2.5 (le plus rapide, moins cher)']];
async function elevenGet(chemin){
  const k=(E.cles.elevenlabs||'').trim();if(!k)throw new Error('Mets d\'abord ta clé API ElevenLabs');
  const r=await net('https://api.elevenlabs.io'+chemin,{headers:{'xi-api-key':k,accept:'application/json'},delai:30000});
  if(!r.ok){if(r.status===401&&chemin.indexOf('/v1/voices')===0)throw new Error('ElevenLabs : ta clé n\'a pas le droit « Voices : lecture », je ne peux pas lister tes voix. Ta voix « clipia » reste utilisable : appuie sur « ▶ Écouter ma voix ».');throw new Error(erreurEleven(r))}
  return JSON.parse(r.texte||'{}');
}
/* bloc commun : Réglages et page « Ma voix » de l'installation */
function blocEleven(d,compact){
  const c=cfgEleven(),on=lireCCi().voixMoteur==='elevenlabs';
  d.innerHTML=`${compact?'':'<h3>🎙 Voix ElevenLabs (ta propre voix)</h3>'}
   <div class="carte-m ${on?'on':''}" data-el="on" style="cursor:pointer"><span class="r"></span><div><b>Utiliser ma voix ElevenLabs</b><span>Partout, dès la présentation. Si elle ne répond pas : Qwen3-TTS, puis la voix du téléphone.</span></div></div>
   <div data-el="det" style="${on||!compact?'':'display:none'}">
   <div class="champ"><label>Clé API ElevenLabs</label><input type="password" data-el="k" placeholder="sk_…" value="${esc(E.cles.elevenlabs||'')}" autocomplete="off"></div>
   <div class="champ"><label>Ta voix</label><div style="display:flex;gap:6px"><select data-el="v" style="flex:1;min-width:0;width:auto">${c.voix?`<option value="${esc(c.voix)}">${esc(c.voixNom||c.voix)}</option>`:'<option value="">— charge tes voix —</option>'}</select><button class="btn" data-el="lv" type="button" style="width:auto;flex:0 0 auto;margin:0">↻ Mes voix</button></div></div>
   <div class="champ"><label>Ou colle l'ID de ta voix (Voice ID)</label><input type="text" data-el="vid" placeholder="ex. 21m00Tcm4TlvDq8ikWAM" value="${esc(c.voix)}" autocomplete="off"></div>
   <div class="champ"><label>Modèle</label><select data-el="m">${MODELES_ELEVEN.map(([k,l])=>`<option value="${k}" ${k===c.modele?'selected':''}>${l}</option>`).join('')}</select></div>
   <button class="btn" data-el="t" type="button">▶ Écouter ma voix</button><p class="aide" data-el="r">Clé : elevenlabs.io → ton profil → API Keys → Create. Ensuite « ↻ Mes voix » pour choisir la voix que tu as créée. La clé reste sur cet appareil et n'est envoyée qu'à ElevenLabs. ElevenLabs est gratuit seulement dans son petit quota mensuel ; au-delà, c'est payant chez eux.</p></div>`;
  const q=n=>d.querySelector(`[data-el="${n}"]`),R=q('r');
  const save=()=>{let k=nettoyerCle(q('k').value),vid=nettoyerCle(q('vid').value),msg='';
    if(estCleEl(vid)){if(!k||!estCleEl(k))k=vid;vid='';msg='J\'ai déplacé ta clé (sk_…) du champ « Voice ID » vers « Clé API ElevenLabs ».'}
    if(estVoixId(k)&&!estCleEl(k)){if(!estVoixId(vid))vid=k;k='';msg='Ce que tu avais mis dans « Clé API » est un Voice ID : je l\'ai rangé à la bonne place. Colle ta clé sk_… dans « Clé API ».'}
    if(!estVoixId(vid))vid=estVoixId(q('v').value)?q('v').value:VOIX_FAB;
    q('k').value=k;q('vid').value=vid;
    E.cles.elevenlabs=k;sauver();elevenParDefaut();const sel=q('v');
    const nom=sel.value===vid?(sel.selectedOptions[0]?.textContent||''):(vid===VOIX_FAB?'clipia ★ (à toi)':vid);
    M.ecrire('eleven',{voix:vid,voixNom:nom,modele:q('m').value});M.ecrire('elevenPrevenu',false);
    if(msg)R.innerHTML='<span class="okc">✓ '+esc(msg)+'</span>';return msg};
  q('k').onchange=save;q('m').onchange=save;q('vid').onchange=save;q('k').oninput=q('vid').oninput=()=>{if(estCleEl(q('vid').value)||(estVoixId(q('k').value)&&!estCleEl(q('k').value)))save()};
  if(reparerEleven()){q('k').value=E.cles.elevenlabs||'';q('vid').value=cfgEleven().voix;R.innerHTML='<span class="okc">✓ J\'ai remis ta clé ElevenLabs dans le bon champ.</span>'}
  q('v').onchange=()=>{q('vid').value=q('v').value;save()};
  q('lv').onclick=async()=>{save();R.textContent='Je cherche tes voix chez ElevenLabs…';
    try{const j=await elevenGet('/v1/voices');const vs=(j.voices||[]).sort((a,b)=>(a.category==='cloned'||a.category==='generated'||a.category==='professional'?0:1)-(b.category==='cloned'||b.category==='generated'||b.category==='professional'?0:1));
      if(!vs.length)throw new Error('Aucune voix trouvée sur ton compte');
      q('v').innerHTML=vs.map(v=>`<option value="${esc(v.voice_id)}" ${v.voice_id===q('vid').value?'selected':''}>${esc(v.name)}${v.category&&v.category!=='premade'?' ★ (à toi)':''}</option>`).join('');
      if(!vs.some(v=>v.voice_id===q('vid').value))q('vid').value=q('v').value;save();R.innerHTML='<span class="okc">✓ '+vs.length+' voix trouvées. Les tiennes ont une ★.</span>'}
    catch(e){R.innerHTML='<span class="ko">✗ '+esc(e.message)+'</span>'}};
  q('on').onclick=()=>{save();const v=lireCCi().voixMoteur!=='elevenlabs';ecrireCCi({voixMoteur:v?'elevenlabs':'navigateur'});q('on').classList.toggle('on',v);q('det').style.display=v||!compact?'':'none';if(v){E.voixActive=true;sauver();try{majMuet()}catch(e){}}toast(v?'🎙 Ta voix ElevenLabs est activée.':'Voix du téléphone.')};
  q('t').onclick=async()=>{save();R.textContent='Je demande ta voix à ElevenLabs…';
    try{const b=await voixEleven('Bonjour, je suis Clipia. Voici ma nouvelle voix.');const a=new Audio(URL.createObjectURL(b));await a.play();R.innerHTML='<span class="okc">✓ Voix reçue d\'ElevenLabs.</span>'}
    catch(e){R.innerHTML='<span class="ko">✗ '+esc(e.message)+'</span>'}};
}
function reglagesEleven(zone){const d=document.createElement('div');d.id='reglEleven';blocEleven(d,false);zone.appendChild(d);d.appendChild(blocSuperAgent())}

/* ═══ SUPER AGENT ELEVENLABS (agent conversationnel de ton compte) ═══════════ */
const cfgAgentEl=()=>Object.assign({id:'',nom:''},M.lire('elevenAgent',{}));
function blocSuperAgent(){
  const d=document.createElement('div');d.id='reglSuperAgent';const a=cfgAgentEl();
  d.innerHTML=`<h3>🤖 Super agent ElevenLabs</h3><p class="aide">Un agent que tu as créé sur elevenlabs.io (onglet Agents) : tu lui parles à voix haute et il te répond en direct. Il utilise la même clé API (elle doit avoir le droit « ElevenAgents »). Chaque minute de conversation consomme tes crédits ElevenLabs.</p>
   <div class="champ"><label>Mon agent</label><div style="display:flex;gap:6px"><select data-sa="s" style="flex:1;min-width:0;width:auto">${a.id?`<option value="${esc(a.id)}">${esc(a.nom||a.id)}</option>`:'<option value="">— charge tes agents —</option>'}</select><button class="btn" data-sa="l" type="button" style="width:auto;flex:0 0 auto;margin:0">↻ Mes agents</button></div></div>
   <button class="btn p" data-sa="go" type="button">🎙 Parler à mon super agent</button><p class="aide" data-sa="r"></p>`;
  const q=n=>d.querySelector(`[data-sa="${n}"]`),R=q('r');
  const save=()=>{const o=q('s').selectedOptions[0];M.ecrire('elevenAgent',{id:q('s').value,nom:o?o.textContent:''})};
  q('s').onchange=save;
  q('l').onclick=async()=>{R.textContent='Je cherche tes agents…';
    try{const j=await elevenGet('/v1/convai/agents?page_size=100');const ag=j.agents||[];if(!ag.length)throw new Error('Aucun agent sur ton compte : crée-en un sur elevenlabs.io → Agents');
      q('s').innerHTML=ag.map(x=>`<option value="${esc(x.agent_id)}" ${x.agent_id===cfgAgentEl().id?'selected':''}>${esc(x.name||x.agent_id)}</option>`).join('');save();R.innerHTML='<span class="okc">✓ '+ag.length+' agent(s) trouvé(s).</span>'}
    catch(e){R.innerHTML='<span class="ko">✗ '+esc(e.message)+'</span>'}};
  q('go').onclick=()=>{save();ouvrirSuperAgent()};
  return d;
}
let _convEl=null;
async function ouvrirSuperAgent(){
  const a=cfgAgentEl();if(!a.id){toast('Choisis d\'abord ton agent dans Réglages → Super agent ElevenLabs.');return}
  try{stopParole()}catch(e){}
  let o=document.getElementById('superAgentEl');if(o)o.remove();
  o=document.createElement('div');o.id='superAgentEl';
  o.innerHTML=`<style>#superAgentEl{position:fixed;inset:0;z-index:300;background:#05071acc;backdrop-filter:blur(6px);display:flex;align-items:center;justify-content:center;padding:16px}
   #superAgentEl .bx{width:min(520px,100%);max-height:90vh;display:flex;flex-direction:column;gap:10px;background:#0b0f2e;border:1px solid #2b3a7a;border-radius:20px;padding:16px;box-shadow:0 0 40px #42d7ff33}
   #superAgentEl .orbe{width:110px;height:110px;margin:6px auto;border-radius:50%;background:radial-gradient(circle at 35% 30%,#9fe9ff,#7c5cff 55%,#1a1f5c);box-shadow:0 0 30px #42d7ff88;transition:transform .2s}
   #superAgentEl .orbe.parle{animation:saP 0.7s ease-in-out infinite alternate}@keyframes saP{to{transform:scale(1.12);box-shadow:0 0 60px #c86bff}}
   #superAgentEl .fil{overflow:auto;min-height:80px;max-height:40vh;font-size:14px;display:flex;flex-direction:column;gap:6px}
   #superAgentEl .fil div{padding:6px 10px;border-radius:12px;background:#151b4a}#superAgentEl .fil div.moi{align-self:flex-end;background:#2a2470}</style>
   <div class="bx"><b>🤖 ${esc(a.nom||'Super agent')}</b><div class="orbe"></div><p class="aide" id="saEtat">Connexion à ElevenLabs…</p><div class="fil" id="saFil"></div>
   <div style="display:flex;gap:8px;justify-content:flex-end"><button class="btn" id="saFin">Raccrocher</button></div></div>`;
  document.body.appendChild(o);
  const etat=t=>{const e=o.querySelector('#saEtat');if(e)e.textContent=t},fil=(t,moi)=>{const f=o.querySelector('#saFil');if(!f)return;const x=document.createElement('div');if(moi)x.className='moi';x.textContent=t;f.appendChild(x);f.scrollTop=f.scrollHeight};
  const fermer=async()=>{try{_convEl&&await _convEl.endSession()}catch(e){}_convEl=null;o.remove()};
  o.querySelector('#saFin').onclick=fermer;
  try{
    const j=await elevenGet('/v1/convai/conversation/get-signed-url?agent_id='+encodeURIComponent(a.id));
    if(!j.signed_url)throw new Error('ElevenLabs n\'a pas donné d\'adresse de conversation');
    try{await navigator.mediaDevices.getUserMedia({audio:true})}catch(e){throw new Error('Micro refusé : autorise le micro pour parler à ton agent')}
    etat('Je charge le module ElevenLabs…');
    if(!window.ElevenLabsClient)await new Promise((ok,ko)=>{const sc=document.createElement('script');sc.src='vendor/elevenlabs/elevenlabs-client-1.42.0.iife.js';sc.onload=ok;sc.onerror=()=>ko(new Error('module ElevenLabs introuvable'));document.head.appendChild(sc)});
    const mod=window.ElevenLabsClient;
    if(!document.body.contains(o))return;
    _convEl=await mod.Conversation.startSession({signedUrl:j.signed_url,connectionType:'websocket',
      onConnect:()=>etat('Connecté. Parle, ton agent t\'écoute.'),
      onDisconnect:()=>etat('Conversation terminée.'),
      onError:e=>etat('Erreur : '+(e&&e.message||e)),
      onModeChange:m=>{const s=m&&m.mode;o.querySelector('.orbe')?.classList.toggle('parle',s==='speaking');etat(s==='speaking'?'Ton agent parle…':'Je t\'écoute…')},
      onMessage:m=>{if(m&&m.message)fil(m.message,m.source==='user')}});
  }catch(e){etat('✗ '+e.message)}
}

{
  const _mrEl=window.majReglages;
  window.majReglages=function(){const r=_mrEl.apply(this,arguments);try{const z=document.querySelector('#v-reglages .plein')||document.getElementById('v-reglages');if(z){const o=document.getElementById('reglEleven');if(o)o.remove();
    const x10=document.getElementById('reglX10');const tmp=document.createElement('div');reglagesEleven(tmp);const el=tmp.firstChild;if(x10)x10.parentNode.insertBefore(el,x10);else z.appendChild(el);
    if(!document.getElementById('reglBuste')){const bz=document.createElement('div');bz.id='reglBuste';bz.innerHTML=`<h3>🧍 Clipia à l'écran</h3><div class="carte-m ${busteActif()?'on':''}" style="cursor:pointer"><span class="r"></span><div><b>Clipia en buste avec la sphère au nombril</b><span>La sphère s'ouvre et elle dit « Je t'écoute » quand c'est ton tour, et disparaît pendant qu'elle répond.</span></div></div>`;
      bz.querySelector('.carte-m').onclick=e=>{const v=!busteActif();M.ecrire('busteClipia',v);e.currentTarget.classList.toggle('on',v)};el.parentNode.insertBefore(bz,el)}
    const seg=document.getElementById('rxVm');if(seg&&!seg.querySelector('[data-v="elevenlabs"]')){const b=document.createElement('button');b.className='btn'+(lireCCi().voixMoteur==='elevenlabs'?' p':'');b.dataset.v='elevenlabs';b.textContent='🎙 Ma voix ElevenLabs';
      b.onclick=e=>{e.stopPropagation();seg.querySelectorAll('button').forEach(x=>x.classList.toggle('p',x===b));const on=el.querySelector('[data-el="on"]');if(lireCCi().voixMoteur!=='elevenlabs'&&on)on.click();el.scrollIntoView({behavior:'smooth',block:'start'})};
      seg.appendChild(b);if(lireCCi().voixMoteur==='elevenlabs')seg.querySelectorAll('button').forEach(x=>x.classList.toggle('p',x===b));seg.querySelectorAll('button:not([data-v="elevenlabs"])').forEach(x=>x.addEventListener('click',()=>{b.classList.remove('p');const on=el.querySelector('[data-el="on"]');if(on)on.classList.remove('on')}))}}}catch(e){}return r};
}

/* ── parler et attendre la fin ─────────────────────────────────────────── */
let _jetonDire=0;
const modeVoix=()=>lireCCi().voixMoteur||'navigateur';
/* ═══ EXPRESSIONS : joie, tristesse, mélancolie, moquerie, surprise, tendresse ═══
   Avec des clips intro/expr-<émotion>.mp4 (à générer), ils remplacent ces effets. */
function emotionDe(t){
  t=String(t||'').toLowerCase();
  if(/haha|😏|tu crois|vraiment \?|sérieusement|ben voyons|petit malin/.test(t))return 'moqueuse';
  if(/désolé|dommage|triste|hélas|malheureusement|😢/.test(t))return 'triste';
  if(/souvenir|autrefois|parfois|nostalg|mélancol|il y a longtemps/.test(t))return 'melancolie';
  if(/waouh|oh !|incroyable|quoi \?|!\?|surprise/.test(t))return 'surprise';
  if(/merci|je t'aime|doux|tendre|avec plaisir/.test(t))return 'tendre';
  if(/!|super|génial|parfait|bravo|bienvenue|bonjour|c'est parti|ravie|🎉|😀/.test(t))return 'joie';
  return 'neutre';
}
const EMOS=['joie','triste','melancolie','moqueuse','surprise','tendre','neutre'];
let _emoT=0;
function appliquerEmotion(e){
  document.querySelectorAll('.cg,#ciMini,#ciBuste,.tpU').forEach(el=>{EMOS.forEach(x=>el.classList.remove('emo-'+x));el.classList.add('emo-'+e)});
  clearTimeout(_emoT);_emoT=setTimeout(()=>{if(!E.parle)appliquerEmotion('neutre')},4500);
}
function dire(t){
  const j=++_jetonDire;try{appliquerEmotion(emotionDe(t))}catch(e){}
  return new Promise(res=>{
    if(!guideVocal()){setTimeout(res,Math.min(7000,1200+t.length*48));return}
    let demarre=false,fini=false,repli=false;const fin=()=>{if(fini)return;fini=true;clearInterval(iv);clearTimeout(tm);res()};
    try{parler(t,{force:true})}catch(e){}
    const debut=Date.now();
    const iv=setInterval(()=>{
      if(j!==_jetonDire)return fin();
      if(E.parle)demarre=true;
      else if(demarre)return fin();
      else if(!repli&&modeVoix()!=='navigateur'&&Date.now()-debut>1600){repli=true;window._voixPerime=window._numVoix;try{parler(t,{force:true,moteur:'navigateur'})}catch(e){}}
      else if(Date.now()-debut>(repli?5200:1600)+(repli?0:Math.min(6000,t.length*45)))return fin();
    },120);
    const tm=setTimeout(fin,t.length*120+25000);
  });
}
const taire=()=>{_jetonDire++;try{stopParole()}catch(e){}};

/* ── effets sonores synthétisés (aucun fichier) ─────────────────────────── */
let _ac=null;
const ac=()=>{try{_ac=_ac||new (window.AudioContext||window.webkitAudioContext)();if(_ac.state==='suspended')_ac.resume()}catch(e){}return _ac};
function sonTransition(duree=3.2){
  const a=ac();if(!a)return;const t0=a.currentTime;
  try{
    const n=a.createBuffer(1,a.sampleRate*duree,a.sampleRate),d=n.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=Math.random()*2-1;
    const src=a.createBufferSource();src.buffer=n;const bp=a.createBiquadFilter();bp.type='bandpass';bp.Q.value=1.4;
    bp.frequency.setValueAtTime(220,t0);bp.frequency.exponentialRampToValueAtTime(3600,t0+duree*.85);
    const g=a.createGain();g.gain.setValueAtTime(0,t0);g.gain.linearRampToValueAtTime(.2,t0+duree*.7);g.gain.linearRampToValueAtTime(0,t0+duree);
    src.connect(bp).connect(g).connect(a.destination);src.start(t0);src.stop(t0+duree);
    const o=a.createOscillator(),go=a.createGain();o.type='sawtooth';o.frequency.setValueAtTime(55,t0);o.frequency.exponentialRampToValueAtTime(220,t0+duree);
    const lp=a.createBiquadFilter();lp.type='lowpass';lp.frequency.value=600;go.gain.setValueAtTime(0,t0);go.gain.linearRampToValueAtTime(.06,t0+duree*.5);go.gain.linearRampToValueAtTime(0,t0+duree);
    o.connect(lp).connect(go).connect(a.destination);o.start(t0);o.stop(t0+duree);
    [523.25,659.25,783.99,1046.5,1318.5,1567.98].forEach((f,i)=>{const s=a.createOscillator(),gg=a.createGain();s.type='sine';s.frequency.value=f;const ts=t0+.25+i*duree*.13;
      gg.gain.setValueAtTime(0,ts);gg.gain.linearRampToValueAtTime(.045,ts+.04);gg.gain.exponentialRampToValueAtTime(.0005,ts+1);s.connect(gg).connect(a.destination);s.start(ts);s.stop(ts+1.1)});
  }catch(e){}
}
function sonDing(){const a=ac();if(!a)return;const t0=a.currentTime;try{[880,1318.5,1760].forEach((f,i)=>{const o=a.createOscillator(),g=a.createGain();o.type='sine';o.frequency.value=f;const ts=t0+i*.07;g.gain.setValueAtTime(0,ts);g.gain.linearRampToValueAtTime(.1,ts+.02);g.gain.exponentialRampToValueAtTime(.0005,ts+1.3);o.connect(g).connect(a.destination);o.start(ts);o.stop(ts+1.4)})}catch(e){}}
function sonPop(i=0){const a=ac();if(!a)return;const t0=a.currentTime;try{const o=a.createOscillator(),g=a.createGain();o.type='triangle';o.frequency.setValueAtTime(420+i*90,t0);o.frequency.exponentialRampToValueAtTime(900+i*120,t0+.12);g.gain.setValueAtTime(.12,t0);g.gain.exponentialRampToValueAtTime(.0005,t0+.3);o.connect(g).connect(a.destination);o.start(t0);o.stop(t0+.32)}catch(e){}}
function sonBulle(){const a=ac();if(!a)return;const t0=a.currentTime;try{const o=a.createOscillator(),g=a.createGain();o.type='sine';o.frequency.setValueAtTime(700,t0);o.frequency.exponentialRampToValueAtTime(1150,t0+.08);g.gain.setValueAtTime(.05,t0);g.gain.exponentialRampToValueAtTime(.0005,t0+.18);o.connect(g).connect(a.destination);o.start(t0);o.stop(t0+.2)}catch(e){}}
const ICONES_SI={"apple": "M12.152 6.896c-.948 0-2.415-1.078-3.96-1.04-2.04.027-3.91 1.183-4.961 3.014-2.117 3.675-.546 9.103 1.519 12.09 1.013 1.454 2.208 3.09 3.792 3.039 1.52-.065 2.09-.987 3.935-.987 1.831 0 2.35.987 3.96.948 1.637-.026 2.676-1.48 3.676-2.948 1.156-1.688 1.636-3.325 1.662-3.415-.039-.013-3.182-1.221-3.22-4.857-.026-3.04 2.48-4.494 2.597-4.559-1.429-2.09-3.623-2.324-4.39-2.376-2-.156-3.675 1.09-4.61 1.09zM15.53 3.83c.843-1.012 1.4-2.427 1.245-3.83-1.207.052-2.662.805-3.532 1.818-.78.896-1.454 2.338-1.273 3.714 1.338.104 2.715-.688 3.559-1.701", "android": "M18.4395 5.5586c-.675 1.1664-1.352 2.3318-2.0274 3.498-.0366-.0155-.0742-.0286-.1113-.043-1.8249-.6957-3.484-.8-4.42-.787-1.8551.0185-3.3544.4643-4.2597.8203-.084-.1494-1.7526-3.021-2.0215-3.4864a1.1451 1.1451 0 0 0-.1406-.1914c-.3312-.364-.9054-.4859-1.379-.203-.475.282-.7136.9361-.3886 1.5019 1.9466 3.3696-.0966-.2158 1.9473 3.3593.0172.031-.4946.2642-1.3926 1.0177C2.8987 12.176.452 14.772 0 18.9902h24c-.119-1.1108-.3686-2.099-.7461-3.0683-.7438-1.9118-1.8435-3.2928-2.7402-4.1836a12.1048 12.1048 0 0 0-2.1309-1.6875c.6594-1.122 1.312-2.2559 1.9649-3.3848.2077-.3615.1886-.7956-.0079-1.1191a1.1001 1.1001 0 0 0-.8515-.5332c-.5225-.0536-.9392.3128-1.0488.5449zm-.0391 8.461c.3944.5926.324 1.3306-.1563 1.6503-.4799.3197-1.188.0985-1.582-.4941-.3944-.5927-.324-1.3307.1563-1.6504.4727-.315 1.1812-.1086 1.582.4941zM7.207 13.5273c.4803.3197.5506 1.0577.1563 1.6504-.394.5926-1.1038.8138-1.584.4941-.48-.3197-.5503-1.0577-.1563-1.6504.4008-.6021 1.1087-.8106 1.584-.4941z", "linux": "M12.504 0c-.155 0-.315.008-.48.021-4.226.333-3.105 4.807-3.17 6.298-.076 1.092-.3 1.953-1.05 3.02-.885 1.051-2.127 2.75-2.716 4.521-.278.832-.41 1.684-.287 2.489a.424.424 0 00-.11.135c-.26.268-.45.6-.663.839-.199.199-.485.267-.797.4-.313.136-.658.269-.864.68-.09.189-.136.394-.132.602 0 .199.027.4.055.536.058.399.116.728.04.97-.249.68-.28 1.145-.106 1.484.174.334.535.47.94.601.81.2 1.91.135 2.774.6.926.466 1.866.67 2.616.47.526-.116.97-.464 1.208-.946.587-.003 1.23-.269 2.26-.334.699-.058 1.574.267 2.577.2.025.134.063.198.114.333l.003.003c.391.778 1.113 1.132 1.884 1.071.771-.06 1.592-.536 2.257-1.306.631-.765 1.683-1.084 2.378-1.503.348-.199.629-.469.649-.853.023-.4-.2-.811-.714-1.376v-.097l-.003-.003c-.17-.2-.25-.535-.338-.926-.085-.401-.182-.786-.492-1.046h-.003c-.059-.054-.123-.067-.188-.135a.357.357 0 00-.19-.064c.431-1.278.264-2.55-.173-3.694-.533-1.41-1.465-2.638-2.175-3.483-.796-1.005-1.576-1.957-1.56-3.368.026-2.152.236-6.133-3.544-6.139zm.529 3.405h.013c.213 0 .396.062.584.198.19.135.33.332.438.533.105.259.158.459.166.724 0-.02.006-.04.006-.06v.105a.086.086 0 01-.004-.021l-.004-.024a1.807 1.807 0 01-.15.706.953.953 0 01-.213.335.71.71 0 00-.088-.042c-.104-.045-.198-.064-.284-.133a1.312 1.312 0 00-.22-.066c.05-.06.146-.133.183-.198.053-.128.082-.264.088-.402v-.02a1.21 1.21 0 00-.061-.4c-.045-.134-.101-.2-.183-.333-.084-.066-.167-.132-.267-.132h-.016c-.093 0-.176.03-.262.132a.8.8 0 00-.205.334 1.18 1.18 0 00-.09.4v.019c.002.089.008.179.02.267-.193-.067-.438-.135-.607-.202a1.635 1.635 0 01-.018-.2v-.02a1.772 1.772 0 01.15-.768c.082-.22.232-.406.43-.533a.985.985 0 01.594-.2zm-2.962.059h.036c.142 0 .27.048.399.135.146.129.264.288.344.465.09.199.14.4.153.667v.004c.007.134.006.2-.002.266v.08c-.03.007-.056.018-.083.024-.152.055-.274.135-.393.2.012-.09.013-.18.003-.267v-.015c-.012-.133-.04-.2-.082-.333a.613.613 0 00-.166-.267.248.248 0 00-.183-.064h-.021c-.071.006-.13.04-.186.132a.552.552 0 00-.12.27.944.944 0 00-.023.33v.015c.012.135.037.2.08.334.046.134.098.2.166.268.01.009.02.018.034.024-.07.057-.117.07-.176.136a.304.304 0 01-.131.068 2.62 2.62 0 01-.275-.402 1.772 1.772 0 01-.155-.667 1.759 1.759 0 01.08-.668 1.43 1.43 0 01.283-.535c.128-.133.26-.2.418-.2zm1.37 1.706c.332 0 .733.065 1.216.399.293.2.523.269 1.052.468h.003c.255.136.405.266.478.399v-.131a.571.571 0 01.016.47c-.123.31-.516.643-1.063.842v.002c-.268.135-.501.333-.775.465-.276.135-.588.292-1.012.267a1.139 1.139 0 01-.448-.067 3.566 3.566 0 01-.322-.198c-.195-.135-.363-.332-.612-.465v-.005h-.005c-.4-.246-.616-.512-.686-.71-.07-.268-.005-.47.193-.6.224-.135.38-.271.483-.336.104-.074.143-.102.176-.131h.002v-.003c.169-.202.436-.47.839-.601.139-.036.294-.065.466-.065zm2.8 2.142c.358 1.417 1.196 3.475 1.735 4.473.286.534.855 1.659 1.102 3.024.156-.005.33.018.513.064.646-1.671-.546-3.467-1.089-3.966-.22-.2-.232-.335-.123-.335.59.534 1.365 1.572 1.646 2.757.13.535.16 1.104.021 1.67.067.028.135.06.205.067 1.032.534 1.413.938 1.23 1.537v-.043c-.06-.003-.12 0-.18 0h-.016c.151-.467-.182-.825-1.065-1.224-.915-.4-1.646-.336-1.77.465-.008.043-.013.066-.018.135-.068.023-.139.053-.209.064-.43.268-.662.669-.793 1.187-.13.533-.17 1.156-.205 1.869v.003c-.02.334-.17.838-.319 1.35-1.5 1.072-3.58 1.538-5.348.334a2.645 2.645 0 00-.402-.533 1.45 1.45 0 00-.275-.333c.182 0 .338-.03.465-.067a.615.615 0 00.314-.334c.108-.267 0-.697-.345-1.163-.345-.467-.931-.995-1.788-1.521-.63-.4-.986-.87-1.15-1.396-.165-.534-.143-1.085-.015-1.645.245-1.07.873-2.11 1.274-2.763.107-.065.037.135-.408.974-.396.751-1.14 2.497-.122 3.854a8.123 8.123 0 01.647-2.876c.564-1.278 1.743-3.504 1.836-5.268.048.036.217.135.289.202.218.133.38.333.59.465.21.201.477.335.876.335.039.003.075.006.11.006.412 0 .73-.134.997-.268.29-.134.52-.334.74-.4h.005c.467-.135.835-.402 1.044-.7zm2.185 8.958c.037.6.343 1.245.882 1.377.588.134 1.434-.333 1.791-.765l.211-.01c.315-.007.577.01.847.268l.003.003c.208.199.305.53.391.876.085.4.154.78.409 1.066.486.527.645.906.636 1.14l.003-.007v.018l-.003-.012c-.015.262-.185.396-.498.595-.63.401-1.746.712-2.457 1.57-.618.737-1.37 1.14-2.036 1.191-.664.053-1.237-.2-1.574-.898l-.005-.003c-.21-.4-.12-1.025.056-1.69.176-.668.428-1.344.463-1.897.037-.714.076-1.335.195-1.814.12-.465.308-.797.641-.984l.045-.022zm-10.814.049h.01c.053 0 .105.005.157.014.376.055.706.333 1.023.752l.91 1.664.003.003c.243.533.754 1.064 1.189 1.637.434.598.77 1.131.729 1.57v.006c-.057.744-.48 1.148-1.125 1.294-.645.135-1.52.002-2.395-.464-.968-.536-2.118-.469-2.857-.602-.369-.066-.61-.2-.723-.4-.11-.2-.113-.602.123-1.23v-.004l.002-.003c.117-.334.03-.752-.027-1.118-.055-.401-.083-.71.043-.94.16-.334.396-.4.69-.533.294-.135.64-.202.915-.47h.002v-.002c.256-.268.445-.601.668-.838.19-.201.38-.336.663-.336zm7.159-9.074c-.435.201-.945.535-1.488.535-.542 0-.97-.267-1.28-.466-.154-.134-.28-.268-.373-.335-.164-.134-.144-.333-.074-.333.109.016.129.134.199.2.096.066.215.2.36.333.292.2.68.467 1.167.467.485 0 1.053-.267 1.398-.466.195-.135.445-.334.648-.467.156-.136.149-.267.279-.267.128.016.034.134-.147.332a8.097 8.097 0 01-.69.468zm-1.082-1.583V5.64c-.006-.02.013-.042.029-.05.074-.043.18-.027.26.004.063 0 .16.067.15.135-.006.049-.085.066-.135.066-.055 0-.092-.043-.141-.068-.052-.018-.146-.008-.163-.065zm-.551 0c-.02.058-.113.049-.166.066-.047.025-.086.068-.14.068-.05 0-.13-.02-.136-.068-.01-.066.088-.133.15-.133.08-.031.184-.047.259-.005.019.009.036.03.03.05v.02h.003z"};
/* ── fond animé plein écran : aurores boréales + arborescences + étoiles ── */
const FOND={cv:null,x:null,w:0,h:0,on:false,arbres:[],etoiles:[],t0:0};
function fondInit(){
  if(FOND.cv)return;const c=document.createElement('canvas');c.id='ciFond';document.body.appendChild(c);FOND.cv=c;FOND.x=c.getContext('2d');
  const taille=()=>{const mobile=Math.min(innerWidth,innerHeight)<700||/Android|iPhone|iPad/.test(navigator.userAgent);const d=mobile?.5:Math.min(1,devicePixelRatio||1);FOND.w=c.width=innerWidth*d;FOND.h=c.height=innerHeight*d;FOND.d=d;
    FOND.etoiles=Array.from({length:Math.round(innerWidth*innerHeight/9000)},()=>({x:Math.random(),y:Math.random(),r:Math.random()*1.4+.3,p:Math.random()*6.28}))};
  taille();addEventListener('resize',taille);
}
/* arborescence calculée d'avance : elle pousse à vitesse régulière, sans hasard image par image */
function nouvelArbre(t){
  const W=FOND.w,H=FOND.h,d=FOND.d,cote=FOND.cote=((FOND.cote||0)+1)%4;
  const [x,y,a]=cote===0?[W*(.15+.7*Math.random()),H+4,-Math.PI/2]:cote===1?[W+4,H*(.2+.6*Math.random()),Math.PI]:cote===2?[W*(.15+.7*Math.random()),-4,Math.PI/2]:[-4,H*(.2+.6*Math.random()),0];
  const hue=[265,195,160,320,220][FOND.nb=(FOND.nb||0)+1,FOND.nb%5],br=[];
  const pousse=(x,y,a,len,g,t0)=>{const pts=[[x,y]],c=(Math.random()-.5)*.012,pas=5*d,n=Math.max(4,Math.round(len/pas));
    for(let i=1;i<=n;i++){a+=c;x+=Math.cos(a)*pas;y+=Math.sin(a)*pas;pts.push([x,y])}
    br.push({pts,g,t0,dur:n*pas/(55*d)});
    if(g<3)for(const f of [.4,.72]){const k=Math.round(n*f),s=Math.random()<.5?-1:1;pousse(pts[k][0],pts[k][1],a-c*(n-k)+s*(.45+Math.random()*.35),len*.62,g+1,t0+k*pas/(55*d))}};
  pousse(x,y,a,(110+Math.random()*80)*d,0,0);
  return{br,hue,ne:t,vie:9};
}
function fondDessiner(now){
  if(!FOND.on)return;const x=FOND.x,W=FOND.w,H=FOND.h,t=(now-FOND.t0)/1000,d=FOND.d;
  const dt=Math.min(.05,Math.max(0,t-(FOND.tp||t)));FOND.tp=t;
  x.globalCompositeOperation='source-over';
  if(!FOND.bg||FOND.bgW!==W||FOND.bgH!==H){FOND.bg=x.createLinearGradient(0,0,0,H);FOND.bg.addColorStop(0,'#05061a');FOND.bg.addColorStop(.6,'#0a0c26');FOND.bg.addColorStop(1,'#080a1c');FOND.bgW=W;FOND.bgH=H}
  x.fillStyle=FOND.bg;x.fillRect(0,0,W,H);
  /* étoiles qui scintillent doucement */
  x.fillStyle='#dce1ff';
  for(const e of FOND.etoiles){x.globalAlpha=.3+.5*(.5+.5*Math.sin(t*1.1+e.p));x.fillRect(e.x*W,e.y*H,e.r*d*1.6,e.r*d*1.6)}
  x.globalAlpha=1;
  /* niveau de voix lissé (pas de sauts) */
  const cible=E.parle?(window._nivVoix!=null?window._nivVoix:.55+.15*Math.sin(t*5.2)):0;
  FOND.niv=(FOND.niv||0)+(cible-(FOND.niv||0))*Math.min(1,dt*6);const NV=FOND.niv;
  /* aurores : rubans lents et réguliers */
  x.globalCompositeOperation='lighter';
  const rubans=[[150,.22,.8,0],[275,.4,.6,2],[195,.58,.9,4],[320,.76,.7,1],[230,.9,.75,3]];
  for(const [hue,yb,vit,ph] of rubans){
    const yc=H*(yb+.05*Math.sin(t*.2*vit+ph));
    for(let k=0;k<(d<1?1:2);k++){
      x.beginPath();const amp=H*(.05+.03*k)*(1+NV*.9),ep=H*(.09+.03*Math.sin(t*.4+ph+k));
      for(let i=0;i<=32;i++){const px=i/32*W;const py=yc+Math.sin(i/32*6.283*(1.1+k*.3)+t*vit*.8+ph)*amp;i?x.lineTo(px,py):x.moveTo(px,py)}
      for(let i=32;i>=0;i--){const px=i/32*W;const py=yc+ep+Math.sin(i/32*6.283*(1.1+k*.3)+t*vit*.8+ph+.6)*amp;x.lineTo(px,py)}
      x.closePath();const g=x.createLinearGradient(0,yc-amp,0,yc+ep+amp),h2=(hue+20*Math.sin(t*.25+k))%360;
      g.addColorStop(0,`hsla(${h2},95%,60%,0)`);g.addColorStop(.45,`hsla(${h2},95%,62%,${(.14-k*.04)*(1+NV*.6)})`);g.addColorStop(1,`hsla(${h2+40},95%,55%,0)`);
      x.fillStyle=g;x.fill();
    }
  }
  /* ondes de voix : lisses, proportionnelles à la parole */
  if(NV>.02){
    for(let k=0;k<3;k++){
      const yc=H*(.5+.12*(k-1)),hue=(190+k*55)%360;x.beginPath();
      for(let i=0;i<=60;i++){const u=i/60,env=Math.sin(u*Math.PI);const py=yc+env*NV*H*.05*Math.sin(u*22+t*8+k*2);i?x.lineTo(u*W,py):x.moveTo(u*W,py)}
      x.strokeStyle=`hsla(${hue},100%,70%,${.12+NV*.35})`;x.lineWidth=(1.4+NV*1.6)*d;x.stroke()}
    FOND.tAnn=(FOND.tAnn||0)+dt;if(FOND.tAnn>.7){FOND.tAnn=0;(FOND.anneaux=FOND.anneaux||[]).push({r:0,h:200+((FOND.anneaux.length*47)%140)})}
  }
  if(FOND.anneaux&&FOND.anneaux.length){const cx=W/2,cy=H*.34,R=Math.max(W,H)*.7;
    FOND.anneaux=FOND.anneaux.filter(a=>{a.r+=dt*180*d;const al=Math.max(0,1-a.r/R);x.strokeStyle=`hsla(${a.h},100%,70%,${al*.4})`;x.lineWidth=1.6*d;x.beginPath();x.arc(cx,cy,a.r,0,6.283);x.stroke();return al>0})}
  /* arborescences (10.6, plus fines et plus fluides) : 4 au plus, un seul trait fin, pointe interpolée au sous-pixel */
  x.globalCompositeOperation='source-over';
  FOND.tArb=(FOND.tArb||0)+dt;if(FOND.tArb>1.6&&FOND.arbres.length<4){FOND.tArb=0;FOND.arbres.push(nouvelArbre(t))}
  x.lineCap='round';x.lineJoin='round';
  FOND.arbres=FOND.arbres.filter(ar=>{
    const age=t-ar.ne,fade=age<.8?age/.8:age>ar.vie-2?Math.max(0,(ar.vie-age)/2):1;
    for(const b of ar.br){const p=(age-b.t0)/b.dur;if(p<=0)continue;const L=b.pts.length-1,f=Math.min(1,p)*L,n=Math.floor(f),r=f-n;
      x.beginPath();x.moveTo(b.pts[0][0],b.pts[0][1]);for(let i=1;i<=n;i++)x.lineTo(b.pts[i][0],b.pts[i][1]);
      if(n<L){const a=b.pts[n],c=b.pts[n+1];x.lineTo(a[0]+(c[0]-a[0])*r,a[1]+(c[1]-a[1])*r)}
      x.strokeStyle=`hsla(${ar.hue+b.g*12},95%,${68+b.g*4}%,${(.55-b.g*.08)*fade})`;x.lineWidth=Math.max(.45,(1.5-b.g*.25))*d*2;x.stroke()}
    return age<ar.vie;
  });
  const intro=document.getElementById('introX10'),as=document.getElementById('assist');
  const besoin=(intro&&intro.classList.contains('on'))||(FOND.cv.classList.contains('sousAssist')&&as&&as.classList.contains('on'));
  if(!besoin){fondStop();return}
  requestAnimationFrame(fondDessiner);
}
function fondStart(sousAssist){
  fondInit();FOND.cv.classList.toggle('sousAssist',!!sousAssist);document.body.classList.toggle('ciAssistFond',!!sousAssist);
  FOND.cv.classList.add('on');if(!FOND.on){FOND.on=true;FOND.t0=performance.now();requestAnimationFrame(fondDessiner)}
}
function fondStop(){FOND.on=false;if(FOND.cv)FOND.cv.classList.remove('on','sousAssist');document.body.classList.remove('ciAssistFond');miniOff()}

/* ═══ STYLES ═══════════════════════════════════════════════════════════════ */
{
  const st=document.createElement('style');
  st.textContent=`
#ciFond{position:fixed;inset:0;width:100vw;height:100vh;z-index:260;pointer-events:none;display:none}
#ciFond.on{display:block}#ciFond.sousAssist{z-index:49}
body.ciAssistFond #assist{background:rgba(8,10,28,.6)!important}
#introX10 video:not(.joue),#ciMini video:not(.joue){visibility:hidden}
#introX10{position:fixed;inset:0;z-index:261;display:none;flex-direction:column;color:#eef0ff;overflow:hidden;user-select:none;-webkit-user-select:none;font-family:Inter,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}
#introX10.on{display:flex}
#introX10 .ih{position:relative;z-index:5;display:flex;align-items:center;justify-content:space-between;padding:calc(var(--haut,0px) + 10px) 14px 4px}
#introX10 .marque{display:flex;align-items:center;gap:8px;font-weight:700;font-size:14px}
#introX10 .marque i{width:20px;height:20px;border-radius:6px;background:linear-gradient(135deg,#ff4fd8,#7c5cff,#42d7ff);display:inline-block;box-shadow:inset 0 0 0 4px #10122e}
#introX10 .ih .bt{display:flex;gap:6px}
#introX10 .ih button{background:#11153acc;border:1px solid #2a3070;color:#eef0ff;border-radius:999px;padding:7px 13px;font-size:13px;cursor:pointer}
#introX10 .scene{position:relative;z-index:2;flex:1;display:flex;flex-direction:column;align-items:center;justify-content:flex-start;padding:4px 12px 0;min-height:0}
#introX10 h1.titre{font-size:clamp(20px,5.2vw,40px);font-weight:800;text-align:center;margin:6px 0 4px;text-shadow:0 0 18px #7c5cffaa,0 0 4px #42d7ff88;letter-spacing:.2px}
#introX10 .sur{font-size:12px;letter-spacing:2px;color:#9fdcff;text-transform:uppercase;text-align:center;margin-top:4px}
#introX10 .legende.avecMini{padding-left:calc(clamp(78px,18vw,120px) + 6px);text-align:left}
#introX10 .legende{position:relative;z-index:4;margin:8px auto 4px;max-width:min(92vw,760px);background:#0b0f2ee6;border:1px solid #2b3a7a;border-radius:14px;padding:10px 16px;font-size:clamp(14px,3.6vw,22px);text-align:center;min-height:1.5em;box-shadow:0 0 30px #42d7ff22}
#introX10 .points{position:relative;z-index:4;display:flex;gap:8px;justify-content:center;margin:6px 0 calc(var(--bas,0px) + 12px)}
#introX10 .points i{width:12px;height:12px;border-radius:50%;border:1.5px solid #42d7ff;opacity:.8}#introX10 .points i.on{background:#42d7ff;box-shadow:0 0 10px #42d7ff;width:16px;height:16px;margin-top:-2px}

/* Clipia en grand */
.cg{position:relative;width:min(94vw,56vh,600px);aspect-ratio:540/480;margin:4px auto 0}
.cg .cadre{position:absolute;inset:0;overflow:hidden;-webkit-mask:radial-gradient(70% 78% at 50% 45%,#000 55%,transparent 80%);mask:radial-gradient(70% 78% at 50% 45%,#000 55%,transparent 80%);transition:filter .6s,transform .6s}
.cg.emo-joie .cadre{filter:brightness(1.12) saturate(1.3) hue-rotate(-12deg);transform:scale(1.03) translateY(-1%)}
.cg.emo-joie .neons{filter:hue-rotate(40deg) brightness(1.3)}
.cg.emo-triste .cadre{filter:saturate(.55) brightness(.85) hue-rotate(18deg);transform:translateY(2%) rotate(1.5deg)}
.cg.emo-triste .paupiere{transform:scaleY(.38)!important}.cg.emo-triste .neons{filter:saturate(.4);opacity:.6}
.cg.emo-melancolie .cadre{filter:saturate(.8) brightness(.92) hue-rotate(35deg);transform:rotate(-2deg) translateX(-1%)}
.cg.emo-melancolie .paupiere{transform:scaleY(.25)!important}.cg.emo-melancolie .neons i{animation-duration:16s!important}
.cg.emo-moqueuse .cadre{filter:saturate(1.2) contrast(1.08);transform:rotate(-4deg) scale(1.02)}
.cg.emo-moqueuse .paupiere.d{transform:scaleY(.55)!important}
.cg.emo-surprise .cadre{filter:brightness(1.18);transform:scale(1.07)}.cg.emo-surprise .neons i{animation-duration:1.6s!important}
.cg.emo-tendre .cadre{filter:saturate(1.15) hue-rotate(-30deg) brightness(1.05);transform:rotate(2deg)}
.cg.emo-tendre .paupiere{transform:scaleY(.18)!important}
#ciMini.emo-joie img,#ciBuste.emo-joie .cadre img{filter:brightness(1.12) saturate(1.3)}
#ciMini.emo-triste img,#ciBuste.emo-triste .cadre img{filter:saturate(.55) brightness(.85)}
#ciMini.emo-moqueuse img,#ciBuste.emo-moqueuse .cadre{transform:rotate(-4deg)}
.cg .aur{position:absolute;inset:-30% -40%;pointer-events:none;z-index:-1;filter:blur(28px);opacity:.9;mix-blend-mode:screen}
.cg .aur i{position:absolute;inset:0;border-radius:50%;background:conic-gradient(from 0deg,#ff4fd800,#ff4fd8aa,#7c5cff00,#42d7ffaa,#43e6a800,#c86bffaa,#ff4fd800);animation:ciTourne 9s linear infinite;-webkit-mask:radial-gradient(closest-side,transparent 35%,#000 55%,transparent 75%);mask:radial-gradient(closest-side,transparent 35%,#000 55%,transparent 75%)}
.cg .aur i:nth-child(2){inset:10% 0;animation-duration:14s;animation-direction:reverse;opacity:.8;transform:scaleY(.6)}
.cg .aur i:nth-child(3){inset:-8% 12%;animation-duration:6s;opacity:.6}
.cg.parle .aur{animation:ciPouls .5s ease-in-out infinite alternate}
@keyframes ciPouls{to{opacity:1;transform:scale(1.06)}}
.cg video,.cg img.fixe{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
.cg .cadre img.fixe{z-index:1}.cg .cadre video{z-index:2}.cg canvas.levres,#ciBuste canvas.levres{position:absolute;inset:0;width:100%;height:100%;z-index:2;pointer-events:none}.cg .cadre .paupiere{z-index:3}
.cg .paupiere{position:absolute;border-radius:50% 50% 45% 45%;background:linear-gradient(#3e4d7e,#28345c 70%,#0b1030);transform-origin:50% 0;transform:scaleY(0);opacity:.97}
.cg .paupiere.g{left:36.2%;top:39.6%;width:8.6%;height:6%}.cg .paupiere.d{left:55.4%;top:39.6%;width:8.8%;height:6%}
.cg.cligne .paupiere{animation:ciPaup .22s ease-in-out}
@keyframes ciPaup{50%{transform:scaleY(1)}}
.cg .neons{position:absolute;inset:-22%;pointer-events:none}
.cg .neons i{position:absolute;inset:0;border-radius:50%;border:2px solid transparent}
.cg .neons i:nth-child(1){border-top-color:#ff4fd8;border-left-color:#7c5cff;animation:ciTourne 7s linear infinite,ciTeinte 6s linear infinite;filter:drop-shadow(0 0 8px #ff4fd8)}
.cg .neons i:nth-child(2){inset:7%;border-bottom-color:#42d7ff;border-right-color:#43e6a8;animation:ciTourne 4.5s linear infinite reverse,ciTeinte 9s linear infinite;filter:drop-shadow(0 0 8px #42d7ff)}
.cg .neons i:nth-child(3){inset:14%;border:2px dashed #7c5cff99;animation:ciTourne 12s linear infinite}
.cg .neons i:nth-child(4){inset:-4%;background:conic-gradient(from 0deg,#7c5cff00,#ff4fd855,#42d7ff00,#43e6a855,#7c5cff00);-webkit-mask:radial-gradient(circle,transparent 64%,#000 66%,#000 69%,transparent 71%);mask:radial-gradient(circle,transparent 64%,#000 66%,#000 69%,transparent 71%);animation:ciTourne 5s linear infinite,ciTeinte 7s linear infinite}
.cg .neons b{position:absolute;inset:3%;animation:ciTourne 6s linear infinite}
.cg .neons b::before,.cg .neons b::after{content:'';position:absolute;width:12px;height:12px;border-radius:50%;background:#42d7ff;box-shadow:0 0 16px #42d7ff;top:-6px;left:calc(50% - 6px)}
.cg .neons b::after{background:#ff4fd8;box-shadow:0 0 16px #ff4fd8;top:auto;bottom:-6px}
@keyframes ciTourne{to{transform:rotate(360deg)}}
@keyframes ciTeinte{to{filter:hue-rotate(360deg) drop-shadow(0 0 8px #7c5cff)}}
.cg svg.bras{position:absolute;left:-55.6%;top:-20.8%;width:211.1%;height:145.8%;pointer-events:none;overflow:visible}
.cg svg.bras g{transition:transform .55s cubic-bezier(.45,.1,.25,1.15);transform-box:view-box}
.cg svg.bras .main-pointe{display:none}.cg svg.bras.pointeG .bg .main-ouverte,.cg svg.bras.pointeD .bd .main-ouverte{display:none}.cg svg.bras.pointeG .bg .main-pointe,.cg svg.bras.pointeD .bd .main-pointe{display:inline}
.cg .icones{position:absolute;left:0;right:0;bottom:-16%;display:flex;justify-content:center;gap:clamp(8px,2.6vw,22px)}
.cg .icones div{width:clamp(42px,11vw,70px);aspect-ratio:1;border-radius:18px;background:#0e1238e6;border:1px solid #33408a;display:grid;place-items:center;opacity:0;transform:scale(.3) translateY(20px);transition:all .45s cubic-bezier(.2,.9,.3,1.4);box-shadow:0 0 24px #42d7ff33}
.cg .icones div.on{opacity:1;transform:scale(1) translateY(0)}
.cg .icones svg{width:58%;height:58%}
.cg .icones span{position:absolute;bottom:-20px;font-size:11px;color:#c9d4ff}
.cg .icones div{position:relative}
.texte-cg{text-align:center;margin-top:clamp(64px,13vh,120px);min-height:3.2em;max-width:min(92vw,640px)}
.texte-cg b{display:block;font-size:clamp(20px,5vw,34px);letter-spacing:.5px}
.texte-cg span{color:#c9d4ff;font-size:clamp(14px,3.6vw,19px)}
.toucher{position:relative;z-index:6;margin:18px auto 0;font-size:17px;padding:14px 28px;border-radius:999px;border:0;background:linear-gradient(135deg,#7c5cff,#2f8cff);color:#fff;font-weight:700;cursor:pointer;box-shadow:0 0 30px #7c5cff88;animation:ciPulse 1.8s ease-in-out infinite}
@keyframes ciPulse{50%{box-shadow:0 0 50px #42d7ffaa;transform:scale(1.04)}}

/* narratrice (Clipia en petit) */
#ciMini{position:fixed;width:clamp(78px,18vw,120px);aspect-ratio:1;z-index:270;display:none;transition:left .7s cubic-bezier(.3,1.2,.4,1),top .7s cubic-bezier(.3,1.2,.4,1),opacity .4s;cursor:pointer}
#ciMini.on{display:block}
#ciMini .rd{position:absolute;inset:13%;border-radius:50%;overflow:hidden;box-shadow:0 0 24px #7c5cffaa,0 0 0 2px #42d7ff88}
#ciMini video,#ciMini img{width:100%;height:100%;object-fit:cover}
#ciMini .neons{position:absolute;inset:0;pointer-events:none}
#ciMini .neons i{position:absolute;inset:0;border-radius:50%;border:2px solid transparent}
#ciMini .neons i:nth-child(1){border-top-color:#ff4fd8;border-left-color:#7c5cff;animation:ciTourne 4s linear infinite,ciTeinte 6s linear infinite}
#ciMini .neons i:nth-child(2){inset:6%;border-bottom-color:#42d7ff;border-right-color:#43e6a8;animation:ciTourne 2.8s linear infinite reverse}
#ciMini .neons i:nth-child(3){inset:-6%;border:1.5px dashed #42d7ff88;animation:ciTourne 10s linear infinite}
#ciMini .bulle{position:absolute;right:100%;top:8%;margin-right:6px;max-width:min(62vw,280px);background:#0b0f2ef2;border:1px solid #7c5cff;border-radius:14px 14px 4px 14px;padding:8px 12px;font-size:13.5px;color:#eef0ff;opacity:0;transform:scale(.8);transition:all .3s;pointer-events:none;width:max-content}
#ciMini.gauche .bulle{right:auto;left:100%;margin:0 0 0 6px;border-radius:14px 14px 14px 4px}
#ciMini .bulle.on{opacity:1;transform:scale(1)}

/* scènes d'agents (comme dans la vidéo) */
.plateau{position:relative;width:min(96vw,980px);flex:1;min-height:260px;max-height:62vh}
.cl{position:relative;width:100%;height:100%}
.cl .vis{position:absolute;inset:14%;border-radius:50%;overflow:hidden;border:2px solid var(--c);box-shadow:0 0 14px var(--c),0 0 30px color-mix(in srgb,var(--c) 45%,transparent);z-index:2}
.cl .vis img{width:100%;height:100%;object-fit:cover;animation:clRespire 3.2s ease-in-out infinite}
@keyframes clRespire{50%{transform:scale(1.05)}}
.cl .sat{position:absolute;inset:-34% -58%;pointer-events:none;perspective:400px}
.cl .sat.arr{z-index:1;clip-path:inset(0 0 50% 0)}.cl .sat.avt{z-index:3;clip-path:inset(50% 0 0 0)}
.cl .sat i{position:absolute;inset:0;transform:rotateZ(var(--a)) rotateX(74deg);transform-style:preserve-3d}
.cl .sat i svg{width:100%;height:100%;animation:clTour var(--d) linear infinite;filter:drop-shadow(0 0 3px currentColor)}
.cl .sat i.r2{inset:10%}.cl .sat i.r2 svg{animation-direction:reverse}
@keyframes clTour{to{transform:rotate(360deg)}}
.cia .tete{border:none!important;background:none!important}
.cia{position:absolute;transform:translate(-50%,-50%);display:flex;flex-direction:column;align-items:center;transition:all .5s}
.cia .tete{width:clamp(54px,11vw,100px);aspect-ratio:1;border-radius:50%;display:grid;place-items:center;border:1px solid var(--c);box-shadow:0 0 0 0 var(--c);transition:box-shadow .3s,transform .3s;background:radial-gradient(circle,#ffffff08,transparent 70%)}
.cia.grand .tete{width:clamp(60px,13vw,130px);border-width:2px}
.cia.actif .tete{box-shadow:0 0 22px 2px var(--c);transform:scale(1.08)}
.cia .tete svg{width:82%;height:82%}
.cia em{font-style:normal;font-size:clamp(10px,2.4vw,16px);color:#dfe6ff;margin-top:2px;white-space:nowrap}
.bul{position:absolute;max-width:min(46vw,300px);background:#0b0f2ef0;border:1px solid #7c5cff;border-radius:12px;padding:7px 11px;font-size:clamp(11px,2.7vw,15px);line-height:1.3;opacity:0;transform:scale(.7);transition:all .3s cubic-bezier(.2,.9,.3,1.3);z-index:3;box-shadow:0 6px 20px #0008}
.bul.on{opacity:1;transform:scale(1)}
.badge{position:absolute;background:#0c3a2e;border:1px solid #43e6a8;color:#bfffe5;font-size:clamp(9px,2.2vw,12px);border-radius:999px;padding:2px 8px;opacity:0;transition:all .3s;z-index:3;white-space:nowrap}
.badge.on{opacity:1}
.liens{position:absolute;inset:0;width:100%;height:100%;pointer-events:none}
.liens line{stroke:#7c8cff55;stroke-width:1;stroke-dasharray:4 5}
.liens line.on{stroke:#42d7ff;stroke-width:2;stroke-dasharray:none;filter:drop-shadow(0 0 4px #42d7ff)}
.ecran-code{position:absolute;background:#070a20f0;border:1px solid #2b3a7a;border-radius:10px;font:clamp(9px,2.3vw,13px)/1.5 ui-monospace,Menlo,Consolas,monospace;color:#9fe8ff;padding:8px 10px;overflow:hidden}
.ecran-code .t{color:#6c7bb8;font-size:.85em;margin-bottom:4px}
.apercu{position:absolute;background:#0a0e2a;border:1px solid #2b3a7a;border-radius:10px;overflow:hidden;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px;transition:all .5s}
.apercu b{font-size:clamp(12px,3vw,20px)}.apercu .btn-a{background:#42d7ff;color:#04122a;border-radius:999px;padding:3px 12px;font-size:.8em;font-weight:700}
.score{position:absolute;background:#0a0e2acc;border:1px solid #2b3a7a;border-radius:10px;padding:6px 10px;font-size:clamp(10px,2.4vw,13px);min-width:30%}
.score b{display:block}.score .n{font:700 clamp(14px,3.4vw,20px) ui-monospace,monospace;color:#42d7ff}.score small{color:#9aa6d6}

/* téléphone (appli de location) */
.tel{position:absolute;width:clamp(150px,34vw,250px);aspect-ratio:9/18.5;border-radius:30px;background:#05060f;border:3px solid #3b4170;box-shadow:0 0 0 2px #11153a,0 20px 60px #000a,0 0 40px #7c5cff44;overflow:hidden}
.tel::before{content:'';position:absolute;top:8px;left:50%;transform:translateX(-50%);width:34%;height:16px;border-radius:10px;background:#000;z-index:3}
.tel .ecr{position:absolute;inset:0;padding:30px 9px 9px;display:flex;flex-direction:column;gap:7px;background:#fffaf4;color:#2a2233;font-size:clamp(9px,2.1vw,12px);animation:ciGlisse .5s}
@keyframes ciGlisse{from{opacity:0;transform:translateX(30px)}}
.tel .hero{position:relative;height:42%;border-radius:14px;overflow:hidden}
.tel .hero svg{position:absolute;inset:0;width:100%;height:100%;animation:ciZoom 9s ease-in-out infinite alternate}
@keyframes ciZoom{to{transform:scale(1.16) translate(-3%,2%)}}
.tel h4{margin:0;font-size:1.35em;color:#5b2d8a}.tel .doux{color:#8a7d96}
.tel .bouton{background:linear-gradient(135deg,#a855f7,#ec4899);color:#fff;text-align:center;border-radius:12px;padding:8px;font-weight:700}
.tel .ch{display:flex;gap:7px;align-items:center;background:#fff;border-radius:12px;padding:5px;box-shadow:0 2px 8px #0001;animation:ciGlisse .5s backwards}
.tel .ch .ph{width:38%;aspect-ratio:4/3;border-radius:9px;overflow:hidden;flex:none}
.tel .ch b{display:block}.tel .ch .px{color:#a855f7;font-weight:700}
.tel .cal{display:grid;grid-template-columns:repeat(7,1fr);gap:3px;text-align:center}
.tel .cal i{font-style:normal;padding:4px 0;border-radius:6px}.tel .cal i.sel{background:#a855f7;color:#fff}.tel .cal i.mid{background:#ecd9ff}
.tel .okc{flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;gap:8px}
.tel .okc .v{width:64px;height:64px;border-radius:50%;background:#22c55e;color:#fff;display:grid;place-items:center;font-size:34px;animation:ciPop .6s cubic-bezier(.2,.9,.3,1.6)}
@keyframes ciPop{from{transform:scale(0)}}
.tel .code{background:#0b1026;color:#9fe8ff;font:clamp(8px,1.9vw,11px)/1.45 ui-monospace,monospace;flex:1;border-radius:10px;padding:8px;white-space:pre-wrap;overflow:hidden}

/* société de publicité : créations successives */
.rendu{position:absolute;border-radius:16px;overflow:hidden;background:#0a0e2a;border:1px solid #33408a;box-shadow:0 0 40px #7c5cff33;display:grid;place-items:center}
.rendu>div{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;animation:ciApparait .6s;padding:10px;text-align:center}
@keyframes ciApparait{from{opacity:0;transform:scale(.92)}}
.rendu .pal{display:flex;gap:6px}.rendu .pal i{width:26px;height:26px;border-radius:7px}
.rendu .lgo{font:900 clamp(26px,7vw,54px)/1 Inter,system-ui;letter-spacing:4px;background:linear-gradient(135deg,#ffb347,#ff4f6d);-webkit-background-clip:text;background-clip:text;color:transparent}
.rendu .slogan{font-size:clamp(14px,3.8vw,22px);font-style:italic}
.rendu .film{display:flex;gap:4px}.rendu .film div{width:clamp(48px,12vw,90px);aspect-ratio:16/10;border-radius:6px;overflow:hidden;border:2px solid #222;opacity:.35;transition:opacity .3s}.rendu .film div.on{opacity:1;border-color:#ff4f6d}
.rendu .brr{width:80%;height:5px;background:#222a55;border-radius:3px;overflow:hidden}.rendu .brr i{display:block;height:100%;width:0;background:#ff4f6d;transition:width 3.5s linear}
.rendu .posts{display:flex;gap:6px}.rendu .post{width:clamp(56px,14vw,100px);background:#fff;border-radius:8px;overflow:hidden;color:#222;font-size:10px}
.rendu .post .im{aspect-ratio:1}
.rendu .fin{font-size:clamp(16px,4vw,24px);font-weight:800;color:#43e6a8}

/* organigramme « Votre société » */
.org{position:relative;width:min(96vw,760px);flex:1;max-height:56vh;min-height:250px}
.org .n{position:absolute;transform:translate(-50%,-50%);display:flex;flex-direction:column;align-items:center;text-align:center;opacity:0;transition:all .6s cubic-bezier(.2,.9,.3,1.3)}
.org .n.on{opacity:1}
.org .n.carte{background:#ffffff0d;border:1px solid #ffffff22;border-radius:14px;padding:8px 10px;width:clamp(86px,22vw,170px)}
.org .n b{font-size:clamp(12px,3vw,20px)}.org .n small{color:#b8c0e8;font-size:clamp(10px,2.4vw,14px)}
.org .av{width:clamp(44px,10vw,84px);height:clamp(44px,10vw,84px)}
.org .n.chef .av{width:clamp(70px,15vw,120px);height:clamp(70px,15vw,120px)}
.org .n.ss .av{width:clamp(30px,7vw,56px);height:clamp(30px,7vw,56px)}
.org svg.traits{position:absolute;inset:0;width:100%;height:100%}
.org svg.traits path{fill:none;stroke:#9aa6ff88;stroke-width:1.5;stroke-dasharray:600;stroke-dashoffset:600;transition:stroke-dashoffset 1.2s}
.org svg.traits path.on{stroke-dashoffset:0}
`;
  document.head.appendChild(st);
}

/* ═══ LES BRAS DE CLIPIA (humanoïde) ═══════════════════════════════════════ */
/* Repère : l'image fait 540×480. Épaules à (100,470) et (440,470).
   0° = bras le long du corps ; bras gauche (côté écran gauche) : + vers l'extérieur. */
const SEG=(x,y,l,w,id)=>`<rect x="${x-w/2}" y="${y}" width="${w}" height="${l}" rx="${w/2}" fill="url(#mt${id})" stroke="#9fb4ff55" stroke-width="1.5"/>
 <rect x="${x-w*.12}" y="${y+12}" width="${w*.24}" height="${l-24}" rx="${w*.12}" fill="#42d7ff" opacity=".55" filter="url(#lu)"/>`;
const MAIN_OUVERTE=(x,y)=>`<g class="main-ouverte"><path d="M${x-18} ${y} q-4 26 4 40 q10 12 26 6 q12-6 12-22 l0-26z" fill="url(#mtm)" stroke="#9fb4ff66" stroke-width="1.2"/>
 ${[-14,-5,4,13].map((dx,i)=>`<rect x="${x+dx-3.5}" y="${y+38}" width="7" height="${24-Math.abs(i-1.5)*3}" rx="3.5" fill="url(#mtm)" stroke="#9fb4ff55"/>`).join('')}
 <rect x="${x-26}" y="${y+10}" width="7" height="22" rx="3.5" transform="rotate(35 ${x-22} ${y+12})" fill="url(#mtm)"/>
 <circle cx="${x}" cy="${y+18}" r="4" fill="#42d7ff" filter="url(#lu)"/></g>`;
const MAIN_POINTE=(x,y)=>`<g class="main-pointe"><path d="M${x-16} ${y} q-4 22 4 32 q10 10 24 4 q10-6 10-20 l0-16z" fill="url(#mtm)" stroke="#9fb4ff66" stroke-width="1.2"/>
 <rect x="${x-3.5}" y="${y+32}" width="8" height="34" rx="4" fill="url(#mtm)" stroke="#9fb4ff66"/><circle cx="${x+.5}" cy="${y+64}" r="3" fill="#42d7ff" filter="url(#lu)"/>
 <circle cx="${x}" cy="${y+16}" r="4" fill="#42d7ff" filter="url(#lu)"/></g>`;
function brasSVG(){
  const bras=(cote,sx,sy)=>{const ex=sx,ey=sy+112,hy=ey+100;
    return `<g class="b${cote}" style="transform-origin:${sx}px ${sy}px"><g>${SEG(sx,sy-10,128,54,'a')}<circle cx="${sx}" cy="${sy}" r="32" fill="url(#mta)" stroke="#42d7ff88" stroke-width="2"/>
     <g class="av${cote}" style="transform-origin:${ex}px ${ey}px">${SEG(ex,ey-6,108,44,'b')}<circle cx="${ex}" cy="${ey}" r="23" fill="#1a2350" stroke="#42d7ff" stroke-width="3" filter="url(#lu)"/>
      <g class="po${cote}" style="transform-origin:${ex}px ${hy}px"><g transform="translate(${ex} ${hy}) scale(1.35) translate(${-ex} ${-hy})">${MAIN_OUVERTE(ex,hy)}${MAIN_POINTE(ex,hy)}</g></g></g></g></g>`};
  return `<svg class="bras" viewBox="-300 -100 1140 700" aria-hidden="true"><defs>
   <linearGradient id="mta" x1="0" x2="1"><stop offset="0" stop-color="#4a5a8c"/><stop offset=".45" stop-color="#c9d6f5"/><stop offset=".6" stop-color="#8ea2d6"/><stop offset="1" stop-color="#2c3766"/></linearGradient>
   <linearGradient id="mtb" x1="0" x2="1"><stop offset="0" stop-color="#3d4c7e"/><stop offset=".5" stop-color="#b9c8ef"/><stop offset="1" stop-color="#28335f"/></linearGradient>
   <linearGradient id="mtm" x1="0" x2="1"><stop offset="0" stop-color="#5a6aa0"/><stop offset=".5" stop-color="#d7e0fb"/><stop offset="1" stop-color="#3a4778"/></linearGradient>
   <filter id="lu" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="2.5" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter></defs>
   ${bras('g',92,452)}${bras('d',448,452)}</svg>`;
}
/* poses : [épaule, coude, poignet] pour chaque bras */
const POSES={
  repos:{g:[22,-118,-10],d:[-22,118,10]},
  ouvre:{g:[48,-96,-20],d:[-48,96,20]},
  explique1:{g:[38,-142,-15],d:[-22,118,10]},
  explique2:{g:[22,-118,-10],d:[-40,138,15]},
  explique3:{g:[52,-120,-25],d:[-30,110,10]},
  etonnee:{g:[150,-22,-10],d:[-150,22,10]},
  tend:{g:[22,-118,-10],d:[-74,-22,-10]},
  pointe0:{g:[-22,-8,0],d:[-22,118,10]},pointe1:{g:[-42,-10,0],d:[-22,118,10]},pointe2:{g:[-60,-8,0],d:[-22,118,10]},pointe3:{g:[22,-118,-10],d:[50,10,0]},pointe4:{g:[22,-118,-10],d:[28,8,0]}
};
function poser(cg,nom){
  const p=POSES[nom]||POSES.repos,s=cg.querySelector('svg.bras');if(!s)return;
  s.classList.toggle('pointeG',/^pointe[012]$/.test(nom));s.classList.toggle('pointeD',/^pointe[34]$/.test(nom));
  for(const c of ['g','d']){const [a,b,m]=p[c];
    s.querySelector('.b'+c).style.transform=`rotate(${a}deg)`;s.querySelector('.av'+c).style.transform=`rotate(${b}deg)`;s.querySelector('.po'+c).style.transform=`rotate(${m}deg)`}
}
/* pointer du doigt une icône : cinématique inverse à 2 segments (épaule→coude→poignet) */
function pointerVers(cg,el){
  const s=cg.querySelector('svg.bras');if(!s||!el)return;
  const m=s.getScreenCTM();if(!m)return;const inv=m.inverse(),r=el.getBoundingClientRect();
  const P=(x,y)=>{const q=s.createSVGPoint();q.x=x;q.y=y;return q.matrixTransform(inv)};
  const c=P(r.left+r.width/2,r.top+r.height/2),bord=P(r.left,r.top);
  const ray=Math.hypot(c.x-bord.x,c.y-bord.y)*.75;
  const cote=c.x<270?'g':'d',sx=cote==='g'?92:448,sy=452,L1=112,L2=100,DOIGT=89;
  let ux=sx-c.x,uy=sy-c.y;const n=Math.hypot(ux,uy)||1;ux/=n;uy/=n;
  let wx=c.x+ux*(DOIGT+ray),wy=c.y+uy*(DOIGT+ray);
  let dx=wx-sx,dy=wy-sy,D=Math.hypot(dx,dy);const MX=L1+L2-2;
  if(D>MX){wx=sx+dx/D*MX;wy=sy+dy/D*MX;dx=wx-sx;dy=wy-sy;D=MX}
  D=Math.max(D,20);
  const deg=x=>x*180/Math.PI,ang=(x,y)=>Math.atan2(-x,y);
  const th=ang(dx,dy),al=Math.acos(Math.min(1,Math.max(-1,(L1*L1+D*D-L2*L2)/(2*L1*D)))),be=Math.acos(Math.min(1,Math.max(-1,(L2*L2+D*D-L1*L1)/(2*L2*D))));
  /* coude vers l'extérieur du corps */
  const sg=cote==='g'?-1:1;let a=th+sg*al,f=th-sg*be;
  const ex=sx-Math.sin(a)*L1;if((cote==='g'&&ex>sx+10)||(cote==='d'&&ex<sx-10)){a=th-sg*al;f=th+sg*be}
  const h=ang(c.x-wx,c.y-wy);
  const repos=POSES.repos[cote==='g'?'d':'g'],autre=cote==='g'?'d':'g';
  s.classList.toggle('pointeG',cote==='g');s.classList.toggle('pointeD',cote==='d');
  s.querySelector('.b'+cote).style.transform=`rotate(${deg(a)}deg)`;s.querySelector('.av'+cote).style.transform=`rotate(${deg(f-a)}deg)`;s.querySelector('.po'+cote).style.transform=`rotate(${deg(h-f)}deg)`;
  s.querySelector('.b'+autre).style.transform=`rotate(${repos[0]}deg)`;s.querySelector('.av'+autre).style.transform=`rotate(${repos[1]}deg)`;s.querySelector('.po'+autre).style.transform=`rotate(${repos[2]}deg)`;
}
let _gestesIv=null;
function gestesParole(cg,actif){
  clearInterval(_gestesIv);if(!actif)return;
  const seq=['explique1','ouvre','explique2','explique3'];let i=0;
  _gestesIv=setInterval(()=>{if(!cg.isConnected)return clearInterval(_gestesIv);if(cg.dataset.libre!=='1')return;poser(cg,E.parle?seq[i++%seq.length]:'repos')},1300);
}

/* ═══ LÈVRES EN DIRECT : la bouche du visage s'ouvre sur chaque son, au caractère près ═══
   - voix ElevenLabs : horodatage de chaque lettre (with-timestamps) → la bouche suit le texte exactement
   - autre voix : niveau sonore réel, sinon position estimée dans la phrase (repères de mots du navigateur)
   - expressions : coins de la bouche relevés (joie), abaissés (tristesse), d'un seul côté (moqueuse)… */
const GEO_FACE={src:'intro/face.jpg',W:540,H:480,cx:271,ly:297,rx:38,haut:262,bas:385,ouv:36};
const VISEMES=(()=>{const m={};const s=(l,o,w)=>[...l].forEach(c=>m[c]=[o,w]);
  s('aàâä',1,1);s('eéèêë',.62,1.08);s('iîïy',.38,1.12);s('oôö',.72,.76);s('uùûü',.42,.7);
  s('mbp',0,.95);s('fv',.14,1);s('lndtr',.34,1);s('kqgcx',.42,1);s('szçjh',.24,1.06);s('w',.4,.72);return m})();
const visemeDe=c=>VISEMES[(c||'').toLowerCase()]||[0,1];
window._parole=null;
/* repères de mots de la voix du navigateur */
try{const sy=window.speechSynthesis;if(sy&&!sy._clipiaBord){const sp=sy.speak.bind(sy);sy.speak=u=>{try{u.addEventListener('boundary',e=>{window._bordVoix={texte:u.text,i:e.charIndex,at:performance.now()}})}catch(e){}return sp(u)};sy._clipiaBord=1}}catch(e){}
function cibleBouche(){
  const a=window._voixAlign;
  if(a&&a.al&&a.audio&&a.audio===_audioEleven&&!a.audio.paused){
    const t=a.audio.currentTime,C=a.al.characters||[],S=a.al.character_start_times_seconds||[],F=a.al.character_end_times_seconds||[];
    let i=0;while(i<C.length-1&&S[i+1]<=t)i++;
    if(t>(F[C.length-1]||0)+.05)return[0,1];
    const p=F[i]>S[i]?Math.min(1,Math.max(0,(t-S[i])/(F[i]-S[i]))):0,v1=visemeDe(C[i]),v2=visemeDe(C[i+1]),k=p*p*(3-2*p)*.55;
    let o=v1[0]*(1-k)+v2[0]*k;const n=window._nivVoix;if(n!=null&&n<.03)o*=.3;
    return[o,v1[1]*(1-k)+v2[1]*k];
  }
  if(!E.parle)return[0,1];
  const P=window._parole;
  if(P&&P.texte){
    if(!P.t0)P.t0=performance.now();
    const cps=P.cps||13.5,b=window._bordVoix;let pos=(performance.now()-P.t0)/1000*cps;
    if(b&&b.texte&&b.at>=P.t0-50&&P.texte.indexOf(b.texte.slice(0,20))>=0)pos=b.i+(performance.now()-b.at)/1000*cps*.6;
    const i=Math.floor(pos);if(i<P.texte.length){const f=pos-i,v1=visemeDe(P.texte[i]),v2=visemeDe(P.texte[i+1]);
      let o=v1[0]*(1-f*.5)+v2[0]*f*.5;const n=window._nivVoix;if(n!=null)o*=Math.min(1,.25+n*3);return[o,v1[1]]}
  }
  const n=window._nivVoix;if(n!=null)return[Math.min(1,Math.max(0,(n-.04)*1.8)),1];
  const t=performance.now()/1000;return[.25+.35*Math.abs(Math.sin(t*9.1)*Math.sin(t*4.3+1)),1];
}
const EMO_COINS={joie:[8,8],tendre:[4,4],moqueuse:[-.6,8],triste:[-6,-6],melancolie:[-4,-4],surprise:[0,0],neutre:[1.5,1.5]};
function levres(cadre,hote,geo=GEO_FACE){
  let cv=cadre.querySelector('canvas.levres');if(!cv){cv=document.createElement('canvas');cv.className='levres';cadre.appendChild(cv)}
  cv.width=geo.W;cv.height=geo.H;const g=cv.getContext('2d'),img=new Image();img.src=geo.src;
  let o=0,w=1,cg=0,cd=0,vide=true,dernier=0;
  const boucle=now=>{
    if(!cv.isConnected)return;requestAnimationFrame(boucle);
    if(now-dernier<30)return;dernier=now;
    if(!img.complete||!img.naturalWidth)return;
    const [to,tw]=cibleBouche();o+=(to-o)*(to>o?.6:.42);w+=(tw-w)*.35;
    const em=(EMO_COINS[(hote.className.match(/emo-(\w+)/)||[])[1]]||[0,0]),bonus=/emo-surprise/.test(hote.className)?.28:0;
    cg+=(em[0]-cg)*.12;cd+=(em[1]-cd)*.12;const oo=Math.max(o,bonus*(E.parle?0:1));
    if(oo<.02&&Math.abs(cg)<.15&&Math.abs(cd)<.15){if(!vide){g.clearRect(0,0,geo.W,geo.H);vide=true}return}
    vide=false;const sx=img.naturalWidth/geo.W,sy=img.naturalHeight/geo.H;
    const x0=Math.round(geo.cx-geo.rx*1.6),x1=Math.round(geo.cx+geo.rx*1.6),S=oo*geo.ouv;
    g.clearRect(x0,geo.haut,x1-x0,geo.bas-geo.haut);
    for(let x=x0;x<x1;x++){
      const d=(x-geo.cx)/(geo.rx*Math.min(1,w)*.98),ouv=Math.abs(d)<1?S*(1-d*d):0;
      const dc=(x-geo.cx)/geo.rx,ad=Math.abs(dc),fc=ad<1?ad*ad:Math.max(0,1-(ad-1)/.6),coin=-(dc<0?cg:cd)*fc;
      const ly=geo.ly+coin;
      /* haut : du front de la zone jusqu'à la lèvre supérieure (étirée/serrée selon le coin) */
      g.drawImage(img,x*sx,geo.haut*sy,sx,(geo.ly-geo.haut)*sy,x,geo.haut,1.02,ly-geo.haut);
      if(ouv>.3){const gr=g.createLinearGradient(0,ly,0,ly+ouv);gr.addColorStop(0,'#0c0308');gr.addColorStop(.6,'#24070f');gr.addColorStop(1,'#3d1220');g.fillStyle=gr;g.fillRect(x,ly,1.02,ouv);
        if(oo>.3&&ouv>3){g.fillStyle='rgba(196,190,214,'+(Math.min(.6,(oo-.3)*1.1)*(1-Math.abs(d)*.8)).toFixed(3)+')';g.fillRect(x,ly,1.02,Math.min(ouv*.22,3))}}
      /* bas : lèvre inférieure + menton, descendus de l'ouverture, ancrés en bas */
      g.drawImage(img,x*sx,geo.ly*sy,sx,(geo.bas-geo.ly)*sy,x,ly+ouv,1.02,geo.bas-ly-ouv);
    }
  };
  requestAnimationFrame(boucle);return cv;
}

/* Clipia en grand : ta vraie vidéo (avec sa voix), puis le même visage qui parle en direct */
function clipiaGrande(){
  return `<div class="cg" data-libre="0"><div class="aur"><i></i><i></i><i></i></div><div class="neons"><i></i><i></i><i></i><i></i><b></b></div>
   <div class="cadre"><img class="fixe" src="intro/accueil.jpg" alt=""><video poster="data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7" class="tour" src="intro/accueil.mp4" playsinline preload="auto"></video>
    <img class="fixe face" src="intro/face.jpg" alt="" style="opacity:0"><div class="paupiere g"></div><div class="paupiere d"></div></div>
   <div class="icones"></div></div>`;
}
/* le visage parle quand Clipia parle (vraies images de la vidéo), cligne des yeux au repos */
let _visageIv=null;
function animerVisage(cg){
  const f=cg.querySelector('img.face');let parlait=null,prochainCligne=Date.now()+2500;
  clearInterval(_visageIv);levres(cg.querySelector('.cadre'),cg);
  /* 10.6 : plus de zoom ni de mouvement de tête (demande de Fab) : seules les lèvres bougent */
  _visageIv=setInterval(()=>{
    if(!cg.isConnected)return clearInterval(_visageIv);
    const p=!!E.parle;
    if(p!==parlait){parlait=p;f.style.opacity=1;cg.classList.toggle('parle',p)}
    if(!p&&Date.now()>prochainCligne){cg.classList.remove('cligne');void cg.offsetWidth;cg.classList.add('cligne');prochainCligne=Date.now()+2600+Math.random()*3200}
  },90);
}

/* ═══ TÊTES D'AGENTS (style « Cyborg Clipia » de la vidéo) ═════════════════ */
/* ═══ AGENTS = DES CLIPIA DE COULEURS DIFFÉRENTES, ANNEAUX D'ARBORESCENCES FAÇON SATURNE ═══ */
const hexTeinte=h=>{const m=/^#?([0-9a-f]{6})$/i.exec(h||'');if(!m)return 0;const n=parseInt(m[1],16),r=(n>>16&255)/255,g=(n>>8&255)/255,b=(n&255)/255,mx=Math.max(r,g,b),mn=Math.min(r,g,b),d=mx-mn;if(!d)return 0;let t=mx===r?((g-b)/d)%6:mx===g?(b-r)/d+2:(r-g)/d+4;return (t*60+360)%360};
const anneauArbo=(c,graine)=>{let r=graine*9301+49297;const al=()=>(r=(r*9301+49297)%233280)/233280;let p='';
  for(let i=0;i<14;i++){const a=i/14*Math.PI*2+al()*.3,x=50+44*Math.cos(a),y=50+44*Math.sin(a),l=4+al()*7,b=a+(al()-.5)*1.6;
    const x2=x+l*Math.cos(b),y2=y+l*Math.sin(b);p+=`M${x.toFixed(1)} ${y.toFixed(1)}L${x2.toFixed(1)} ${y2.toFixed(1)}`;
    p+=`M${x2.toFixed(1)} ${y2.toFixed(1)}l${(3*Math.cos(b+.6)).toFixed(1)} ${(3*Math.sin(b+.6)).toFixed(1)}M${x2.toFixed(1)} ${y2.toFixed(1)}l${(3*Math.cos(b-.6)).toFixed(1)} ${(3*Math.sin(b-.6)).toFixed(1)}`}
  return `<svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="44" fill="none" stroke="${c}" stroke-width="2.4" stroke-dasharray="7 3"/><circle cx="50" cy="50" r="38" fill="none" stroke="${c}" stroke-width=".7" opacity=".6"/><path d="${p}" stroke="${c}" stroke-width="1.6" fill="none" stroke-linecap="round"/></svg>`};
let _graineCl=1;
function clipiaAgent(c){
  const h=(hexTeinte(c)-215+360)%360,g=_graineCl++,c2=`hsl(${(hexTeinte(c)+60)%360} 95% 65%)`;
  const anneaux=`<i class="r1" style="--a:${8+g%5*4}deg;--d:${7+g%4}s">${anneauArbo(c,g)}</i><i class="r2" style="--a:${-14-g%3*5}deg;--d:${11+g%5}s">${anneauArbo(c2,g+7)}</i>`;
  return `<div class="cl" style="--c:${c}"><div class="sat arr">${anneaux}</div><div class="vis"><img src="intro/mini.jpg" alt="" style="filter:hue-rotate(${h.toFixed(0)}deg) saturate(1.25)"></div><div class="sat avt">${anneaux}</div></div>`;
}
const CSS_CL=`.cl{position:relative;width:100%;height:100%}
.cl .vis{position:absolute;inset:14%;border-radius:50%;overflow:hidden;border:2px solid var(--c);box-shadow:0 0 14px var(--c),0 0 30px color-mix(in srgb,var(--c) 45%,transparent);z-index:2}
.cl .vis img{width:100%;height:100%;object-fit:cover;animation:clRespire 3.2s ease-in-out infinite}
@keyframes clRespire{50%{transform:scale(1.05)}}
.cl .sat{position:absolute;inset:-34% -58%;pointer-events:none;perspective:400px}
.cl .sat.arr{z-index:1;clip-path:inset(0 0 50% 0)}.cl .sat.avt{z-index:3;clip-path:inset(50% 0 0 0)}
.cl .sat i{position:absolute;inset:0;transform:rotateZ(var(--a)) rotateX(74deg);transform-style:preserve-3d}
.cl .sat i svg{width:100%;height:100%;animation:clTour var(--d) linear infinite;filter:drop-shadow(0 0 3px currentColor)}
.cl .sat i.r2{inset:10%}.cl .sat i.r2 svg{animation-direction:reverse}
@keyframes clTour{to{transform:rotate(360deg)}}`;

function teteAgent(c){
  const id='h'+Math.random().toString(36).slice(2,7);
  return `<svg viewBox="0 0 100 100"><defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#cfe0ff"/><stop offset=".35" stop-color="#8aa2f0"/><stop offset="1" stop-color="#2d3384"/></linearGradient></defs>
   <path d="M18 98 q2-18 32-20 q30 2 32 20" fill="#262c74" stroke="${c}" stroke-width="2"/>
   <path d="M50 8 C28 8 22 26 23 44 C24 64 36 76 50 76 C64 76 76 64 77 44 C78 26 72 8 50 8Z" fill="url(#${id})" stroke="${c}" stroke-width="2.4"/>
   <path d="M50 10 v14 M36 14 l4 10 M64 14 l-4 10" stroke="#ffffff88" stroke-width="1.2" fill="none"/>
   <circle cx="21" cy="46" r="6" fill="#1b2160" stroke="${c}" stroke-width="2.4"/><circle cx="21" cy="46" r="2.4" fill="${c}"/>
   <circle cx="79" cy="46" r="6" fill="#1b2160" stroke="${c}" stroke-width="2.4"/><circle cx="79" cy="46" r="2.4" fill="${c}"/>
   <g class="yx"><path d="M33 45 q7-5 14 0 q-7 4-14 0Z M53 45 q7-5 14 0 q-7 4-14 0Z" fill="#e9fbff"/><path d="M37 45 h6 M57 45 h6" stroke="${c}" stroke-width="2.2" stroke-linecap="round"/></g>
   <path d="M34 36 q6-3 11 0 M55 36 q6-3 11 0" stroke="${c}" stroke-width="1.3" fill="none" opacity=".7"/>
   <path d="M42 62 q8 5 16 0" stroke="#1b2160" stroke-width="2" fill="none" stroke-linecap="round"/></svg>`;
}
{const st=document.createElement('style');st.textContent='.cia .yx{transform-origin:50% 45%;animation:ciYx 4.6s infinite}.cia:nth-child(2n) .yx{animation-delay:1.7s}.cia:nth-child(3n) .yx{animation-delay:3.1s}@keyframes ciYx{0%,94%,100%{transform:scaleY(1)}97%{transform:scaleY(.1)}}';document.head.appendChild(st)}

/* ═══ LA NARRATRICE : Clipia en petit, qui parle et se déplace ══════════════ */
function mini(){
  let m=document.getElementById('ciMini');
  if(!m){m=document.createElement('div');m.id='ciMini';m.title='Clipia — touche pour couper ou remettre sa voix';
    m.innerHTML=`<div class="neons"><i></i><i></i><i></i></div><div class="rd"><img src="intro/mini.jpg" alt=""><video poster="data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7" src="intro/mini-parle.mp4" muted playsinline loop preload="auto" style="position:absolute;inset:0;opacity:0"></video></div><div class="bulle"></div>`;
    m.onclick=()=>{const v=!guideVocal();M.ecrire('guideVocal',v);if(!v)taire();toast(v?'🔊 Clipia te guide à la voix.':'🔇 Voix de Clipia coupée.',1800)};
    document.body.appendChild(m);
    const v=m.querySelector('video');let p=null;
    setInterval(()=>{if(!m.classList.contains('on'))return;const q=!!E.parle;if(q!==p){p=q;if(q){v.style.opacity=1;v.play().catch(()=>{})}else{v.pause();v.style.opacity=0}}},100);
  }
  return m;
}
function miniPlacer(x,y){const m=mini();m.classList.add('on');const w=m.offsetWidth||100;
  const X=Math.max(6,Math.min(innerWidth-w-6,x)),Y=Math.max(6,Math.min(innerHeight-w-6,y));m.style.left=X+'px';m.style.top=Y+'px';m.classList.toggle('gauche',X<innerWidth/2)}
function miniLegende(){const l=document.querySelector('#introX10 .legende');if(!l)return;l.classList.add('avecMini');const r=l.getBoundingClientRect(),w=mini().offsetWidth||100;miniPlacer(Math.max(4,r.left-4),r.top+r.height/2-w/2)}
function miniOff(){const l=document.querySelector('#introX10 .legende');if(l)l.classList.remove('avecMini');const m=document.getElementById('ciMini');if(m){m.classList.remove('on');const b=m.querySelector('.bulle');if(b)b.classList.remove('on')}}
let _bulleT=null;
function miniDit(t,ms=2600){const m=mini(),b=m.querySelector('.bulle');b.textContent=t;b.classList.add('on');clearTimeout(_bulleT);_bulleT=setTimeout(()=>b.classList.remove('on'),ms)}
/* trouver une zone vide de l'écran pour y mettre Clipia */
function zoneVide(racine){
  const w=(mini().offsetWidth||100)+12,H=innerHeight,W=innerWidth;
  const rects=[...racine.querySelectorAll('h1,h2,p,label,input,select,textarea,button,.carte-m,.choix,.prog,.champ,.corps>*,.pied')].map(e=>e.getBoundingClientRect()).filter(r=>r.width&&r.height);
  const libre=(x,y)=>!rects.some(r=>x<r.right+6&&x+w>r.left-6&&y<r.bottom+6&&y+w>r.top-6);
  const cand=[];for(let y=H-w-90;y>60;y-=24)for(const x of [W-w-8,8,(W-w)/2])cand.push([x,y]);
  const t=cand.find(([x,y])=>libre(x,y));return t||[W-w-8,70];
}

/* ═══ MOTEUR DE SCÈNES (comme la vidéo : agents, bulles, légende, points) ═══ */
const COUL={kiera:'#c08bff',redacteur:'#42d7ff',graphiste:'#43e6a8',comptable:'#ffc04d',orchestrateur:'#ff4fd8',atelier:'#2fe0c8',auditeur:'#ff8a4c',secretaire:'#7aa2ff',vous:'#9aa6ff',client:'#7ae0ff',prospecteur:'#9aa6ff',da:'#ff6ba8',videaste:'#ffd34d',media:'#43e6a8'};
function plateau(sc){
  const ags=sc.agents.map(a=>`<div class="cia ${a.grand?'grand':''}" data-id="${a.id}" style="left:${a.x}%;top:${a.y}%;--c:${COUL[a.id]||a.c||'#9aa6ff'}"><div class="tete">${clipiaAgent(COUL[a.id]||a.c||'#9aa6ff')}</div><em>${esc(a.nom)}</em></div>`).join('');
  const liens=(sc.liens||[]).map(([a,b])=>{const A=sc.agents.find(x=>x.id===a),B=sc.agents.find(x=>x.id===b);return `<line data-l="${a}-${b}" x1="${A.x}%" y1="${A.y}%" x2="${B.x}%" y2="${B.y}%"/>`}).join('');
  return `<div class="plateau"><svg class="liens">${liens}</svg>${ags}${sc.decor||''}</div>`;
}
function bulle(pl,b){
  const a=pl.querySelector(`.cia[data-id="${b.de}"]`);const d=document.createElement('div');d.className='bul';d.textContent=b.t;
  const ax=parseFloat(a.style.left),ay=parseFloat(a.style.top);
  const dx=b.dx!=null?b.dx:(ax<50?4:-4),dy=b.dy!=null?b.dy:-13;
  d.style.top=Math.max(0,Math.min(88,ay+dy))+'%';if(ax+dx<50){d.style.left=Math.max(0,ax+dx)+'%'}else{d.style.right=Math.max(0,100-(ax+dx))+'%'}
  pl.appendChild(d);requestAnimationFrame(()=>d.classList.add('on'));sonBulle();
  a.classList.add('actif');setTimeout(()=>a.classList.remove('actif'),1800);
  return d;
}
function badge(pl,x,y,t){const d=document.createElement('div');d.className='badge';d.style.left=x+'%';d.style.top=y+'%';d.textContent=t;pl.appendChild(d);requestAnimationFrame(()=>d.classList.add('on'));sonPop(2);return d}

const PAGES=[];let _page=-1,_jeton=0,_auto=true;
async function jouerScene(sc,j){
  const zone=document.querySelector('#introX10 .scene');
  zone.innerHTML=`${sc.sur?`<div class="sur">${esc(sc.sur)}</div>`:''}<h1 class="titre">${esc(sc.titre)}</h1>${plateau(sc)}`;
  const pl=zone.querySelector('.plateau'),leg=document.querySelector('#introX10 .legende');
  miniLegende();
  const actives=[];
  for(const et of sc.etapes){
    if(j!==_jeton)return;
    if(et.efface){actives.splice(0).forEach(b=>b.remove())}
    while(actives.length>3)actives.shift().remove();
    if(et.lien)et.lien.forEach(l=>{const e=pl.querySelector(`[data-l="${l}"]`);if(e)e.classList.add('on')});
    leg.textContent=et.l;miniLegende();
    const voix=dire(et.l);
    for(const b of (et.b||[])){if(j!==_jeton)return;actives.push(bulle(pl,b));await attente(b.att||900)}
    for(const g of (et.g||[]))badge(pl,g[0],g[1],g[2]);
    if(et.f)try{await et.f(pl,j)}catch(e){}
    await voix;await attente(et.pause||500);
  }
}

/* ═══ PAGE 1 : CLIPIA SE PRÉSENTE ══════════════════════════════════════════ */
const OS=[
  ['Windows','<svg viewBox="0 0 24 24"><path fill="#00A4EF" d="M0 3.4l9.8-1.4v9.5H0zM11 1.9L24 0v11.4H11zM0 12.6h9.8v9.4L0 20.6zM11 12.6h13V24l-13-1.9z"/></svg>'],
  ['Mac','<svg viewBox="0 0 24 24"><path fill="#f5f5f7" d="'+ICONES_SI.apple+'"/></svg>'],
  ['iOS','<svg viewBox="0 0 24 24"><path fill="#9fd0ff" d="'+ICONES_SI.apple+'"/></svg>'],
  ['Android','<svg viewBox="0 0 24 24"><path fill="#3DDC84" d="'+ICONES_SI.android+'"/></svg>'],
  ['Linux','<svg viewBox="0 0 24 24"><path fill="#FCC624" d="'+ICONES_SI.linux+'"/></svg>']
];
const SLOGAN='Tu l\'imagines, Clipia le crée !';
async function pageClipia(j){
  const zone=document.querySelector('#introX10 .scene'),leg=document.querySelector('#introX10 .legende');
  leg.style.visibility='hidden';miniOff();
  zone.innerHTML=clipiaGrande()+`<div class="texte-cg"><b id="cgT"></b><span id="cgS"></span></div>`;
  const cg=zone.querySelector('.cg'),tour=cg.querySelector('video.tour'),prof=cg.querySelector('img.fixe');
  poser(cg,'repos');
  /* le son et la voix demandent un premier toucher (règle des navigateurs) */
  if(!_premierToucher){
    const b=document.createElement('button');b.className='toucher';b.textContent='▶ Rencontrer Clipia';zone.appendChild(b);
    await new Promise(r=>b.onclick=()=>{_premierToucher=true;b.remove();r()});
  }
  if(j!==_jeton)return;
  /* ta vraie vidéo, avec sa vraie voix : elle se tourne et se présente */
  const T=cg.parentNode.querySelector('#cgT'),S=cg.parentNode.querySelector('#cgS');
  let lue=false;try{tour.currentTime=0;tour.muted=!guideVocal();await tour.play();lue=true}catch(e){try{tour.muted=true;await tour.play();lue=true}catch(e2){}}
  if(lue)await new Promise(r=>{let ok=false;const fin=()=>{if(!ok){ok=true;r()}};tour.onended=fin;tour.onerror=fin;setTimeout(fin,(tour.duration>0?tour.duration:6.9)*1000+1500);
    const sur=()=>{if(j!==_jeton)return fin();if(!tour.paused&&!tour.ended)requestAnimationFrame(sur)};requestAnimationFrame(sur)});
  else{sonTransition(3.3);await attente(1200)}
  if(j!==_jeton)return;
  /* puis exactement la même image, qui parle en direct : lèvres sur chaque son, expressions */
  cg.querySelector('img.face').style.opacity=1;prof.style.opacity=0;tour.style.opacity=0;
  animerVisage(cg);cg.dataset.libre='1';gestesParole(cg,true);
  if(!lue){T.textContent='Bonjour, je suis Clipia';S.textContent='ton assistant personnel.';await dire('Bonjour, je suis Clipia, ton assistant personnel.');if(j!==_jeton)return}
  sonDing();T.textContent=SLOGAN;S.textContent='Ton studio d\'agents IA, partout avec toi.';
  await dire(SLOGAN+' Je suis là pour t\'aider à réaliser tes projets.');
  if(j!==_jeton)return;
  /* compatibilité : une icône à chaque geste du bras */
  cg.dataset.libre='0';T.textContent='Je suis compatible avec';S.textContent='Windows, Mac, iOS, Android, Linux';
  const ic=cg.querySelector('.icones');ic.innerHTML=OS.map(o=>`<div>${o[1]}<span>${o[0]}</span></div>`).join('');
  poser(cg,'etonnee');await attente(700);
  const v=dire('Je suis compatible avec Windows, Mac, iOS, Android, et Linux.');
  await attente(modeVoix()==='navigateur'?1300:1800);
  for(let i=0;i<OS.length;i++){if(j!==_jeton)return;pointerVers(cg,ic.children[i]);await attente(330);ic.children[i].classList.add('on');sonPop(i);await attente(560)}
  await v;if(j!==_jeton)return;
  /* « C'est parti, on commence » : elle tend la main gauche */
  poser(cg,'tend');T.textContent='C\'est parti,';S.textContent='on commence !';
  await dire('C\'est parti, on commence !');
  await attente(500);
}
let _premierToucher=false;

/* ═══ PAGE 2 : VOTRE SOCIÉTÉ (organigramme, comme l'ancienne version) ═══════ */
async function pageSociete(j){
  const zone=document.querySelector('#introX10 .scene'),leg=document.querySelector('#introX10 .legende');
  const N=[{id:'clipia',nom:'Clipia',r:'Votre bras droit',x:50,y:14,k:'chef'},
    {id:'leo',c:'#ff6b6b',nom:'Léo',r:'Direction',x:20,y:50,k:'carte',av:'chef'},{id:'hulotte',c:'#ffc94f',nom:'Hulotte',r:'Analyse',x:50,y:50,k:'carte',av:'psychologue'},{id:'caramel',c:'#ff8fd1',nom:'Caramel',r:'Ventes',x:80,y:50,k:'carte',av:'coach'},
    {id:'s1',c:'#43e6a8',x:10,y:84,k:'ss',av:'realisateur'},{id:'s2',c:'#c08bff',x:30,y:90,k:'ss',av:'conteur'},{id:'s3',c:'#4fe0d0',x:50,y:84,k:'ss',av:'illustrateur'},{id:'s4',c:'#ffd34d',x:66,y:90,k:'ss',av:'professeur'},{id:'s5',c:'#7aa2ff',x:88,y:84,k:'ss',av:'conseil'}];
  const T=[['clipia','leo'],['clipia','hulotte'],['clipia','caramel'],['leo','s1'],['leo','s2'],['hulotte','s3'],['hulotte','s4'],['caramel','s5']];
  zone.innerHTML=`<div class="org"><svg class="traits" viewBox="0 0 100 100" preserveAspectRatio="none">${T.map(([a,b])=>{const A=N.find(n=>n.id===a),B=N.find(n=>n.id===b);const my=(A.y+B.y)/2+4;return `<path data-t="${b}" vector-effect="non-scaling-stroke" d="M${A.x} ${A.y+6} V${my} H${B.x} V${B.y-6}"/>`}).join('')}</svg>
   ${N.map(n=>`<div class="n ${n.k}" data-n="${n.id}" style="left:${n.x}%;top:${n.y}%"><div class="av">${n.k==='chef'?`<div class="cl" style="--c:#42d7ff"><div class="vis"><img src="intro/mini.jpg" alt=""></div></div>`:clipiaAgent(n.c)}</div>${n.nom?`<b>${esc(n.nom)}</b><small>${esc(n.r)}</small>`:''}</div>`).join('')}</div>
   <div class="sur">1 / 4 · Votre société</div><h1 class="titre">Créez votre équipe comme une entreprise</h1>`;
  leg.style.visibility='visible';
  miniLegende();
  /* avatars animés de Clipia (boules à yeux) */
  const avs=[];zone.querySelectorAll('canvas[data-av]').forEach(cv=>{const id=cv.dataset.av;if(window.PLUS&&PLUS.dessinerAvatar)avs.push({cv,id,l:PLUS.look(id),sans:id==='clipia',t0:performance.now()-Math.random()*2500,blink:1500+Math.random()*2500,bt:-1,spin:2500+Math.random()*3500,st:-1,A:0})});
  const boucle=now=>{if(j!==_jeton||!zone.isConnected)return;avs.forEach(a=>{try{PLUS.dessinerAvatar(a,now)}catch(e){}});requestAnimationFrame(boucle)};requestAnimationFrame(boucle);
  const montre=id=>{const e=zone.querySelector(`[data-n="${id}"]`);if(e){e.classList.add('on');sonPop(1)}const t=zone.querySelector(`[data-t="${id}"]`);if(t)t.classList.add('on')};
  leg.textContent='Un chef d\'équipe, des experts, des missions : Clipia organise vos agents en services qui travaillent ensemble, comme une vraie société.';miniLegende();
  const v=dire('Créez votre équipe comme une entreprise. Un chef d\'équipe, des experts, des missions : Clipia organise vos agents en services qui travaillent ensemble, comme une vraie société.');
  montre('clipia');await attente(900);
  for(const id of ['leo','hulotte','caramel']){if(j!==_jeton)return;montre(id);await attente(700)}
  for(const id of ['s1','s2','s3','s4','s5']){if(j!==_jeton)return;montre(id);await attente(350)}
  await v;await attente(600);
}

/* ═══ PAGES 3 À 6 : LES SCÈNES DE LA VIDÉO ═════════════════════════════════ */
const SC_ORCHESTRE={titre:'Une équipe qui joue comme un orchestre',
  agents:[{id:'kiera',nom:'Kiera',x:14,y:46},{id:'redacteur',nom:'Rédacteur',x:28,y:26},{id:'atelier',nom:'Atelier (VM)',x:28,y:68},{id:'graphiste',nom:'Graphiste',x:50,y:9},
    {id:'orchestrateur',nom:'Orchestrateur',x:50,y:47,grand:true},{id:'auditeur',nom:'Auditeur',x:50,y:88},{id:'comptable',nom:'Comptable',x:72,y:26},{id:'secretaire',nom:'Secrétaire',x:72,y:68}],
  liens:[['kiera','orchestrateur'],['redacteur','orchestrateur'],['atelier','orchestrateur'],['graphiste','orchestrateur'],['auditeur','orchestrateur'],['comptable','orchestrateur'],['secretaire','orchestrateur']],
  etapes:[
    {l:'Vous parlez à Kiera. Elle transmet votre objectif à l\'orchestrateur.',lien:['kiera-orchestrateur'],b:[{de:'kiera',t:'Peux-tu lancer la carte de visite ?',dy:-22},{de:'orchestrateur',t:'Bien sûr, je répartis le travail.',dx:8,dy:-6}]},
    {l:'L\'orchestrateur distribue les partitions, et chaque agent renvoie la main.',efface:true,lien:['redacteur-orchestrateur','graphiste-orchestrateur','atelier-orchestrateur','comptable-orchestrateur','auditeur-orchestrateur','secretaire-orchestrateur'],
     b:[{de:'redacteur',t:'Voici : « Vos idées, mises en forme. »'},{de:'graphiste',t:'J\'ai besoin d\'un export en 300 dpi.',dx:4,dy:2},{de:'atelier',t:'Je m\'en occupe tout de suite.',dy:12},{de:'comptable',t:'Devis prêt : 980 € HT.'},{de:'auditeur',t:'Rendu validé, bravo !',dx:4,dy:-10},{de:'secretaire',t:'Brouillon prêt, à valider.',dy:10},{de:'orchestrateur',t:'Parfait, je consolide tout.',dx:6,dy:6}]},
    {l:'Tout est prêt. Kiera vous présente le résultat.',efface:true,b:[{de:'orchestrateur',t:'Tout est prêt, présente-le.',dx:6,dy:-4},{de:'kiera',t:'Voici le résultat.',dy:-20},{de:'secretaire',t:'Le mail attend votre validation.',dy:12}]}]};
const SC_AGENCE={titre:'Exemple : créer une agence graphique',
  agents:[{id:'vous',nom:'Vous',x:7,y:50},{id:'kiera',nom:'Kiera',x:20,y:50},{id:'orchestrateur',nom:'Orchestrateur',x:34,y:50},{id:'redacteur',nom:'Rédacteur',x:56,y:20},{id:'secretaire',nom:'Secrétaire',x:72,y:20},
    {id:'client',nom:'Client',x:90,y:45},{id:'graphiste',nom:'Graphiste',x:56,y:80},{id:'atelier',nom:'Atelier (VM)',x:72,y:80}],
  liens:[['vous','kiera'],['kiera','orchestrateur'],['orchestrateur','redacteur'],['orchestrateur','graphiste'],['graphiste','atelier'],['redacteur','secretaire'],['secretaire','client']],
  etapes:[
    {l:'Vous écrivez : « Je veux créer mon agence graphique. »',lien:['vous-kiera','kiera-orchestrateur'],b:[{de:'vous',t:'Je veux créer mon agence graphique.',dx:0,dy:-28}]},
    {l:'L\'orchestrateur découpe le travail en cinq étapes.',b:[{de:'orchestrateur',t:'Cinq étapes, je distribue.',dx:2,dy:-24},{de:'kiera',t:'Découpe le travail en étapes.',dx:-6,dy:16}]},
    {l:'Le rédacteur écrit le texte, le graphiste dessine les maquettes.',efface:true,lien:['orchestrateur-redacteur','orchestrateur-graphiste'],b:[{de:'redacteur',t:'« Vos idées, mises en forme. »',dx:-30,dy:-10},{de:'graphiste',t:'Trois cartes, recto-verso.',dx:-30,dy:-12}],g:[[50,31,'Texte prêt ✓'],[50,91,'3 maquettes ✓']]},
    {l:'L\'atelier exporte les fichiers prêts à imprimer.',lien:['graphiste-atelier'],b:[{de:'atelier',t:'Export PDF et PNG en 300 dpi.',dx:-10,dy:-16},{de:'atelier',t:'Fichiers prêts à imprimer.',dx:-10,dy:2}],g:[[68,91,'PDF + PNG ✓']]},
    {l:'Le secrétaire prépare le mail pour le client.',efface:true,lien:['redacteur-secretaire','secretaire-client'],b:[{de:'secretaire',t:'Je rédige la proposition.',dx:-14,dy:-16},{de:'secretaire',t:'Voici le texte pour le mail.',dx:-30,dy:2}],g:[[70,4,'Brouillon ✓']]},
    {l:'Rien ne part sans votre validation.',b:[{de:'client',t:'Votre proposition arrive.',dx:-4,dy:-22},{de:'client',t:'Merci, je valide.',dx:-4,dy:12}]}]};
const SC_LOGICIELS={titre:'Création de logiciels et d\'applications',
  agents:[{id:'orchestrateur',nom:'Orchestrateur',x:12,y:28},{id:'graphiste',nom:'Graphiste',x:12,y:76},{id:'atelier',nom:'Atelier (VM)',x:34,y:82}],liens:[['orchestrateur','atelier'],['graphiste','atelier']],
  decor:`<div class="ecran-code" style="left:30%;top:4%;width:34%;height:52%"><div class="t">atelier@vm-clipia ~/site</div><div class="lignes"></div></div>
   <div class="apercu" style="left:67%;top:4%;width:31%;height:52%;opacity:.25"><small style="color:#6c7bb8;position:absolute;top:6px;left:8px">Aperçu</small></div>`,
  etapes:[
    {l:'Vous demandez une page de présentation pour votre entreprise.',b:[{de:'orchestrateur',t:'Crée-moi une page de présentation.',dx:2,dy:-24}]},
    {l:'L\'atelier, une machine virtuelle dédiée au code, ouvre son espace de travail.',lien:['orchestrateur-atelier'],b:[{de:'atelier',t:'Je lance mon espace de travail.',dx:4,dy:-24},{de:'atelier',t:'Quelles couleurs utiliser ?',dx:4,dy:-10},{de:'graphiste',t:'Bleu nuit, cyan et violet.',dx:-6,dy:14}]},
    {l:'Il écrit le code, puis le lance pour vérifier le résultat.',lien:['graphiste-atelier'],b:[{de:'atelier',t:'Compris, j\'écris le code.',dx:4,dy:-24}],f:async(pl,j)=>{
      const L=['const page = createPage()','page.addSection("hero")','page.addButton("Découvrir")','page.couleurs("nuit","cyan","violet")','await deploy(page)'];const z=pl.querySelector('.lignes');
      for(const l of L){if(j!==_jeton)return;const d=document.createElement('div');z.appendChild(d);for(const c of l){d.textContent+=c;await attente(22)}}
      const a=pl.querySelector('.apercu');a.style.opacity=1;a.innerHTML+='<b style="background:linear-gradient(90deg,#42d7ff,#c08bff);-webkit-background-clip:text;background-clip:text;color:transparent">Cyborg Clipia</b><span class="btn-a">Découvrir</span>';sonPop(3)}},
    {l:'Le rendu est prêt. Le graphiste le vérifie.',efface:true,b:[{de:'atelier',t:'Aperçu prêt.',dx:4,dy:-24},{de:'atelier',t:'Peux-tu vérifier le rendu ?',dx:4,dy:-10},{de:'graphiste',t:'Rendu validé de mon côté.',dx:-6,dy:14}]},
    {l:'L\'orchestrateur reçoit le résultat. Vous décidez de la mise en ligne.',b:[{de:'orchestrateur',t:'Parfait, je transmets.',dx:2,dy:-24}]}]};
const SC_ENTREPRISES={titre:'Aide aux entreprises',
  agents:[{id:'prospecteur',nom:'Prospecteur',x:9,y:50},{id:'auditeur',nom:'Auditeur',x:66,y:52},{id:'comptable',nom:'Comptable',x:90,y:18},{id:'secretaire',nom:'Secrétaire',x:90,y:84}],liens:[['prospecteur','auditeur'],['auditeur','comptable'],['comptable','secretaire']],
  decor:[['Vélo Azur','Site en HTTP',42],['Atelier Oscar','Titre H1 absent',61],['Studio Nova','Liens cassés',78]].map((s,i)=>`<div class="score" data-s="${i}" style="left:24%;top:${8+i*30}%"><b>${s[0]} <small>(exemple)</small></b><small class="def" style="opacity:0">${s[1]}</small> <span class="n" data-v="${s[2]}">0/100</span></div>`).join(''),
  etapes:[
    {l:'Le prospecteur repère les entreprises à contacter.',b:[{de:'prospecteur',t:'Analyse ces trois sites.',dx:2,dy:-26}]},
    {l:'L\'auditeur web vérifie chaque site, un par un.',lien:['prospecteur-auditeur'],b:[{de:'auditeur',t:'Je m\'en occupe.',dx:-4,dy:-24}],f:async(pl,j)=>{
      for(const s of pl.querySelectorAll('.score')){const n=s.querySelector('.n'),v=+n.dataset.v;for(let k=0;k<=v;k+=3){if(j!==_jeton)return;n.textContent=Math.min(k,v)+'/100';await attente(18)}n.textContent=v+'/100';s.querySelector('.def').style.opacity=1;sonPop(1)}}},
    {l:'Le comptable établit les devis à partir des défauts relevés.',efface:true,lien:['auditeur-comptable'],b:[{de:'prospecteur',t:'Chiffre les corrections de Vélo Azur.',dx:2,dy:12},{de:'comptable',t:'Devis prêt : D-2026-044.',dx:-6,dy:-14}],g:[[80,3,'Devis D-2026-044']]},
    {l:'Le secrétaire prépare les relances. Vous validez, puis il envoie.',lien:['comptable-secretaire'],b:[{de:'secretaire',t:'Je prépare la relance de Vélo Azur.',dx:-6,dy:-22},{de:'secretaire',t:'Brouillon prêt, à valider.',dx:-6,dy:-8}],g:[[78,95,'Brouillon à valider']]},
    {l:'Tous les résultats sont réunis dans votre tableau de bord.',b:[]}]};

/* ═══ PAGE 7 : UNE APPLI DE LOCATION (chambres d'hôtes) SUR TÉLÉPHONE ═══════ */
const SVG_MAISON=`<svg viewBox="0 0 200 120" preserveAspectRatio="xMidYMid slice"><defs><linearGradient id="cielM" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffb4a2"/><stop offset=".6" stop-color="#ffd6a5"/><stop offset="1" stop-color="#fdf0d5"/></linearGradient></defs>
 <rect width="200" height="120" fill="url(#cielM)"/><circle cx="160" cy="34" r="14" fill="#fff3b0"><animate attributeName="cy" values="40;30;40" dur="8s" repeatCount="indefinite"/></circle>
 <g fill="#ffffffcc"><ellipse cx="40" cy="22" rx="18" ry="6"><animate attributeName="cx" values="30;60;30" dur="14s" repeatCount="indefinite"/></ellipse></g>
 <path d="M0 95 Q50 75 100 90 T200 85 V120 H0Z" fill="#9bc68a"/><path d="M0 105 Q60 90 120 102 T200 98 V120 H0Z" fill="#7aa86b"/>
 <rect x="62" y="58" width="76" height="44" fill="#f4e1c1"/><path d="M56 60 L100 32 L144 60Z" fill="#c2614b"/>
 <rect x="74" y="70" width="14" height="14" fill="#7fb7d9"/><rect x="112" y="70" width="14" height="14" fill="#7fb7d9"/><rect x="93" y="80" width="14" height="22" fill="#8b5a3c"/>
 <g fill="#b48ad8"><circle cx="66" cy="100" r="4"/><circle cx="74" cy="102" r="3.5"/><circle cx="130" cy="100" r="4"/><circle cx="138" cy="102" r="3.5"/></g></svg>`;
const SVG_CHAMBRE=(c1,c2)=>`<svg viewBox="0 0 120 90" preserveAspectRatio="xMidYMid slice"><rect width="120" height="90" fill="${c1}"/><rect x="70" y="10" width="34" height="30" fill="#bfe3ff" stroke="#fff" stroke-width="3"/>
 <rect x="10" y="50" width="70" height="26" rx="4" fill="#fff"/><rect x="10" y="44" width="22" height="12" rx="4" fill="${c2}"/><rect x="34" y="44" width="22" height="12" rx="4" fill="${c2}"/><rect x="10" y="62" width="70" height="14" rx="3" fill="${c2}" opacity=".7"/>
 <rect x="0" y="76" width="120" height="14" fill="#c9a27e"/></svg>`;
const ECRANS_TEL=[
  ()=>`<div class="code">// appli « La Maison des Lilas »\nconst appli = creerAppli("réservation")\nappli.page("Accueil", photos)\nappli.page("Chambres", chambres)\nappli.calendrier({ nuitsMin: 1 })\nappli.paiement("sécurisé")\nappli.tester("téléphone") ✓</div>`,
  ()=>`<div class="hero">${SVG_MAISON}</div><h4>La Maison des Lilas</h4><span class="doux">Chambres d'hôtes · Provence · ★ 4,9</span><span>Trois chambres au calme, petit-déjeuner maison, piscine.</span><div class="bouton">Voir les chambres</div>`,
  ()=>`<b style="font-size:1.2em">Nos chambres</b>${[['Lavande','#e9d5ff','#a855f7',85],['Olivier','#dcfce7','#16a34a',75],['Tournesol','#fef3c7','#f59e0b',95]].map((c,i)=>`<div class="ch" style="animation-delay:${i*.18}s"><div class="ph">${SVG_CHAMBRE(c[1],c[2])}</div><div><b>${c[0]}</b><span class="doux">2 personnes · vue jardin</span><br><span class="px">${c[3]} € / nuit</span></div></div>`).join('')}`,
  ()=>`<b style="font-size:1.2em">Chambre Lavande</b><span class="doux">Choisissez vos dates</span><div class="cal">${['L','M','M','J','V','S','D'].map(d=>`<i style="color:#8a7d96">${d}</i>`).join('')}${Array.from({length:28},(_,i)=>`<i data-d="${i+1}">${i+1}</i>`).join('')}</div><div class="tot doux">—</div><div class="bouton">Réserver</div>`,
  ()=>`<div class="okc"><div class="v">✓</div><b style="font-size:1.25em">Réservation confirmée</b><span>Chambre Lavande · 14 → 17 juin<br>3 nuits · 255 €</span><span class="doux">Paiement sécurisé · e-mail envoyé</span></div>`
];
async function pageLocation(j){
  const sc={titre:'Exemple : une appli de location pour vos chambres d\'hôtes',
    agents:[{id:'vous',nom:'Vous',x:12,y:10},{id:'orchestrateur',nom:'Orchestrateur',x:12,y:40},{id:'graphiste',nom:'Graphiste',x:12,y:70},{id:'atelier',nom:'Atelier (VM)',x:34,y:90}],
    liens:[['vous','orchestrateur'],['orchestrateur','graphiste'],['orchestrateur','atelier']],
    decor:`<div class="tel" style="left:62%;top:50%;transform:translate(-50%,-50%)"><div class="ecr"></div></div>`,
    etapes:[]};
  const montre=(pl,i)=>{const e=pl.querySelector('.tel .ecr');e.outerHTML=`<div class="ecr">${ECRANS_TEL[i]()}</div>`;sonPop(i)};
  sc.etapes=[
    {l:'Vous demandez : « Crée-moi une appli de réservation pour mes chambres d\'hôtes. »',lien:['vous-orchestrateur'],b:[{de:'vous',t:'Crée-moi une appli de réservation pour mes chambres d\'hôtes.',dx:2,dy:-8}]},
    {l:'L\'atelier écrit l\'application et la teste sur un téléphone.',efface:true,lien:['orchestrateur-atelier'],b:[{de:'atelier',t:'Je code l\'appli et je la teste.',dx:-4,dy:-16}],f:async pl=>{montre(pl,0);await attente(1600)}},
    {l:'Le graphiste choisit les couleurs et les photos des chambres.',lien:['orchestrateur-graphiste'],b:[{de:'graphiste',t:'Lilas et rose, photos lumineuses.',dx:4,dy:-14}],f:async pl=>{montre(pl,1);await attente(2200);montre(pl,2)}},
    {l:'Vos clients choisissent leurs dates et réservent en trois touches.',efface:true,f:async(pl,j)=>{montre(pl,3);await attente(600);
      for(const d of [14,15,16,17]){if(j!==_jeton)return;const c=pl.querySelector(`.cal i[data-d="${d}"]`);if(c){c.classList.add(d===14||d===17?'sel':'mid');sonBulle()}await attente(380)}
      const t=pl.querySelector('.tel .tot');if(t)t.innerHTML='<b style="color:#5b2d8a">3 nuits · 255 €</b>';await attente(900)}},
    {l:'La réservation est confirmée. L\'appli est prête à publier.',f:async pl=>{montre(pl,4);sonDing()},b:[{de:'orchestrateur',t:'Appli prête. On la publie ?',dx:4,dy:-14}]}
  ];
  await jouerScene(sc,j);
}

/* ═══ PAGE 8 : DES AGENTS MONTENT UNE SOCIÉTÉ DE PUBLICITÉ ══════════════════ */
const SVG_AFFICHE=`<svg viewBox="0 0 120 160" style="height:88%;border-radius:8px;box-shadow:0 8px 30px #000a"><defs><linearGradient id="afA" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ff4f6d"/><stop offset=".55" stop-color="#ffb347"/><stop offset="1" stop-color="#2a1250"/></linearGradient></defs>
 <rect width="120" height="160" fill="url(#afA)"/><circle cx="60" cy="88" r="30" fill="#fff3b0" opacity=".85"><animate attributeName="r" values="28;32;28" dur="3s" repeatCount="indefinite"/></circle>
 <rect x="47" y="70" width="26" height="46" rx="6" fill="#1b1036"/><rect x="47" y="80" width="26" height="14" fill="#ff4f6d"/><text x="60" y="90" font-size="7" fill="#fff" text-anchor="middle" font-weight="900">NOVA</text>
 <path d="M54 66 q-4-8 0-14 M66 66 q4-8 0-14" stroke="#fff" stroke-width="2" fill="none" opacity=".8"><animate attributeName="opacity" values=".2;.9;.2" dur="2s" repeatCount="indefinite"/></path>
 <text x="60" y="24" font-size="15" fill="#fff" text-anchor="middle" font-weight="900" letter-spacing="2">NOVA</text><text x="60" y="140" font-size="8" fill="#fff" text-anchor="middle" font-style="italic">Réveillez votre journée.</text></svg>`;
const IMG_FILM=i=>`<svg viewBox="0 0 160 100" preserveAspectRatio="xMidYMid slice"><rect width="160" height="100" fill="${['#2a1250','#ff4f6d','#ffb347','#1b1036'][i]}"/>${[
  '<circle cx="80" cy="70" r="26" fill="#ffb347"/><rect y="70" width="160" height="30" fill="#1b1036"/>',
  '<rect x="64" y="22" width="32" height="58" rx="8" fill="#1b1036"/><rect x="64" y="40" width="32" height="16" fill="#ffb347"/>',
  '<circle cx="60" cy="50" r="18" fill="#fff3"/><circle cx="100" cy="46" r="14" fill="#fff5"/><text x="80" y="88" font-size="14" fill="#fff" text-anchor="middle">⚡</text>',
  '<text x="80" y="58" font-size="22" fill="#fff" text-anchor="middle" font-weight="900">NOVA</text>'][i]}</svg>`;
async function pagePub(j){
  const R=html=>{const r=document.querySelector('#introX10 .rendu');if(r){r.innerHTML=`<div>${html}</div>`;sonPop(2)}};
  const sc={titre:'Exemple : vos agents créent une société de publicité',
    agents:[{id:'kiera',nom:'Kiera',x:8,y:12},{id:'da',nom:'Directrice artistique',x:8,y:50},{id:'redacteur',nom:'Rédacteur',x:8,y:88},
      {id:'graphiste',nom:'Graphiste',x:92,y:12},{id:'videaste',nom:'Vidéaste',x:92,y:50},{id:'media',nom:'Média planneur',x:92,y:88}],
    decor:`<div class="rendu" style="left:21%;top:4%;width:58%;height:92%"><div><span style="color:#6c7bb8">Le résultat apparaîtra ici</span></div></div>`,etapes:[]};
  sc.etapes=[
    {l:'Vous confiez une campagne : lancer la boisson Nova d\'un client.',b:[{de:'kiera',t:'Un client veut lancer sa boisson « Nova ».',dx:6,dy:-4}],f:async()=>R('<b style="font-size:1.2em">📋 Brief</b><span>Client : Café Nova<br>Nouvelle boisson énergisante<br>Cible : 18 à 35 ans · budget 2 400 €</span>')},
    {l:'La directrice artistique fixe l\'univers : couleurs, logo, ambiance.',b:[{de:'da',t:'Énergie, lever du soleil, orange et rose.',dx:6,dy:-6}],f:async()=>R('<div class="pal"><i style="background:#ff4f6d"></i><i style="background:#ffb347"></i><i style="background:#fff3b0"></i><i style="background:#2a1250"></i></div><div class="lgo">NOVA</div><small style="color:#9aa6d6">Planche de tendances validée</small>')},
    {l:'Le rédacteur trouve le slogan.',b:[{de:'redacteur',t:'Slogan : « Réveillez votre journée. »',dx:6,dy:-10}],f:async(pl,j)=>{R('<div class="lgo">NOVA</div><div class="slogan" id="sl"></div>');const s=document.getElementById('sl');for(const c of '« Réveillez votre journée. »'){if(j!==_jeton||!s)return;s.textContent+=c;await attente(40)}}},
    {l:'Le graphiste compose l\'affiche.',efface:true,b:[{de:'graphiste',t:'Affiche prête en trois formats.',dx:-6,dy:-4}],f:async()=>R(SVG_AFFICHE)},
    {l:'Le vidéaste monte un spot de quinze secondes, image après image.',b:[{de:'videaste',t:'Spot de 15 secondes monté.',dx:-6,dy:-8}],f:async(pl,j)=>{
      R(`<b>🎬 Spot vidéo · 15 s</b><div class="film">${[0,1,2,3].map(i=>`<div>${IMG_FILM(i)}</div>`).join('')}</div><div class="brr"><i></i></div>`);
      await attente(80);const b=document.querySelector('#introX10 .rendu .brr i');if(b)b.style.width='100%';
      const f=[...document.querySelectorAll('#introX10 .rendu .film div')];for(const d of f){if(j!==_jeton)return;d.classList.add('on');sonBulle();await attente(850)}}},
    {l:'Le média planneur prépare la diffusion sur les réseaux.',efface:true,b:[{de:'media',t:'Publication planifiée sur 3 réseaux.',dx:-6,dy:-10}],f:async(pl,j)=>{
      R(`<b>📱 Campagne réseaux</b><div class="posts">${[0,1,2].map(i=>`<div class="post"><div class="im">${IMG_FILM([1,3,0][i])}</div><div style="padding:4px">❤ <span class="lk">0</span></div></div>`).join('')}</div>`);
      const L=[...document.querySelectorAll('#introX10 .rendu .lk')];for(let k=0;k<=40;k++){if(j!==_jeton)return;L.forEach((e,i)=>e.textContent=Math.round(k*[31,54,22][i]));await attente(40)}}},
    {l:'Tout est réuni : la campagne est prête, il ne manque que votre validation.',b:[{de:'kiera',t:'Voici la campagne complète.',dx:6,dy:-4}],f:async()=>{R('<div class="fin">✓ Campagne Nova prête</div><span>Logo · Slogan · Affiche · Spot 15 s · 3 réseaux</span><span style="color:#9aa6d6">Budget 2 400 € · à valider</span>');sonDing()}}
  ];
  await jouerScene(sc,j);
}

/* ═══ PAGE : LES CONNECTEURS MCP (ils tournent autour de Clipia, elle les montre) ═══ */
const MCP_VITRINE=[
  {id:'elevenlabs',nom:'ElevenLabs',ico:'🗣',c:'#ffffff',d:'ta voix et ton super agent'},
  {id:'anythingmcp',nom:'AnythingMCP',ico:'🧩',c:'#42d7ff',d:'des dizaines d\'applis en un seul connecteur'},
  {id:'gmail',nom:'Gmail',ico:'✉️',c:'#ff5a4f',d:'lire, trier et répondre à tes mails'},
  {id:'tiktok',nom:'TikTok',ico:'🎵',c:'#ff2b6a',d:'publier tes vidéos'},
  {id:'instagram',nom:'Instagram',ico:'📸',c:'#ff4fd8',d:'publier tes Reels'},
  {id:'facebook',nom:'Facebook',ico:'👍',c:'#3b82ff',d:'publier sur ta page'},
  {id:'agenda',nom:'Agenda',ico:'📅',c:'#4f8cff',d:'tes rendez-vous'},
  {id:'drive',nom:'Drive',ico:'📁',c:'#ffc94f',d:'tes documents'},
  {id:'github',nom:'GitHub',ico:'🐙',c:'#c9d4ff',d:'ton code et tes projets'},
  {id:'notion',nom:'Notion',ico:'📝',c:'#e8e8e8',d:'tes notes'},
  {id:'slack',nom:'Slack',ico:'💬',c:'#c86bff',d:'ton équipe'},
  {id:'telegram',nom:'Telegram',ico:'✈️',c:'#3fb6ff',d:'tes messages'},
  {id:'shopify',nom:'Shopify',ico:'🛍',c:'#5fd068',d:'ta boutique'},
  {id:'canva',nom:'Canva',ico:'🎨',c:'#4fe0d0',d:'tes visuels'},
  {id:'stripe',nom:'Stripe',ico:'💳',c:'#8f7bff',d:'tes paiements'}];
function listeMcp(){
  let l=[];try{if(window.PLUS&&typeof PLUS.mcpListe==='function')l=PLUS.mcpListe()||[]}catch(e){}
  const vus=new Set(),out=[];
  for(const x of l.concat(MCP_VITRINE)){const k=String(x.id||x.nom).toLowerCase();if(vus.has(k))continue;vus.add(k);const v=MCP_VITRINE.find(m=>m.id===k)||{};out.push({id:k,nom:x.nom||v.nom||k,ico:x.ico||v.ico||'🔌',c:v.c||'#9fe9ff',d:v.d||x.desc||'',connecte:!!x.connecte})}
  return out.slice(0,14);
}
const CSS_MCP=`.mcpU{position:relative;width:min(92vw,560px,62vh);aspect-ratio:1;margin:0 auto}
.mcpU .orb{position:absolute;inset:0;animation:mcpTour 38s linear infinite}
.mcpU.vite .orb{animation-duration:9s}
@keyframes mcpTour{to{transform:rotate(360deg)}}
.mcpU .ch{position:absolute;width:clamp(48px,13vw,74px);aspect-ratio:1;margin:calc(clamp(48px,13vw,74px)/-2) 0 0 calc(clamp(48px,13vw,74px)/-2);border-radius:50%;display:grid;place-items:center;background:radial-gradient(circle at 35% 30%,#2a3480,#0d1238);border:2px solid var(--c);box-shadow:0 0 14px color-mix(in srgb,var(--c) 55%,transparent);transition:transform .45s cubic-bezier(.2,.9,.3,1.4),box-shadow .45s,opacity .5s;opacity:0}
.mcpU .ch.vu{opacity:1}
.mcpU .ch>div{animation:mcpTour 38s linear infinite reverse;display:grid;place-items:center;text-align:center}
.mcpU.vite .ch>div{animation-duration:9s}
.mcpU .ch b{font-size:clamp(20px,5.4vw,32px);line-height:1}
.mcpU .ch small{position:absolute;top:104%;white-space:nowrap;font-size:clamp(9px,2.4vw,12px);color:#dfe6ff;text-shadow:0 0 6px #000}
.mcpU .ch.on{transform:scale(1.35);box-shadow:0 0 36px var(--c),0 0 70px color-mix(in srgb,var(--c) 50%,transparent);z-index:3}
.mcpU .ch.ok::after{content:'✓';position:absolute;right:-4px;top:-4px;width:20px;height:20px;border-radius:50%;background:#2fd27a;color:#04210f;font:700 12px/20px sans-serif;text-align:center}
.mcpU svg.fx{position:absolute;inset:0;width:100%;height:100%;overflow:visible;pointer-events:none}
.mcpU svg.fx line{stroke:#42d7ff;stroke-width:.5;opacity:.25;stroke-dasharray:2 2;animation:mcpFlux 1.2s linear infinite}
.mcpU svg.fx line.on{stroke:#fff;stroke-width:1.1;opacity:1;filter:drop-shadow(0 0 2px #42d7ff)}
@keyframes mcpFlux{to{stroke-dashoffset:-8}}
.mcpU svg.fx path.laser{stroke:#ff6bd8;stroke-width:1.4;fill:none;filter:drop-shadow(0 0 3px #ff6bd8);opacity:0;transition:opacity .25s}
.mcpU svg.fx path.laser.on{opacity:1}
.mcpU .coeur{position:absolute;left:50%;top:50%;width:34%;aspect-ratio:1;transform:translate(-50%,-50%);border-radius:50%;overflow:hidden;border:3px solid #42d7ff;box-shadow:0 0 30px #42d7ff,0 0 80px #c86bff88;z-index:2}
.mcpU .coeur img,.mcpU .coeur video{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
.mcpU .halo{position:absolute;left:50%;top:50%;width:46%;aspect-ratio:1;transform:translate(-50%,-50%);border-radius:50%;border:2px dashed #c86bff88;animation:mcpTour 12s linear infinite reverse}
.mcpU .halo.h2{width:58%;border:1px solid #42d7ff55;animation-duration:20s;animation-direction:normal}
.mcpU .doigt{position:absolute;left:50%;top:50%;width:0;height:0;z-index:4;transition:transform .5s cubic-bezier(.45,.1,.25,1.15)}
.mcpU .doigt span{position:absolute;left:0;top:-14px;font-size:clamp(22px,6vw,34px);transform-origin:0 50%;filter:drop-shadow(0 0 6px #42d7ff);margin-left:calc(min(92vw,560px,62vh)*.19)}
.mcpU .agt{position:absolute;bottom:-15%;left:50%;transform:translateX(-50%);display:flex;gap:6px;opacity:0;transition:opacity .6s}
.mcpU .agt.on{opacity:1}.mcpU .agt i{font-style:normal;font-size:12px;padding:3px 8px;border-radius:12px;background:#151b4a;border:1px solid #42d7ff66}`;
async function pageMcp(j){
  const zone=document.querySelector('#introX10 .scene'),leg=document.querySelector('#introX10 .legende');
  const L=listeMcp(),n=L.length;
  const pos=i=>{const a=-Math.PI/2+i*2*Math.PI/n;return{x:50+41*Math.cos(a),y:50+41*Math.sin(a),a}};
  zone.innerHTML=`<style>${CSS_MCP}</style><div class="sur">Connecteurs MCP</div><h1 class="titre">Branchez Clipia sur toutes vos applis</h1>
   <div class="mcpU"><div class="halo"></div><div class="halo h2"></div><div class="orb">
    <svg class="fx" viewBox="0 0 100 100">${L.map((m,i)=>{const p=pos(i);return `<line data-l="${i}" x1="50" y1="50" x2="${p.x}" y2="${p.y}"/>`}).join('')}</svg>
    ${L.map((m,i)=>{const p=pos(i);return `<div class="ch ${m.connecte?'ok':''}" data-i="${i}" style="left:${p.x}%;top:${p.y}%;--c:${m.c}"><div><b>${m.ico}</b><small>${esc(m.nom)}</small></div></div>`}).join('')}</div>
    <div class="coeur"><img src="intro/mini.jpg" alt=""><video poster="data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7" src="intro/mini-parle.mp4" muted playsinline loop style="opacity:0"></video></div>
    <div class="doigt"><span>👉</span></div><div class="agt"><i>🤖 Léo</i><i>🦉 Hulotte</i><i>🍬 Caramel</i></div></div>`;
  leg.style.visibility='visible';
  const U=zone.querySelector('.mcpU'),orb=U.querySelector('.orb'),vid=U.querySelector('.coeur video'),doigt=U.querySelector('.doigt');
  /* lèvres : la vidéo qui parle tourne quand Clipia parle */
  const lev=()=>{if(j!==_jeton||!U.isConnected)return;const p=!!E.parle;vid.style.opacity=p?1:0;if(p&&vid.paused)vid.play().catch(()=>{});if(!p&&!vid.paused)vid.pause();requestAnimationFrame(lev)};requestAnimationFrame(lev);
  /* angle réel de la puce (l'orbite tourne) pour que le doigt la suive */
  const angleDe=i=>{const r=U.getBoundingClientRect(),e=orb.querySelector(`[data-i="${i}"]`).getBoundingClientRect();return Math.atan2(e.top+e.height/2-(r.top+r.height/2),e.left+e.width/2-(r.left+r.width/2))*180/Math.PI};
  let suivi=-1;const suivre=()=>{if(j!==_jeton||!U.isConnected)return;if(suivi>=0)doigt.style.transform=`rotate(${angleDe(suivi)}deg)`;requestAnimationFrame(suivre)};requestAnimationFrame(suivre);
  const montrer=i=>{orb.querySelectorAll('.ch.on,line.on').forEach(x=>x.classList.remove('on'));if(i<0){suivi=-1;doigt.style.opacity=0;return}
    orb.querySelector(`[data-i="${i}"]`).classList.add('on');orb.querySelector(`[data-l="${i}"]`).classList.add('on');suivi=i;doigt.style.opacity=1;sonPop(i%5)};
  doigt.style.opacity=0;
  leg.textContent='Les connecteurs MCP relient Clipia et ses agents à tes applis : mails, agenda, documents, boutique, voix…';miniOff();
  const v=dire('Avec les connecteurs MCP, je me branche sur tes applis. Regarde !');
  for(let i=0;i<n;i++){if(j!==_jeton)return;orb.querySelector(`[data-i="${i}"]`).classList.add('vu');sonBulle();await attente(140)}
  await v;if(j!==_jeton)return;
  const montres=L.slice(0,Math.min(6,n));
  for(let i=0;i<montres.length;i++){if(j!==_jeton)return;const m=montres[i];montrer(i);
    leg.textContent=`${m.ico} ${m.nom} : ${m.d}`;await dire(`${m.nom}, pour ${m.d}.`);await attente(250)}
  if(j!==_jeton)return;montrer(-1);
  U.classList.add('vite');U.querySelector('.agt').classList.add('on');orb.querySelectorAll('line').forEach(l=>l.classList.add('on'));sonDing();
  leg.textContent='Tu choisis quels connecteurs donner à chaque agent et à chaque projet. Ajoute les tiens dans Cerveaux → Connecteurs MCP.';
  await dire('Tu choisis quels connecteurs donner à chaque agent et à chaque projet. Et tu peux en ajouter autant que tu veux.');
  await attente(700);
}

document.addEventListener('playing',e=>{if(e.target&&e.target.tagName==='VIDEO')e.target.classList.add('joue')},true);
/* bandeau animé posé dans l'écran Connecteurs MCP (emplacement #mcpBandeau, écran du Hub) */
function bandeauMcp(el){
  if(!el||el.dataset.fait)return;el.dataset.fait='1';const L=listeMcp();
  const puces=L.map(m=>`<span class="bp" style="--c:${m.c}"><b>${m.ico}</b>${esc(m.nom)}${m.connecte?' ✓':''}</span>`).join('');
  el.innerHTML=`<style>#mcpBandeau .bd{position:relative;display:flex;align-items:center;gap:10px;padding:10px;border-radius:18px;background:linear-gradient(120deg,#0b0f2e,#1a1150 60%,#0b2a40);border:1px solid #2b3a7a;overflow:hidden;box-shadow:0 0 30px #42d7ff22}
   #mcpBandeau .tt{flex:0 0 auto;width:64px;height:64px;border-radius:50%;overflow:hidden;border:2px solid #42d7ff;box-shadow:0 0 18px #42d7ff,0 0 40px #c86bff66;position:relative}
   #mcpBandeau .tt img{width:100%;height:100%;object-fit:cover}
   #mcpBandeau .tt::after{content:'';position:absolute;inset:-6px;border-radius:50%;border:2px dashed #c86bff99;animation:mcpTour 8s linear infinite}
   #mcpBandeau .dr{flex:1;min-width:0}#mcpBandeau .dt{font-size:13px;color:#dfe6ff;margin-bottom:6px}
   #mcpBandeau .rail{display:flex;gap:8px;width:max-content;animation:mcpDefile 28s linear infinite}
   #mcpBandeau .bp{display:inline-flex;align-items:center;gap:5px;padding:4px 10px;border-radius:14px;background:#151b4a;border:1px solid var(--c);font-size:12px;white-space:nowrap;box-shadow:0 0 8px color-mix(in srgb,var(--c) 40%,transparent)}
   #mcpBandeau .bp.on{transform:scale(1.15);box-shadow:0 0 18px var(--c)}
   #mcpBandeau .doigt{flex:0 0 auto;font-size:22px;animation:mcpPointe 1s ease-in-out infinite alternate}
   @keyframes mcpTour{to{transform:rotate(360deg)}}@keyframes mcpDefile{to{transform:translateX(-50%)}}@keyframes mcpPointe{to{transform:translateX(6px)}}</style>
   <div class="bd"><div class="tt"><img src="intro/mini.jpg" alt=""></div><span class="doigt">👉</span><div class="dr"><div class="dt">Branche-moi sur tes applis : je les donne aux agents et aux projets que tu choisis.</div><div style="overflow:hidden"><div class="rail">${puces}${puces}</div></div></div></div>`;
  let k=0;const iv=setInterval(()=>{if(!el.isConnected)return clearInterval(iv);const b=el.querySelectorAll('.bp');b.forEach(x=>x.classList.remove('on'));if(b.length){b[k%L.length].classList.add('on');b[k%L.length+L.length]?.classList.add('on');k++}},900);
}
new MutationObserver(()=>{const el=document.getElementById('mcpBandeau');if(el&&!el.dataset.fait)bandeauMcp(el)}).observe(document.documentElement,{childList:true,subtree:true});
document.addEventListener('clipia-mcp-pret',()=>bandeauMcp(document.getElementById('mcpBandeau')));

/* ═══ CLIPIA EN BUSTE + SPHÈRE AU NOMBRIL (écran Parler) ═══════════════════════
   - c'est ton tour : la sphère est là, fermée, au nombril
   - elle t'écoute : la sphère s'ouvre, elle dit « Je t'écoute »
   - elle répond : la sphère disparaît, ses lèvres bougent
   Image du corps : intro/corps.jpg (+ corps-parle.mp4) si présents, sinon le visage. */
const BUSTE={nombril:{x:50,y:80},img:'intro/corps.jpg',video:'intro/corps-parle.mp4'};
const busteActif=()=>M.lire('busteClipia',true);
const CSS_BUSTE=`#ciBuste{position:fixed;left:50%;top:calc(env(safe-area-inset-top) + 74px);transform:translateX(-50%);z-index:1;pointer-events:none;display:none;width:min(78vw,380px,calc((100vh - 300px)*.72));transition:opacity .4s}
#ciBuste.on{display:block}
#ciBuste .cadre{position:relative;width:100%;aspect-ratio:var(--ratio,1.125);border-radius:26px;overflow:hidden;box-shadow:0 0 40px #42d7ff44,0 0 90px #c86bff33;-webkit-mask-image:linear-gradient(#000 82%,transparent);mask-image:linear-gradient(#000 82%,transparent)}
#ciBuste .cadre img,#ciBuste .cadre video{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
#ciBuste .cadre img{z-index:1}#ciBuste .cadre video{z-index:2;opacity:0;transition:opacity .2s}
#ciBuste.parle .cadre video.joue{opacity:1}
#ciBuste .neon{position:absolute;inset:-14px;border-radius:34px;border:2px solid #42d7ff66;animation:bNeon 6s linear infinite;pointer-events:none}
@keyframes bNeon{0%{filter:hue-rotate(0)}100%{filter:hue-rotate(360deg)}}
#ciBuste .orbe{position:absolute;z-index:4;left:var(--nx);top:var(--ny);width:24%;aspect-ratio:1;transform:translate(-50%,-50%) scale(1);pointer-events:auto;cursor:pointer;transition:transform .45s cubic-bezier(.2,.9,.3,1.3),opacity .35s}
#ciBuste .orbe .co{position:absolute;inset:0;border-radius:50%;background:radial-gradient(circle at 35% 30%,#e8fbff,#42d7ff 30%,#7c5cff 62%,#14104a);box-shadow:0 0 22px #42d7ff,0 0 50px #c86bff99;animation:bRespire 2.6s ease-in-out infinite}
#ciBuste .orbe .iris{position:absolute;inset:22%;border-radius:50%;background:radial-gradient(circle,#fff 0 12%,#9fe9ff 13% 30%,#0b1a4a 31% 100%);transform:scale(0);transition:transform .45s cubic-bezier(.2,.9,.3,1.4)}
#ciBuste .orbe .an{position:absolute;inset:-18%;border-radius:50%;border:2px solid #9fe9ff;opacity:0}
#ciBuste .orbe .an.a2{inset:-36%;border-color:#c86bff}
@keyframes bRespire{50%{transform:scale(1.06);box-shadow:0 0 32px #42d7ff,0 0 70px #c86bff}}
@keyframes bOnde{0%{transform:scale(.8);opacity:.9}100%{transform:scale(1.5);opacity:0}}
#ciBuste.ecoute .orbe{transform:translate(-50%,-50%) scale(1.25)}
#ciBuste.ecoute .orbe .iris{transform:scale(1)}
#ciBuste.ecoute .orbe .an{animation:bOnde 1.4s ease-out infinite}#ciBuste.ecoute .orbe .an.a2{animation-delay:.7s}
#ciBuste.parle .orbe,#ciBuste.pense .orbe{transform:translate(-50%,-50%) scale(0);opacity:0}
#ciBuste .bulle{position:absolute;z-index:5;left:50%;top:calc(var(--ny) + 16%);transform:translateX(-50%) scale(.6);opacity:0;white-space:nowrap;background:#0b0f2ee6;border:1px solid #42d7ff;border-radius:14px;padding:5px 12px;font-size:14px;color:#eef0ff;transition:all .3s}
#ciBuste.ecoute .bulle{opacity:1;transform:translateX(-50%) scale(1)}
body.busteOn #scene{opacity:.28}`;
function busteEl(){
  let b=document.getElementById('ciBuste');if(b)return b;
  b=document.createElement('div');b.id='ciBuste';
  b.innerHTML=`<style>${CSS_BUSTE}</style><div class="neon"></div><div class="cadre"><img alt="Clipia"><video muted playsinline loop preload="auto" poster="data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7"></video></div>
   <div class="orbe" role="button" aria-label="Parler à Clipia"><div class="an"></div><div class="an a2"></div><div class="co"></div><div class="iris"></div></div><div class="bulle">Je t'écoute…</div>`;
  document.body.appendChild(b);
  const img=b.querySelector('img'),vid=b.querySelector('video');
  /* corps réaliste s'il existe, sinon le visage de la présentation */
  const t=new Image();t.onload=()=>{img.src=BUSTE.img;vid.src=BUSTE.video;b.style.setProperty('--ratio',(t.naturalWidth/t.naturalHeight).toFixed(3));b.style.setProperty('--nx',BUSTE.nombril.x+'%');b.style.setProperty('--ny',BUSTE.nombril.y+'%')};
  t.onerror=()=>{img.src='intro/face.jpg';vid.removeAttribute('src');levres(b.querySelector('.cadre'),b);b.style.setProperty('--ratio','1.125');b.style.setProperty('--nx','50%');b.style.setProperty('--ny','88%')};
  b.style.setProperty('--nx','50%');b.style.setProperty('--ny','88%');t.src=BUSTE.img;
  b.querySelector('.orbe').onclick=()=>{try{ac()}catch(e){}if(typeof window.basculeConv==='function')window.basculeConv();else demarrerEcoute()};
  return b;
}
let _etatBuste='';
setInterval(()=>{
  const vue=document.getElementById('v-parler'),visible=busteActif()&&vue&&vue.classList.contains('on')&&!document.querySelector('#introX10.on,#assist.on,#presX10.on');
  const b=visible?busteEl():document.getElementById('ciBuste');if(!b)return;
  b.classList.toggle('on',!!visible);document.body.classList.toggle('busteOn',!!visible);if(!visible)return;
  const etat=E.parle?'parle':E.ecoute?'ecoute':E.occupe?'pense':'tour';
  if(etat!==_etatBuste){_etatBuste=etat;['parle','ecoute','pense','tour'].forEach(c=>b.classList.toggle(c,c===etat));
    const v=b.querySelector('video');if(etat==='parle')v.play().catch(()=>{});else v.pause()}
},120);
/* « Je t'écoute » dit à voix haute à chaque fois que c'est ton tour de parler (pas à chaque relance silencieuse) */
let _direEcoute=false;
{
  const _parlerB=parler;
  parler=(t,vx)=>{if(E.conversation&&!/^Je t'écoute/.test(String(t||'')))_direEcoute=true;return _parlerB(t,vx)};
  const _basc=window.basculeConv;
  if(_basc)window.basculeConv=function(){const avant=E.conversation;_direEcoute=!avant||E.parle;return _basc.apply(this,arguments)};
  const _demB=demarrerEcoute;
  demarrerEcoute=(...a)=>{
    if(E.ecoute)return;
    if(busteActif()&&E.conversation&&_direEcoute&&E.voixActive){
      _direEcoute=false;parler('Je t\'écoute.',{force:true});
      const t0=Date.now();const att=()=>{if(!E.conversation)return;if(E.parle&&Date.now()-t0<6000)return setTimeout(att,120);setTimeout(()=>{if(E.conversation&&!E.parle&&!E.ecoute&&!E.occupe)_demB(...a)},300)};
      setTimeout(att,250);return}
    _direEcoute=false;return _demB(...a)};
}

const INTRO_TEXTES=["Tu l'imagines, Clipia le crée ! Je suis là pour t'aider à réaliser tes projets.", "Je suis compatible avec Windows, Mac, iOS, Android, et Linux.", "C'est parti, on commence !", "Créez votre équipe comme une entreprise. Un chef d'équipe, des experts, des missions : Clipia organise vos agents en services qui travaillent ensemble, comme une vraie société.", "Vous parlez à Kiera. Elle transmet votre objectif à l'orchestrateur.", "L'orchestrateur distribue les partitions, et chaque agent renvoie la main.", "Tout est prêt. Kiera vous présente le résultat.", "Vous écrivez : « Je veux créer mon agence graphique. »", "L'orchestrateur découpe le travail en cinq étapes.", "Le rédacteur écrit le texte, le graphiste dessine les maquettes.", "L'atelier exporte les fichiers prêts à imprimer.", "Le secrétaire prépare le mail pour le client.", "Rien ne part sans votre validation.", "Vous demandez une page de présentation pour votre entreprise.", "L'atelier, une machine virtuelle dédiée au code, ouvre son espace de travail.", "Il écrit le code, puis le lance pour vérifier le résultat.", "Le rendu est prêt. Le graphiste le vérifie.", "L'orchestrateur reçoit le résultat. Vous décidez de la mise en ligne.", "Le prospecteur repère les entreprises à contacter.", "L'auditeur web vérifie chaque site, un par un.", "Le comptable établit les devis à partir des défauts relevés.", "Le secrétaire prépare les relances. Vous validez, puis il envoie.", "Tous les résultats sont réunis dans votre tableau de bord.", "Vous demandez : « Crée-moi une appli de réservation pour mes chambres d'hôtes. »", "L'atelier écrit l'application et la teste sur un téléphone.", "Le graphiste choisit les couleurs et les photos des chambres.", "Vos clients choisissent leurs dates et réservent en trois touches.", "La réservation est confirmée. L'appli est prête à publier.", "Vous confiez une campagne : lancer la boisson Nova d'un client.", "La directrice artistique fixe l'univers : couleurs, logo, ambiance.", "Le rédacteur trouve le slogan.", "Le graphiste compose l'affiche.", "Le vidéaste monte un spot de quinze secondes, image après image.", "Le média planneur prépare la diffusion sur les réseaux.", "Tout est réuni : la campagne est prête, il ne manque que votre validation.", "Avec les connecteurs MCP, je me branche sur tes applis. Regarde !", "Tu choisis quels connecteurs donner à chaque agent et à chaque projet. Et tu peux en ajouter autant que tu veux."];
const PETITS_TEXTES=['Parfait !','Très bien !','Parfait, c\'est noté.','Très bon choix !','Parfait.','On continue ?','Je t\'écoute.','Passons à la suite.','Remplis ce champ avec ton prénom, s\'il te plaît.'];
/* ═══ DÉROULÉ : les pages s'enchaînent seules, « Passer » à tout moment ════ */
PAGES.push(pageClipia,pageSociete,j=>jouerScene(SC_ORCHESTRE,j),j=>jouerScene(SC_AGENCE,j),j=>jouerScene(SC_LOGICIELS,j),j=>jouerScene(SC_ENTREPRISES,j),pageLocation,pagePub,pageMcp);
function overlay(){
  let o=document.getElementById('introX10');
  if(!o){o=document.createElement('div');o.id='introX10';o.setAttribute('role','dialog');o.setAttribute('aria-label','Présentation de Clipia');document.body.appendChild(o)}
  return o;
}
async function allerPage(i){
  const j=++_jeton;taire();_page=i;
  if(i>=PAGES.length)return terminerIntro();
  const o=overlay();
  o.querySelectorAll('.points i').forEach((p,k)=>p.classList.toggle('on',k===i));
  const leg=o.querySelector('.legende');leg.textContent='';{const k=o.querySelector('.kara');if(k)k.innerHTML=''}leg.style.visibility=i===0?'hidden':'visible';
  o.querySelector('#inSuiv').textContent=i===PAGES.length-1?'Configurer ›':'Passer ›';
  try{await PAGES[i](j)}catch(e){console.warn(e)}
  if(j===_jeton)allerPage(i+1);
}
function lancerIntro(){
  prechargerVoix(INTRO_TEXTES.concat(PETITS_TEXTES));
  const o=overlay();o.classList.add('on');fondStart(false);
  o.innerHTML=`<div class="ih"><span class="marque"><i></i>Clipia X10 Ultra</span><span class="bt"><button id="inVoix">${guideVocal()?'🔊':'🔇'}</button><button id="inSuiv">Passer ›</button><button id="inFin" aria-label="Tout passer">✕</button></span></div>
   <div class="scene"></div><div class="kara"></div><div class="legende" style="display:none"></div><div class="points">${PAGES.map(()=>'<i></i>').join('')}</div>`;
  o.querySelector('#inSuiv').onclick=()=>{_premierToucher=true;ac();allerPage(_page+1)};
  o.querySelector('#inFin').onclick=()=>terminerIntro();
  o.querySelector('#inVoix').onclick=e=>{const v=!guideVocal();M.ecrire('guideVocal',v);e.target.textContent=v?'🔊':'🔇';if(!v)taire()};
  allerPage(0);
}
function terminerIntro(){
  _jeton++;taire();clearInterval(_gestesIv);clearInterval(_visageIv);M.ecrire('introVue',true);
  const o=document.getElementById('introX10');if(o){o.classList.remove('on');o.innerHTML=''}
  if(!E.profil.fait&&guideVocal()){fondStart(true)}else{fondStop()}
  if(!E.profil.fait&&typeof assistant==='function'&&!document.querySelector('#assist.on'))try{assistant(0)}catch(e){}
  else if(!E.profil.fait)guiderEtape(typeof etapeA==='number'?etapeA:0);
}

/* ═══ CONFIGURATION GUIDÉE : Clipia dans les zones vides, qui réagit ════════ */
const GUIDE_ETAPES=[
  ()=>'Pour commencer, dis-moi comment je dois t\'appeler. Remplis ce champ avec ton prénom, puis touche Suivant.',
  ()=>'Choisis si je te tutoie ou si je te vouvoie, mon ton, et la longueur de mes réponses. L\'aperçu te montre comment je parlerai.',
  ()=>'Ici, tu règles ma voix. Choisis une voix, touche Écouter la voix, puis autorise le micro pour pouvoir me parler.',
  ()=>'Voici mon cerveau. Je te conseille Groq : c\'est gratuit et très rapide. Touche Groq, crée ta clé en trois étapes, et colle-la ici. Tu peux aussi passer.',
  ()=>'Voici mes pouvoirs : le code, la musique, les agents, les images et les vidéos. Active ou coupe les images, puis touche Suivant.',
  ()=>'Cette étape est facultative : tu peux relier Clipia sur ton ordinateur. Sinon, touche Passer.',
  ()=>'Tout est prêt'+(E.profil.prenom?', '+E.profil.prenom:'')+' ! Touche Commencer, puis touche la sphère pour me parler.'
];
let _suite=false,_reactT=0;
function placerMiniAssist(){const A=document.getElementById('assist');if(!A||!A.classList.contains('on'))return;const [x,y]=zoneVide(A);miniPlacer(x,y)}
function guiderEtape(n){
  if(!guideVocal()||document.getElementById('introX10')?.classList.contains('on'))return;
  const f=GUIDE_ETAPES[n];if(!f)return;fondStart(true);
  setTimeout(placerMiniAssist,120);
  const pres=document.getElementById('presX10');
  if(pres&&pres.classList.contains('on')){
    miniPlacer(innerWidth-130,innerHeight-260);
    if(!guiderEtape._pres){guiderEtape._pres=true;const t='Pour m\'installer sur ton appareil, touche Installer Clipia X10 Ultra. Ou bien, ouvre-moi dans le navigateur.';miniDit(t,6000);setTimeout(()=>dire(t),300)}
    clearInterval(guiderEtape._iv);guiderEtape._iv=setInterval(()=>{if(!pres.classList.contains('on')){clearInterval(guiderEtape._iv);if(document.getElementById('assist')?.classList.contains('on'))guiderEtape(typeof etapeA==='number'?etapeA:n)}},400);
    return;
  }
  const t=(_suite?'Passons à la suite. ':'')+f();_suite=false;
  const jeton=++guiderEtape._j;
  setTimeout(async()=>{miniDit(t.length>90?t.slice(0,88)+'…':t,5000);await dire(t);
    /* après la voix et le micro (étapes 0 à 2), elle demande « On continue ? » à chaque étape */
    if(n>=3&&jeton===guiderEtape._j&&etapeA===n&&document.getElementById('assist')?.classList.contains('on'))demanderOnContinue(n,jeton)},250);
}
guiderEtape._j=0;
const OUI=/\b(oui|ouais|ok|okay|d'accord|vas-y|vas y|on continue|continue|go|yes|suivant|c'est bon)\b/i;
function ecouterUneFois(){
  return new Promise(res=>{
    const f=window.__clipiaVoix;
    if(NATIF&&f){const o=f.final,oe=f.erreur;f.final=t=>{f.final=o;f.erreur=oe;E.ecoute=false;res(t||'')};f.erreur=()=>{f.final=o;f.erreur=oe;E.ecoute=false;res('')};try{NATIF.ecouter()}catch(e){res('')}return}
    const R=window.SpeechRecognition||window.webkitSpeechRecognition;if(!R)return res('');
    try{const r=new R();r.lang='fr-FR';r.maxAlternatives=3;let fini=false;const fin=t=>{if(!fini){fini=true;res(t||'')}};
      r.onresult=ev=>fin([...ev.results[0]].map(a=>a.transcript).join(' '));r.onerror=()=>fin('');r.onend=()=>fin('');r.start()}catch(e){res('')}
  });
}
async function demanderOnContinue(n,jeton){
  const A=document.getElementById('assist');if(!A)return;
  let z=A.querySelector('#aOui');if(z)z.remove();
  z=document.createElement('div');z.id='aOui';z.style.cssText='display:flex;gap:8px;align-items:center;margin:10px 0 4px';
  z.innerHTML='<input type="text" placeholder="Dis ou tape « oui » pour continuer" style="flex:1;min-width:0" autocomplete="off"><button class="btn p" type="button" style="width:auto;margin:0">Oui ✓</button>';
  const pied=A.querySelector('.pied');if(pied)pied.parentNode.insertBefore(z,pied);else A.appendChild(z);
  const ok=()=>jeton===guiderEtape._j&&etapeA===n&&A.classList.contains('on');
  const continuer=()=>{if(!ok())return;z.remove();_suite=true;const b=A.querySelector('#aSuiv');if(b)b.click()};
  const inp=z.querySelector('input');
  z.querySelector('button').onclick=continuer;
  inp.addEventListener('keydown',e=>{if(e.key==='Enter'&&OUI.test(inp.value))continuer()});
  inp.addEventListener('input',()=>{if(/^\s*oui\s*$/i.test(inp.value))continuer()});
  miniDit('On continue ?',4000);await dire('On continue ?');
  for(let essai=0;essai<2&&ok();essai++){
    const t=await ecouterUneFois();if(!ok())return;
    if(OUI.test(t)){reagir('Parfait !');setTimeout(continuer,500);return}
    if(t&&/\b(non|attends|stop|pas encore)\b/i.test(t)){miniDit('D\'accord, je t\'attends.',3000);await dire('D\'accord, je t\'attends. Dis oui quand tu es prêt.');}
  }
}
function reagir(t){if(!guideVocal())return;const n=Date.now();if(n-_reactT<1800)return;_reactT=n;placerMiniAssist();miniDit(t,1800);dire(t)}
{
  const A=document.getElementById('assist');
  if(A){
    /* une action → « Parfait ! » */
    A.addEventListener('change',e=>{if(e.target.matches('input,select'))reagir(['Parfait !','Très bien !','Parfait, c\'est noté.'][Math.floor(Math.random()*3)])});
    A.addEventListener('click',e=>{
      const el=e.target.closest('.choix,.carte-m,[data-st]');if(el)reagir(['Parfait !','Très bon choix !','Parfait.'][Math.floor(Math.random()*3)]);
    });
    /* Suivant : « Remplis ce champ » si le prénom manque, sinon « Passons à la suite » */
    A.addEventListener('click',e=>{
      const b=e.target.closest('#aSuiv,#aPasse');if(!b)return;
      const p=A.querySelector('#aPrenom');
      if(b.id==='aSuiv'&&p&&!p.value.trim()&&guideVocal()){e.stopPropagation();e.preventDefault();p.focus();p.style.boxShadow='0 0 0 3px #ff7a8a';setTimeout(()=>p.style.boxShadow='',1600);
        _reactT=0;reagir('Remplis ce champ avec ton prénom, s\'il te plaît.');return}
      _suite=true;
    },true);
  }
  addEventListener('resize',()=>setTimeout(placerMiniAssist,200));
}
if(typeof assistant==='function'){
  const _assistantIntro=window.assistant;
  window.assistant=function(n){const r=_assistantIntro.apply(this,arguments);
    if(n===2)try{const c=document.querySelector('#assist .corps');if(c&&!c.querySelector('#aEleven')){const d=document.createElement('div');d.id='aEleven';d.style.marginTop='10px';blocEleven(d,true);c.appendChild(d)}}catch(e){}
    try{guiderEtape(n)}catch(e){}return r};
}

/* ═══ PRÉSENTATION « ULTRA » (14 déc.) : courte, rapide, voix et texte synchronisés ═══
   5 pages (~35 s) : accueil (vraie vidéo + slogan), l'équipe, ce qu'elle crée,
   partout + connecteurs, « prêt à créer ? ». Chaque phrase est dite séparément,
   avec sa propre intonation, et le texte s'allume mot à mot avec la voix.        */
const CSS_U=`/* 10.6 : Clipia reste normale — aucun zoom, aucune rotation de tête (grande Clipia, bulle, buste, agents) */
.cg,.cg .cadre,.cg .cadre img,.cg .cadre video,.tpU,.tpU .cadre,.tpU .cadre img,#ciMini,#ciMini .rd,#ciMini img,#ciMini video,#ciBuste .cadre,#ciBuste .cadre img,#ciBuste .cadre video,.cl .vis,.cl .vis img,.cia .tete,.cia.actif .tete,.dicTete,.dicTete img,.eqin button.tete,.eqin button.tete>*{transform:none!important;scale:none!important;rotate:none!important}
.cl .vis img,.tpU::after,.cg.parle .aur,.dicTete.on,.eqin button.tete.on{animation:none!important}
/* allègement : animations seulement en transform (GPU), plus de flou ni de filtres animés */
.cg .aur{filter:none;opacity:.5;will-change:transform}.cg .aur i{will-change:transform}.cg .aur i:nth-child(n+2){display:none}
.cg .neons i,.cg .neons b{will-change:transform;filter:none!important;animation-name:ciTourne!important}
.cg .neons i:nth-child(1){box-shadow:0 -6px 12px -6px #ff4fd8}.cg .neons i:nth-child(2){box-shadow:0 6px 12px -6px #42d7ff}
.cg.parle .aur{animation:none}
#introX10 .cl .sat i svg{filter:none;will-change:transform}#introX10 .cl .vis img{animation:none}
#introX10 .scene{transition:transform .2s ease-in,opacity .2s ease-in,filter .2s}
#introX10 .scene.sortie{transform:scale(.9);opacity:0;filter:blur(6px)}
#introX10 .scene.entree{animation:uIn .38s cubic-bezier(.2,1.4,.4,1)}
@keyframes uIn{from{transform:scale(1.12);opacity:0;filter:blur(8px)}to{transform:none;opacity:1;filter:none}}
#introX10 .kara{position:relative;z-index:6;margin:6px auto 2px;background:#070a24d9;border:1px solid #42d7ff55;border-radius:18px;padding:8px 14px!important;box-shadow:0 0 30px #000a,0 0 18px #42d7ff33;max-width:min(94vw,780px);min-height:2.6em;text-align:center;font-weight:800;font-size:clamp(20px,5.6vw,34px);line-height:1.25;padding:0 10px;text-shadow:0 2px 12px #000c}
#introX10 .kara:empty{visibility:hidden}
.tpU .cadre img{transition:filter .4s}.tpU.emo-joie .cadre img{filter:brightness(1.15) saturate(1.35)}.tpU.emo-surprise .cadre img{filter:brightness(1.2)}.tpU.emo-surprise{scale:1.06}
#introX10::before{content:"";position:absolute;inset:0;background:#05061a66;pointer-events:none;z-index:0}
#introX10 .kara span{color:#ffffff40;transition:color .08s,text-shadow .08s;display:inline-block;margin:0 .14em}
#introX10 .kara span.dit{color:#fff}
#introX10 .kara span.now{color:#7ff3ff;text-shadow:0 0 14px #42d7ff,0 0 30px #7c5cff;transform:scale(1.08)}
#introX10 .uT{font-size:clamp(28px,8vw,58px);font-weight:900;text-align:center;line-height:1.05;margin:8px 0 2px;background:linear-gradient(90deg,#7ff3ff,#c86bff,#ff4fd8,#7ff3ff);background-size:300% 100%;-webkit-background-clip:text;background-clip:text;color:transparent;animation:uSlam .45s cubic-bezier(.2,1.6,.4,1)}
@keyframes uSlam{from{transform:scale(1.8);opacity:0;filter:blur(10px)}}
@keyframes uGrad{to{background-position:300% 0}}
#introX10 .uS{font-size:12px;letter-spacing:3px;color:#9fdcff;text-transform:uppercase;text-align:center;margin-top:6px;animation:uSlam .4s ease-out}
.tpU{position:relative;width:var(--t,120px);aspect-ratio:540/480;flex:0 0 auto;transition:transform .08s}
.tpU .cadre{position:absolute;inset:0;overflow:hidden;border-radius:50%;-webkit-mask:radial-gradient(60% 66% at 50% 46%,#000 62%,transparent 76%);mask:radial-gradient(60% 66% at 50% 46%,#000 62%,transparent 76%)}
.tpU .cadre img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
.tpU canvas.levres{position:absolute;inset:0;width:100%;height:100%;z-index:2}
.tpU::after{content:"";position:absolute;inset:4%;border-radius:50%;border:2px solid #42d7ff;box-shadow:0 0 18px #42d7ff,inset 0 0 18px #7c5cff66;opacity:.75;animation:uAnneau 2.4s ease-in-out infinite}
@keyframes uAnneau{50%{transform:scale(1.06);opacity:1}}
.uEq{position:relative;width:min(92vw,520px,52vh);aspect-ratio:1;margin:6px auto 0}
.uEq .centre{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);--t:min(40vw,200px,22vh)}
.uEq .ag{position:absolute;width:19%;aspect-ratio:1;transform:translate(-50%,-50%) scale(0);transition:transform .32s cubic-bezier(.2,1.7,.4,1)}
.uEq .ag.on{transform:translate(-50%,-50%) scale(1)}
.uEq .ag b{position:absolute;left:50%;top:100%;transform:translateX(-50%);font-size:12px;white-space:nowrap;color:#fff;text-shadow:0 0 6px #000}
.uMont{position:relative;width:min(92vw,520px);height:min(44vh,330px);margin:8px auto 0;perspective:900px}
.uMont .c{position:absolute;inset:0;border-radius:24px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;font-size:clamp(22px,6vw,36px);font-weight:900;color:#fff;background:radial-gradient(120% 90% at 30% 20%,var(--c) 0%,#14123a 70%);border:2px solid var(--c);box-shadow:0 0 40px color-mix(in srgb,var(--c) 55%,transparent);transform:rotateY(80deg) scale(.8);opacity:0;transition:transform .28s cubic-bezier(.2,1.4,.4,1),opacity .2s}
.uMont .c.on{transform:none;opacity:1}.uMont .c.out{transform:rotateY(-80deg) scale(.8);opacity:0}
.uMont .c i{font-style:normal;font-size:clamp(64px,18vw,120px);filter:drop-shadow(0 6px 18px #000a)}
.uMont .cpt{position:absolute;right:12px;bottom:10px;font-size:13px;font-weight:700;color:#ffffffaa}
.uRow{display:flex;flex-wrap:wrap;gap:10px;justify-content:center;margin:10px auto 0;max-width:min(94vw,640px)}
.uRow>div{display:flex;flex-direction:column;align-items:center;gap:4px;font-size:12px;font-weight:700;transform:scale(0);transition:transform .3s cubic-bezier(.2,1.8,.4,1)}
.uRow>div.on{transform:none}.uRow svg{width:clamp(34px,10vw,52px);height:clamp(34px,10vw,52px)}
.uRow .ch{padding:8px 12px;border-radius:999px;background:#11153a;border:1.5px solid var(--c);box-shadow:0 0 12px color-mix(in srgb,var(--c) 50%,transparent);font-size:14px;flex-direction:row}
.uCta{display:flex;flex-direction:column;align-items:center;gap:12px;margin-top:10px}
.uCta button{border:0;border-radius:999px;font:inherit;font-weight:900;cursor:pointer}
.uCta .go{font-size:clamp(20px,5.6vw,28px);padding:16px 38px;color:#fff;background:linear-gradient(135deg,#42d7ff,#7c5cff,#ff4fd8);box-shadow:0 0 30px #7c5cffaa,0 0 60px #ff4fd855;animation:uPulse 1.1s ease-in-out infinite}
@keyframes uPulse{50%{transform:scale(1.07);box-shadow:0 0 44px #42d7ffcc,0 0 90px #ff4fd888}}
.uCta .fo{font-size:16px;padding:11px 24px;color:#eef0ff;background:#11153acc;border:1.5px solid #42d7ff}
.uCta .np{background:none;color:#9aa6d8;font-size:13px;font-weight:500;text-decoration:underline}
.uFlash{position:fixed;inset:0;z-index:262;pointer-events:none;background:radial-gradient(circle at 50% 45%,#7ff3ff88,transparent 60%);animation:uFl .35s ease-out forwards}
@keyframes uFl{from{opacity:1}to{opacity:0}}`;
{const st=document.createElement('style');st.textContent=CSS_U;document.head.appendChild(st)}

/* son de passage court (0,35 s) */
function sonSwoosh(){const a=ac();if(!a)return;const t0=a.currentTime,d=.35;
  try{const n=a.createBuffer(1,a.sampleRate*d,a.sampleRate),x=n.getChannelData(0);for(let i=0;i<x.length;i++)x[i]=Math.random()*2-1;
    const s=a.createBufferSource();s.buffer=n;const f=a.createBiquadFilter();f.type='bandpass';f.Q.value=2;f.frequency.setValueAtTime(400,t0);f.frequency.exponentialRampToValueAtTime(4200,t0+d);
    const g=a.createGain();g.gain.setValueAtTime(0,t0);g.gain.linearRampToValueAtTime(.16,t0+d*.3);g.gain.exponentialRampToValueAtTime(.001,t0+d);s.connect(f).connect(g).connect(a.destination);s.start(t0);s.stop(t0+d)}catch(e){}}
async function sceneU(html){
  const z=document.querySelector('#introX10 .scene');if(!z)return z;
  z.classList.add('sortie');await attente(170);
  z.innerHTML=html;z.classList.remove('sortie','entree');void z.offsetWidth;z.classList.add('entree');
  sonSwoosh();const f=document.createElement('div');f.className='uFlash';document.body.appendChild(f);setTimeout(()=>f.remove(),400);
  return z;
}
/* visage parlant (même image que la vidéo) avec lèvres + mouvements de tête */
function teteParlante(el){
  el.innerHTML='<div class="cadre"><img src="intro/face.jpg" alt=""></div>';el.classList.add('tpU');
  levres(el.querySelector('.cadre'),el);
  return el; /* 10.6 : tête fixe, sans zoom */
}
/* position (en caractères) de la voix dans la phrase en cours */
let _phraseU=null;
function posU(){const P=_phraseU;if(!P||!P.t0)return -1;
  const b=window._bordVoix,now=performance.now();
  if(b&&b.at>=P.t0-50&&b.texte&&P.texte.indexOf(b.texte.slice(0,16))>=0)return b.i+(now-b.at)/1000*P.cps*.6;
  return (now-P.t0)/1000*P.cps;
}
/* karaoké : chaque mot s'allume quand il est dit */
function karaoke(t){
  const k=document.querySelector('#introX10 .kara');if(!k)return;
  let i=0;k.innerHTML=t.split(/\s+/).map(m=>{const d=i;i+=m.length+1;return `<span data-d="${d}" data-f="${i-1}">${esc(m)}</span>`}).join(' ');
  const sp=[...k.children];
  const b=()=>{if(!k.isConnected||_phraseU===null||_phraseU.texte!==t)return;requestAnimationFrame(b);
    const p=posU();sp.forEach(s=>{const d=+s.dataset.d,f=+s.dataset.f;s.classList.toggle('dit',p>=f);s.classList.toggle('now',p>=d-1&&p<f)})};
  requestAnimationFrame(b);
}
/* dit une phrase avec sa propre intonation ; voix du téléphone ou du navigateur (gratuite) */
function phrase(t,o={}){
  const j=++_jetonDire,h=o.h||1.08,v=o.v||1.18,cps=14.5*v;
  try{appliquerEmotion(o.emo||emotionDe(t))}catch(e){}
  _phraseU={texte:t,t0:0,cps};karaoke(t);
  return new Promise(res=>{
    let fini=false,dem=false;const fin=()=>{if(fini)return;fini=true;clearInterval(iv);clearTimeout(tm);
      const k=document.querySelector('#introX10 .kara');if(k)k.querySelectorAll('span').forEach(s=>{s.classList.add('dit');s.classList.remove('now')});res()};
    const debut=performance.now();
    if(!guideVocal()){_phraseU.t0=debut;window._parole={texte:t,t0:debut,cps};setTimeout(fin,Math.max(900,t.length/cps*1000+250));var iv=0,tm=0;return}
    try{parler(t,{force:true,moteur:'navigateur',hauteur:h,vitesse:v})}catch(e){}
    if(window._parole)window._parole.cps=cps;
    var iv=setInterval(()=>{
      if(j!==_jetonDire)return fin();
      if(E.parle&&!dem){dem=true;_phraseU.t0=performance.now();if(window._parole)window._parole.t0=_phraseU.t0}
      else if(!E.parle&&dem)return fin();
      else if(!dem&&performance.now()-debut>2500){_phraseU.t0=debut;dem=true;setTimeout(fin,t.length/cps*1000)}
    },40);
    var tm=setTimeout(fin,t.length/cps*1000+6000);
  });
}
async function phrases(j,L){for(const x of L){if(j!==_jeton)return false;if(x.avant)try{x.avant()}catch(e){}await phrase(x.t,x);if(j!==_jeton)return false;await attente(x.p||90)}return true}

/* ── page 1 : la vraie vidéo, puis le visage qui dit le slogan ── */
async function pageAccueilU(j){
  const zone=document.querySelector('#introX10 .scene');miniOff();
  zone.innerHTML=clipiaGrande();
  const cg=zone.querySelector('.cg'),tour=cg.querySelector('video.tour'),prof=cg.querySelector('img.fixe');poser(cg,'repos');
  if(!_premierToucher&&!NATIF){
    const b=document.createElement('button');b.className='toucher';b.textContent='▶ Rencontrer Clipia';zone.appendChild(b);
    await new Promise(r=>b.onclick=()=>{_premierToucher=true;ac();b.remove();r()});
  }
  _premierToucher=true;if(j!==_jeton)return;
  let lue=false;try{tour.currentTime=0;tour.muted=!guideVocal();await tour.play();lue=true}catch(e){try{tour.muted=true;await tour.play();lue=true}catch(e2){}}
  if(lue)await new Promise(r=>{let ok=false;const fin=()=>{if(!ok){ok=true;r()}};tour.onended=fin;tour.onerror=fin;setTimeout(fin,(tour.duration>0?tour.duration:6.9)*1000+800);
    const sur=()=>{if(j!==_jeton)return fin();if(!tour.paused&&!tour.ended)requestAnimationFrame(sur)};requestAnimationFrame(sur)});
  if(j!==_jeton)return;
  cg.querySelector('img.face').style.opacity=1;prof.style.opacity=0;tour.style.opacity=0;animerVisage(cg);cg.dataset.libre='1';
  const t=document.createElement('div');t.className='uT';t.style.visibility='hidden';t.textContent=SLOGAN;zone.appendChild(t);
  await phrases(j,[{t:'Tu l\'imagines ?',h:1.18,v:1.20,emo:'surprise',p:40},
                   {t:'Clipia le crée !',h:1.26,v:1.20,emo:'joie',avant:()=>{t.style.visibility='visible';t.style.animation='none';void t.offsetWidth;t.style.animation='';sonDing()},p:250}]);
}
/* ── page 2 : l'organigramme de l'équipe, liaisons NOIRES bien visibles ── */
const CSS_ORG=`.uOrg{position:relative;width:min(94vw,500px,58vh);aspect-ratio:1/1.08;margin:8px auto 0;border-radius:22px;background:linear-gradient(160deg,#f4f7ff,#dfe7ff);border:2px solid #42d7ff;box-shadow:0 0 30px #42d7ff66,0 10px 40px #000a}
.uOrg svg.li{position:absolute;inset:0;width:100%;height:100%;overflow:visible}
.uOrg svg.li path{fill:none;stroke:#000;stroke-width:.9;stroke-linecap:round;stroke-linejoin:round;stroke-dasharray:1;stroke-dashoffset:1;transition:stroke-dashoffset .45s ease-out}
.uOrg svg.li path.on{stroke-dashoffset:0}
.uOrg .uNd{position:absolute;transform:translate(-50%,-50%) scale(0);transition:transform .3s cubic-bezier(.2,1.7,.4,1);display:flex;flex-direction:column;align-items:center}
.uOrg .uNd.on{transform:translate(-50%,-50%) scale(1)}
.uOrg .uNd .rond{width:var(--s);height:var(--s);border-radius:50%;overflow:hidden;border:3px solid #000;background:#0b0f2e;box-shadow:0 0 0 3px var(--c),0 4px 12px #0006}
.uOrg .uNd .rond img{width:100%;height:100%;object-fit:cover}
.uOrg .uNd b{color:#000;font-size:clamp(11px,3vw,15px);font-weight:900;margin-top:3px;white-space:nowrap}
.uOrg .uNd small{color:#222a55;font-size:clamp(9px,2.4vw,11px);font-weight:700;white-space:nowrap;margin-top:-1px;max-width:21vw;overflow:hidden;text-overflow:ellipsis}
.uOrg .uNd.chef .rond{border-width:4px}.uOrg .uNd .rond .tpU{width:100%!important;height:100%;aspect-ratio:auto}.uOrg .uNd .rond .tpU::after{display:none}`;
{const st=document.createElement('style');st.textContent=CSS_ORG;document.head.appendChild(st)}
async function pageEquipeU(j){
  const T=(window.PLUS&&PLUS.equipe)||[];
  const tous=T.length?T:[{id:'clipia',nom:'Clipia',role:'Super agent',c:'#42d7ff'},{id:'kiera',nom:'Kiera',role:'Orchestratrice',c:'#c86bff'}];
  const chef=tous.find(a=>a.id==='clipia')||tous[0],ki=tous.find(a=>a.id==='kiera')||tous[1],sept=tous.filter(a=>a!==chef&&a!==ki).slice(0,7);
  const pos=[[13,64],[37,64],[63,64],[87,64],[25,89],[50,89],[75,89]];
  const N=[{a:chef,x:50,y:12,s:'min(15vw,76px,8.5vh)',k:'chef'},{a:ki,x:50,y:37,s:'min(15vw,76px,9vh)',k:'ki'}].concat(sept.map((a,i)=>({a,x:pos[i][0],y:pos[i][1],s:'min(12vw,58px,7vh)',k:'kx'})));
  const teinte=c=>((hexTeinte(c)-215+360)%360).toFixed(0);
  const L=[`M50 23.5 V29`].concat(sept.map((a,i)=>{const [x,y]=pos[i];return i<4?`M50 48.5 V53 H${x} V${y-6}`:`M50 48.5 V77 H${x} V${y-6}`}));
  const z=await sceneU(`<div class="uS">Ton équipe</div><div class="uT">9 agents experts</div>
    <div class="uOrg"><svg class="li" viewBox="0 0 100 100" preserveAspectRatio="none">${L.map((d,i)=>`<path pathLength="1" data-l="${i}" d="${d}"/>`).join('')}</svg>
    ${N.map((n,i)=>`<div class="uNd ${n.k}" data-n="${i}" style="left:${n.x}%;top:${n.y}%;--s:${n.s};--c:${n.a.c}"><div class="rond">${n.k==='chef'?'<div class="tp" style="--t:100%;width:100%;height:100%"></div>':`<img src="intro/mini.jpg" alt="" style="filter:hue-rotate(${teinte(n.a.c)}deg) saturate(1.3)">`}</div><b>${esc(n.a.nom)}</b><small>${esc(String(n.a.role||'').replace(/\s*\(.*$/,''))}</small></div>`).join('')}</div>`);
  if(!z||j!==_jeton)return;
  const tp=z.querySelector('.uNd.chef .tp');if(tp){tp.style.width='100%';teteParlante(tp)}
  const nd=[...z.querySelectorAll('.uOrg .uNd')],li=[...z.querySelectorAll('.uOrg svg.li path')];
  const montre=async(i,lien)=>{if(lien!=null){li[lien].classList.add('on');await attente(260)}nd[i].classList.add('on');sonPop(i%5)};
  await phrases(j,[
    {t:'Voici ton équipe : neuf agents.',h:1.08,v:1.28,avant:()=>montre(0),p:40},
    {t:'Kiera organise le travail,',h:1.04,v:1.30,avant:()=>montre(1,0),p:20},
    {t:'et sept experts le réalisent, jour et nuit !',h:1.16,v:1.28,emo:'joie',avant:async()=>{for(let i=0;i<sept.length;i++){if(j!==_jeton)return;li[i+1].classList.add('on');await attente(110);nd[i+2].classList.add('on');sonPop(i%5)}},p:350}]);
}
/* ── page 3 : tout ce qu'ils créent, en cartes qui défilent vite ── */
const CREA=[['🌐','Sites web','#42d7ff'],['📱','Applis','#7c5cff'],['🎨','Logos','#ff4fd8'],['🎬','Vidéos','#ff6b6b'],['🎵','Musique','#43e6a8'],['📧','Prospection','#ffc94f'],['🧾','Devis','#4fe0d0']];
async function pageCreeU(j){
  const z=await sceneU(`<div class="uS">Ce qu'ils créent</div><div class="uMont">${CREA.map(c=>`<div class="c" style="--c:${c[2]}"><i>${c[0]}</i>${esc(c[1])}</div>`).join('')}<div class="cpt"></div></div>
    <div style="position:absolute;right:10px;top:4px" id="uTp"></div>`);
  if(!z||j!==_jeton)return;const tp=z.querySelector('#uTp');tp.style.setProperty('--t','min(24vw,110px)');teteParlante(tp);
  const C=[...z.querySelectorAll('.uMont .c')],cpt=z.querySelector('.cpt');let k=-1,go=true;
  const tourne=async()=>{while(go&&j===_jeton){if(k>=0)C[k%C.length].classList.replace('on','out');k++;const c=C[k%C.length];c.classList.remove('out');c.classList.add('on');cpt.textContent=(k%C.length+1)+' / '+C.length;sonBulle();await attente(620);if(k>=C.length-1&&!go)break}};
  tourne();
  await phrases(j,[{t:'Des sites, des applis, des logos,',h:1.1,v:1.32,p:30},{t:'des vidéos et de la musique.',h:1.02,v:1.30,p:60},{t:'Tout ce que tu imagines, en quelques minutes !',h:1.18,v:1.24,emo:'joie',p:150}]);
  go=false;
}
/* ── page 4 : partout + connecteurs ── */
/* vraies icônes officielles (js/marques.js) à la place des émojis */
const LOGO_ID={gmail:'gmail',agenda:'googlecalendar',drive:'googledrive',github:'github',notion:'notion',telegram:'telegram',shopify:'shopify',stripe:'stripe',elevenlabs:'elevenlabs',google:'google',facebook:'facebook',instagram:'instagram',tiktok:'tiktok',x:'x',whatsapp:'whatsapp',youtube:'youtube'};
const logoVrai=id=>{const k=LOGO_ID[String(id||'').toLowerCase()];return k&&typeof logoMarque==='function'?logoMarque(k,16,true):''};
async function pagePartoutU(j){
  const M_=listeMcp().slice(0,10);
  const z=await sceneU(`<div class="uS">Partout avec toi</div><div class="uT">Téléphone, ordi, tablette</div>
    <div class="uRow" id="uOs">${OS.map(o=>`<div>${o[1]}<span>${o[0]}</span></div>`).join('')}</div>
    <div class="uRow" id="uMcp">${M_.map(m=>`<div class="ch" style="--c:${m.c}">${logoVrai(m.id)||m.ico} ${esc(m.nom)}</div>`).join('')}</div>
    <div style="display:flex;justify-content:center;margin-top:10px" id="uTp"></div>`);
  if(!z||j!==_jeton)return;const tp=z.querySelector('#uTp');tp.style.setProperty('--t','min(30vw,130px)');teteParlante(tp);
  const os=[...z.querySelectorAll('#uOs>div')],mc=[...z.querySelectorAll('#uMcp>div')];
  const vague=async(L,ms)=>{for(let i=0;i<L.length;i++){if(j!==_jeton)return;L[i].classList.add('on');sonPop(i%5);await attente(ms)}};
  await phrases(j,[{t:'Sur ton téléphone, ton ordi, partout.',h:1.06,v:1.30,avant:()=>vague(os,170),p:40},{t:'Et branchée à toutes tes applis !',h:1.16,v:1.28,emo:'joie',avant:()=>vague(mc,120),p:200}]);
}
/* ── page 5 : prêt à créer ? ── */
async function pageGoU(j){
  const z=await sceneU(`<div style="display:flex;justify-content:center;margin-top:4px" id="uTp"></div><div class="uT">Prêt à créer ?</div><div class="uS">${esc(SLOGAN)}</div>
    <div class="uCta"><button class="go" id="uGo">🚀 Commencer</button><button class="fo" id="uFo">💳 Voir les formules</button><button class="np" id="uNp">Ne plus afficher la présentation au lancement</button></div>`);
  if(!z||j!==_jeton)return;const tp=z.querySelector('#uTp');tp.style.setProperty('--t','min(46vw,220px)');teteParlante(tp);
  let choisi=false;
  z.querySelector('#uGo').onclick=()=>{choisi=true;terminerIntro()};
  z.querySelector('#uFo').onclick=()=>{choisi=true;terminerIntro();const o=(window.OUTILS_PLUS||[]).find(x=>x.id==='abonnement');if(o)setTimeout(()=>o.ouvrir(),300)};
  z.querySelector('#uNp').onclick=e=>{M.ecrire('introLancement',false);e.target.textContent='✓ Elle ne s\'affichera plus (Menu → Revoir la présentation).'};
  await phrases(j,[{t:'Alors, prêt à créer ?',h:1.22,v:1.20,emo:'surprise',p:60},{t:'C\'est parti !',h:1.28,v:1.22,emo:'joie',p:100}]);
  for(let i=0;i<120&&j===_jeton&&!choisi;i++)await attente(100);
  if(j===_jeton&&!choisi)terminerIntro();
}
PAGES.length=0;PAGES.push(pageAccueilU,pageEquipeU,pageCreeU,pagePartoutU,pageGoU);
/* téléphone : repères de mots de la voix Android (onRangeStart) pour la synchro */
if(NATIF&&window.__clipiaVoix)window.__clipiaVoix.mot=(s)=>{window._bordVoix={texte:(window._parole&&window._parole.texte)||'',i:+s||0,at:performance.now()}};

/* ═══ DÉMARRAGE ════════════════════════════════════════════════════════════ */
if(window.OUTILS_PLUS&&!OUTILS_PLUS.some(o=>o.id==='intro')){
  OUTILS_PLUS.splice(1,0,{id:'superAgentEl',ico:'🤖',nom:'Super agent ElevenLabs',ouvrir:()=>ouvrirSuperAgent()});
  OUTILS_PLUS.splice(1,0,{id:'intro',ico:'🎬',nom:'Revoir la présentation de Clipia',ouvrir:()=>{_premierToucher=false;lancerIntro()}});
  if(window.PLUS&&PLUS.majTiroir)try{PLUS.majTiroir()}catch(e){}
}
window.PLUS=Object.assign(window.PLUS||{},{lancerIntro,terminerIntro,guiderEtape,allerPage,voixEleven,ouvrirSuperAgent,blocEleven,bandeauMcp});
{
  const q=new URLSearchParams(location.search);
  let dejaCetteSession=false;try{dejaCetteSession=!!sessionStorage.getItem('clipia.introSession')}catch(e){}
  if(q.has('intro')||(!dejaCetteSession&&M.lire('introLancement',true))){try{sessionStorage.setItem('clipia.introSession','1')}catch(e){}lancerIntro()}
}

})();
