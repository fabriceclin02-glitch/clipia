'use strict';
/* Clipia X10 — version web installable (10.2.0).
   Enveloppe comme plus.js et plus-x10.js : rien n'est supprimé.
   1. Présentation + installation (Android, iPhone, ordinateur) quand Clipia
      est ouverte dans un navigateur et pas encore installée.
   2. Moteur « Clipia FCML 1.1 » dans la liste des cerveaux (via Ollama).
   3. Choix du cerveau et du modèle PAR CATÉGORIE et PAR AGENT.
   4. Page « Ce qui marche ici » : ce qui marche dans un navigateur, ce qui
      demande l'application Android, dit clairement. */

const WEB_VERSION='10.3.0';
const ENV_WEB=!NATIF;
const INSTALLEE=()=>matchMedia('(display-mode: standalone)').matches||navigator.standalone===true;
const UA=navigator.userAgent;
const PLATEFORME=/iphone|ipad|ipod/i.test(UA)||(/Macintosh/.test(UA)&&navigator.maxTouchPoints>1)?'ios':/android/i.test(UA)?'android':'ordi';

/* ═══ 1. PRÉSENTATION ET INSTALLATION ══════════════════════════════════════ */
{
  const st=document.createElement('style');
  st.textContent=`
#presX10{position:fixed;inset:0;z-index:200;background:radial-gradient(120% 80% at 50% 0%,#1b1660 0%,#080a1c 60%);overflow:auto;display:none;padding:calc(var(--haut,0px) + 22px) 18px calc(var(--bas,0px) + 28px);user-select:text;-webkit-user-select:text}
#presX10.on{display:block}
#presX10 .pw{max-width:560px;margin:0 auto}
#presX10 .tete{text-align:center}
#presX10 .tete img{width:96px;height:96px;border-radius:24px;box-shadow:0 10px 40px #7c5cff66}
#presX10 h1{font-size:30px;margin:12px 0 2px;letter-spacing:.5px}
#presX10 h1 small{font-size:14px;color:var(--cyan);margin-left:6px}
#presX10 .acc{color:var(--doux);margin:0 0 18px}
#presX10 .grille{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:10px;margin:16px 0}
#presX10 .grille div{background:var(--carte);border:1px solid var(--bord);border-radius:14px;padding:10px 12px;font-size:13.5px}
#presX10 .grille b{display:block;font-size:14.5px;margin-bottom:2px}
#presX10 .grille i{font-style:normal;font-size:22px}
#presX10 .actions{display:flex;flex-direction:column;gap:10px;margin:18px 0}
#presX10 .gros{font-size:17px;padding:15px;border-radius:14px;border:0;background:var(--grad);color:#fff;font-weight:700;cursor:pointer}
#presX10 .sec{font-size:15px;padding:12px;border-radius:14px;border:1px solid var(--bord);background:transparent;color:var(--texte);cursor:pointer}
#presX10 .aideI{background:var(--carte2);border:1px solid var(--violet);border-radius:14px;padding:12px 14px;font-size:14px;display:none}
#presX10 .aideI.on{display:block}
#presX10 .pied{color:var(--doux);font-size:12px;text-align:center;margin-top:18px}
.cmp h3{margin:14px 0 6px}.cmp ul{margin:0;padding-left:18px}.cmp li{margin:3px 0;font-size:14px}
.cv-ligne{display:grid;grid-template-columns:1fr;gap:6px;background:var(--carte);border:1px solid var(--bord);border-radius:12px;padding:10px;margin:8px 0}
.cv-ligne b{font-size:14.5px}.cv-ligne .rang{display:flex;gap:6px}.cv-ligne select,.cv-ligne input{flex:1;min-width:0}
`;
  document.head.appendChild(st);
}

const FONCTIONS_PRES=[
  ['🗣','Conversation vocale','Parle-lui, elle te répond à voix haute. Mot de réveil « Clipia ».'],
  ['🧩','Agents','Une équipe de spécialistes et de sous-agents, chacun avec son cerveau.'],
  ['💬','Clipia Chat','10 agents, appels vocaux, sans abonnement.'],
  ['🌐','Studio en ligne','Vidéo, chanson et objet 3D gratuits.'],
  ['🖼','Créer','Images, musiques, clips, diaporamas et code.'],
  ['📁','Projets','Tes créations rangées par projet.'],
  ['⚙','Automatisation','Des missions récurrentes confiées à tes agents.'],
  ['💡','Conseil','Une idée de projet ou de business chaque jour.'],
  ['🔒','Coffre-fort','Tes notes et mots de passe chiffrés sur l\'appareil.'],
  ['🧠','Cerveau au choix','Groq, Gemini, OpenRouter, GLM, Ollama, Clipia FCML 1.1… par catégorie et par agent.']
];

function aideInstallation(){
  if(PLATEFORME==='ios')return `<b>Sur iPhone / iPad :</b><br>1. Ouvre ce lien dans <b>Safari</b>.<br>2. Touche le bouton <b>Partager</b> (carré avec une flèche).<br>3. Choisis <b>« Sur l'écran d'accueil »</b>, puis <b>Ajouter</b>.`;
  if(PLATEFORME==='android')return `<b>Sur Android :</b><br>Dans <b>Chrome</b>, touche le menu <b>⋮</b> en haut à droite, puis <b>« Installer l'application »</b> (ou « Ajouter à l'écran d'accueil »).<br><span class="aide">L'application Android complète (contacts, SMS, appels) reste disponible en APK.</span>`;
  return `<b>Sur ordinateur :</b><br>Dans <b>Chrome</b> ou <b>Edge</b>, clique sur l'icône <b>⊕ Installer</b> à droite de la barre d'adresse (ou menu ⋮ → « Installer Clipia X10 Ultra »).<br><span class="aide">Firefox et Safari sur Mac : ajoute la page à tes favoris, tout fonctionne aussi dans l'onglet.</span>`;
}

async function installerX10(){
  const aide=document.getElementById('presAide');
  try{
    if(typeof invite!=='undefined'&&invite){
      invite.prompt();const r=await invite.userChoice;invite=null;
      const b=document.getElementById('banniere');if(b)b.classList.remove('on');
      if(r&&r.outcome==='accepted'){M.ecrire('presVue',true);fermerPresentation();toast('✓ Clipia X10 Ultra est installée. Tu la retrouves sur ton écran d\'accueil.');return}
    }
  }catch(e){}
  if(aide){aide.innerHTML=aideInstallation();aide.classList.add('on');aide.scrollIntoView({behavior:'smooth',block:'center'})}
}

function ouvrirPresentation(){
  let p=document.getElementById('presX10');
  if(!p){p=document.createElement('div');p.id='presX10';p.setAttribute('role','dialog');p.setAttribute('aria-label','Présentation de Clipia X10 Ultra');document.body.appendChild(p)}
  const dejaInst=INSTALLEE();
  p.innerHTML=`<div class="pw">
   <div class="tete"><img src="icones/clipia-192.png" alt=""><h1>Clipia X10 Ultra<small>${WEB_VERSION}</small></h1>
   <p class="acc">Ton assistante et ton studio créatif IA. Gratuite, sur téléphone, tablette et ordinateur.</p></div>
   <div class="actions">
     ${dejaInst?'<p class="aide" style="text-align:center">✓ Déjà installée sur cet appareil.</p>':'<button class="gros" id="presInst">📲 Installer Clipia X10 Ultra</button>'}
     <div class="aideI" id="presAide"></div>
     <button class="sec" id="presOuvrir">${dejaInst?'Continuer':'Ouvrir dans le navigateur'}</button>
   </div>
   <div class="grille">${FONCTIONS_PRES.map(f=>`<div><i>${f[0]}</i><b>${esc(f[1])}</b>${esc(f[2])}</div>`).join('')}</div>
   <button class="sec" id="presCmp" style="width:100%">Ce qui marche sur cet appareil</button>
   <p class="pied">CLENDAX · Clin Fabrice — tes clés restent sur ton appareil.<br>Lien à partager : <b>${esc(location.origin+location.pathname.replace(/[^/]*$/,''))}</b></p>
  </div>`;
  const bi=document.getElementById('presInst');if(bi)bi.onclick=installerX10;
  document.getElementById('presOuvrir').onclick=()=>{M.ecrire('presVue',true);fermerPresentation()};
  document.getElementById('presCmp').onclick=()=>{fermerPresentation();pageCompat()};
  p.classList.add('on');
}
function fermerPresentation(){const p=document.getElementById('presX10');if(p)p.classList.remove('on')}

if(ENV_WEB){
  /* présentation au premier passage, et chaque fois qu'on arrive avec ?presentation */
  const q=new URLSearchParams(location.search);
  if(q.has('presentation')||(!INSTALLEE()&&!M.lire('presVue',false)))ouvrirPresentation();
  addEventListener('appinstalled',()=>{M.ecrire('presVue',true);fermerPresentation();toast('✓ Clipia X10 Ultra est installée.')});
}

/* ═══ 2. MOTEUR CLIPIA FCML 1.1 ════════════════════════════════════════════ */
{
  const fin={};for(const k of ['pc','libre'])if(MOTEURS[k]){fin[k]=MOTEURS[k];delete MOTEURS[k]}
  MOTEURS.fcml={nom:'Clipia FCML 1.1 (sur ton PC, via Ollama)',court:'💠 FCML 1.1',base:'',defaut:'clipia-fcml:1.1',ph:'(aucune clé)',lien:'https://github.com/fabriceclin02-glitch/clipia/tree/main/fcml',
    desc:'Le modèle de Clipia (4 milliards de paramètres, base Qwen3-4B) qui tourne gratuitement sur ton ordinateur avec Ollama.'};
  Object.assign(MOTEURS,fin);
  if(!ORDRE_SECOURS.includes('fcml'))ORDRE_SECOURS.splice(1,0,'fcml');
}
const fcmlModele=()=>E.modeles.fcml||MOTEURS.fcml.defaut;
async function appelFCML(msgs){
  const base=ollamaUrl();if(!base)throw new Error('Clipia FCML 1.1 : indique l\'adresse d\'Ollama (Réglages → Cerveaux).');
  const r=await net(base+'/v1/chat/completions',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({model:fcmlModele(),messages:msgs,temperature:.6})});
  if(!r.ok)throw new Error(messageHttp(r,'Clipia FCML 1.1'));
  let t='';try{const j=JSON.parse(r.texte);t=((j.choices||[])[0]||{}).message?.content||''}catch(e){t=''}
  t=String(t).replace(/<think>[\s\S]*?<\/think>/g,'').trim();if(!t)throw new Error('Clipia FCML 1.1 : réponse vide.');return t;
}

/* ═══ 3. CERVEAU PAR CATÉGORIE ET PAR AGENT ════════════════════════════════ */
const CATS_CERVEAU=[
  {id:'conversation',ico:'💬',nom:'Conversation'},
  {id:'code',ico:'💻',nom:'Code (appli, site, jeu, script)'},
  {id:'analyse',ico:'📄',nom:'Analyse et textes longs'},
  {id:'image',ico:'🖼',nom:'Images'},
  {id:'musique',ico:'🎵',nom:'Musique et chansons'},
  {id:'video',ico:'🎬',nom:'Clips vidéo et diaporamas'},
  {id:'agents',ico:'🧩',nom:'Équipes d\'agents'}
];
const cfgCats=()=>M.lire('cerveauxCat',{});
function categorieDe(t){
  t=String(t||'');const b=t.toLowerCase();
  if(/^(écris le code de|ecris le code de)/i.test(t)||/\b(code|site|appli|application|script|html|css|bug|programm|jeu)\b/.test(b))return'code';
  if(/^crée une image/i.test(t)||/\b(image|dessin|illustration|affiche|logo|photo)\b/.test(b))return'image';
  if(/^compose une musique/i.test(t)||/\b(musique|chanson|morceau|mélodie)\b/.test(b))return'musique';
  if(/^fais un clip/i.test(t)||/\b(clip|vidéo|video|diaporama|film)\b/.test(b))return'video';
  if(/^crée une équipe/i.test(t)||/\b(équipe d'agents|sous-agents?)\b/.test(b))return'agents';
  if(t.length>400||/analys|résum|compar|document|pdf/.test(b))return'analyse';
  return'conversation';
}
let _texteCourant='';const _pileAgents=[];
const _traiterWeb=window.traiter;
window.traiter=async function(texte){_texteCourant=String(texte||'');return _traiterWeb.apply(this,arguments)};
const _boucleWeb=window.boucle;
window.boucle=async function(o){_pileAgents.push((o&&o.agent)||null);try{return await _boucleWeb.apply(this,arguments)}finally{_pileAgents.pop()}};

function choixActuel(){
  const ag=_pileAgents.length?_pileAgents[_pileAgents.length-1]:(E.agentActif?E.agents.find(a=>a.id===E.agentActif):null);
  if(ag&&ag.cerveau&&ag.cerveau.moteur&&ag.cerveau.moteur!=='auto')return{moteur:ag.cerveau.moteur,modele:ag.cerveau.modele||'',source:'agent « '+ag.nom+' »'};
  const cat=categorieDe(_texteCourant),c=cfgCats()[cat];
  if(c&&c.moteur&&c.moteur!=='auto'){const n=(CATS_CERVEAU.find(x=>x.id===cat)||{}).nom||cat;return{moteur:c.moteur,modele:c.modele||'',source:'catégorie « '+n+' »'}}
  return null;
}
const utilisable=id=>id==='pc'?!!(E.pc&&E.pc.url):id==='libre'?true:!!MOTEURS[id]&&aCle(id);

const _mpWeb=window.moteursPrets;
window.moteursPrets=function(){
  const ch=choixActuel();
  if(!ch||!utilisable(ch.moteur))return _mpWeb.apply(this,arguments);
  const sa=E.auto,sm=E.moteur;E.auto=false;E.moteur=ch.moteur;let l;
  try{l=_mpWeb.apply(this,arguments)}finally{E.auto=sa;E.moteur=sm}
  l=[ch.moteur,...l.filter(x=>x!==ch.moteur)];
  if(typeof pousser==='function')pousser('Cerveau de la '+ch.source+' → '+MOTEURS[ch.moteur].court+(ch.modele?' ('+ch.modele+')':''));
  return l;
};
const _appelChatWeb=window.appelChat;
window.appelChat=async function(id,msgs){
  if(id==='fcml'){
    const ch=choixActuel();const s=E.modeles.fcml;if(ch&&ch.moteur==='fcml'&&ch.modele)E.modeles.fcml=ch.modele;
    try{return await appelFCML(msgs)}finally{E.modeles.fcml=s}
  }
  const ch=choixActuel();
  if(ch&&ch.moteur===id&&ch.modele){const s=E.modeles[id];E.modeles[id]=ch.modele;try{return await _appelChatWeb.apply(this,arguments)}finally{if(s===undefined)delete E.modeles[id];else E.modeles[id]=s}}
  return _appelChatWeb.apply(this,arguments);
};

function optionsMoteurs(val){
  return '<option value="auto">✨ Auto (comme la barre de dialogue)</option>'+Object.keys(MOTEURS).map(k=>`<option value="${k}" ${k===val?'selected':''}>${esc(MOTEURS[k].court)}${utilisable(k)?'':' (non configuré)'}</option>`).join('');
}
async function proposerModeles(sel,dl){
  const id=sel.value;dl.innerHTML='';
  if(id==='auto'||id==='libre'||id==='pc'||!utilisable(id))return;
  try{const l=id==='fcml'?await modelesDe('ollama'):await modelesDe(id);dl.innerHTML=l.slice(0,200).map(x=>`<option value="${esc(x)}">`).join('')}catch(e){}
}
function ligneCerveau(cle,ico,nom,v){
  return `<div class="cv-ligne" data-cv="${esc(cle)}"><b>${ico} ${esc(nom)}</b><div class="rang"><select data-k="m">${optionsMoteurs(v.moteur||'auto')}</select></div>
  <div class="rang"><input type="text" data-k="mod" list="dl-${esc(cle)}" placeholder="Modèle (vide = celui par défaut)" value="${esc(v.modele||'')}"><datalist id="dl-${esc(cle)}"></datalist></div></div>`;
}
function lierLignes(r,enregistrer){
  r.querySelectorAll('.cv-ligne').forEach(l=>{
    const s=l.querySelector('[data-k="m"]'),i=l.querySelector('[data-k="mod"]'),dl=l.querySelector('datalist');
    const maj=()=>enregistrer(l.dataset.cv,{moteur:s.value,modele:i.value.trim()});
    s.onchange=()=>{i.value='';maj();proposerModeles(s,dl)};i.onchange=maj;i.onfocus=()=>{if(!dl.children.length)proposerModeles(s,dl)};
  });
}
function vueCerveaux(){
  const c=cfgCats();
  libre(`<h2>🧠 Cerveaux</h2><p class="aide">Choisis quel cerveau (et quel modèle) travaille pour chaque catégorie et pour chaque agent. « Auto » garde le choix de la barre de dialogue. Si le cerveau choisi ne répond pas, Clipia passe au suivant.</p>
  <h3>Clipia FCML 1.1</h3>
  <div class="champ"><label>Adresse d'Ollama (ton PC ou ton tunnel https)</label><input type="url" id="cvOl" value="${esc(ollamaUrl())}" placeholder="https://xxx.trycloudflare.com"></div>
  <div class="champ"><label>Nom du modèle</label><input type="text" id="cvFm" value="${esc(fcmlModele())}"></div>
  <button class="btn" id="cvFt">${aCle('fcml')?'✓ Activé — tester à nouveau':'Activer et tester FCML 1.1'}</button><p class="aide" id="cvFr">Sur ton PC : <code>cd clipia/fcml</code> puis <code>node construire.mjs</code>.${ENV_WEB&&location.protocol==='https:'?' Dans un navigateur, l\'adresse doit être en <b>https</b> (tunnel) : une page https ne peut pas appeler http://IP-du-PC.':''}</p>
  <h3>Par catégorie</h3>${CATS_CERVEAU.map(x=>ligneCerveau('cat:'+x.id,x.ico,x.nom,c[x.id]||{})).join('')}
  <h3>Par agent</h3>${E.agents.length?E.agents.map(a=>ligneCerveau('ag:'+a.id,'🧩',a.nom,a.cerveau||{})).join(''):'<p class="aide">Aucun agent pour l\'instant.</p>'}
  <p class="aide">Priorité : le cerveau de l'agent qui travaille, sinon celui de la catégorie, sinon Auto.</p>`,r=>{
    lierLignes(r,(cle,v)=>{
      const [t,id]=[cle.slice(0,cle.indexOf(':')),cle.slice(cle.indexOf(':')+1)];
      if(t==='cat'){const o=cfgCats();if(v.moteur==='auto'&&!v.modele)delete o[id];else o[id]=v;M.ecrire('cerveauxCat',o)}
      else{const a=E.agents.find(x=>x.id===id);if(a){if(v.moteur==='auto'&&!v.modele)delete a.cerveau;else a.cerveau=v;sauver()}}
      toast('Enregistré.',1500);
    });
    $('#cvFt',r).onclick=async()=>{
      const u=$('#cvOl',r).value.trim().replace(/\/+$/,''),m=$('#cvFm',r).value.trim()||MOTEURS.fcml.defaut,out=$('#cvFr',r);
      M.ecrire('ollamaUrl',u);E.modeles.fcml=m;sauver();out.textContent='Je teste…';
      try{const t=await appelFCML([{role:'user',content:'Réponds uniquement : ok'}]);E.cles.fcml='local';sauver();out.innerHTML='<span class="ok">✓ FCML 1.1 répond : « '+esc(t.slice(0,40))+' »</span>';
        window.dispatchEvent(new Event('clipia-moteurs'));majMoteur()}
      catch(e){delete E.cles.fcml;sauver();out.innerHTML='<span class="ko">✗ '+esc(e.message)+'</span>'}
    };
  });
}

/* bouton « 🧠 Cerveau » sur chaque agent de l'onglet Agents */
const _majAgentsWeb=window.majAgents;
window.majAgents=function(){
  const r=_majAgentsWeb.apply(this,arguments);
  try{document.querySelectorAll('#pAgents [data-a="edit"]').forEach(b=>{
    const a=E.agents.find(x=>x.id===b.dataset.id);if(!a)return;
    const c=document.createElement('button');c.className='btn mini';c.type='button';
    c.textContent='🧠 '+(a.cerveau&&a.cerveau.moteur&&a.cerveau.moteur!=='auto'?MOTEURS[a.cerveau.moteur]?.court||a.cerveau.moteur:'Auto');
    c.onclick=e=>{e.stopPropagation();vueCerveaux()};b.parentNode.appendChild(c)})}catch(e){}
  return r;
};
if(window.UI)window.UI.majAgents=window.majAgents;

/* ═══ 4. CE QUI MARCHE ICI ═════════════════════════════════════════════════ */
function pageCompat(){
  const reco=!!(window.SpeechRecognition||window.webkitSpeechRecognition)||!!NATIF;
  const film=!!(navigator.mediaDevices&&navigator.mediaDevices.getDisplayMedia&&window.MediaRecorder);
  const notifs='Notification' in window;
  const o=b=>b?'✅':'⛔';
  libre(`<div class="cmp"><h2>Ce qui marche sur cet appareil</h2>
  <p class="aide">${NATIF?'Application Android (APK)':'Navigateur'}${INSTALLEE()?' · installée':''} · Clipia X10 Ultra ${WEB_VERSION}</p>
  <h3>Partout (téléphone, tablette, ordinateur)</h3><ul>
   <li>✅ Conversation écrite, agents et sous-agents, Clipia Chat</li>
   <li>✅ Cerveaux en ligne gratuits (Groq, Gemini, OpenRouter, Pollinations, Libre) et choix par catégorie / par agent</li>
   <li>✅ Projets, Automatisation et Conseil (quand Clipia est ouverte)</li>
   <li>✅ Coffre-fort, MEGA, studio en ligne (vidéo, chanson, 3D)</li></ul>
  <h3>Sur cet appareil</h3><ul>
   <li>${o(reco)} Dictée vocale${reco?'':' : ce navigateur ne la propose pas (prends Chrome, Edge ou Safari)'}</li>
   <li>${o(film)} Enregistrement de l'écran${film?'':' : un navigateur de téléphone ne peut pas filmer l\'écran. Utilise l\'enregistreur intégré du téléphone, ou Clipia sur ordinateur'}</li>
   <li>${o(notifs)} Notifications${notifs?'':(PLATEFORME==='ios'?' : sur iPhone, installe d\'abord Clipia sur l\'écran d\'accueil (iOS 16.4 ou plus)':'')}</li></ul>
  ${NATIF?'':`<h3>Seulement dans l'application Android (APK)</h3><ul>
   <li>⛔ Contacts, SMS, appels et ouverture d'autres applications</li>
   <li>⛔ Installation directe d'applications depuis le Store</li>
   <li>⛔ Voix du téléphone enregistrée dans les clips vidéo (dans le navigateur, la vidéo est faite sans narration enregistrée)</li></ul>
  <p class="aide">Ces boutons restent visibles et expliquent pourquoi ils ne marchent pas ici.</p>`}
  <h3>Ollama et FCML 1.1</h3><p class="aide">${NATIF?'L\'application peut joindre ton PC en http://IP-du-PC:11434.':'Dans un navigateur, l\'adresse d\'Ollama doit être en https (tunnel Cloudflare), et Ollama lancé avec OLLAMA_ORIGINS=*.'}</p>
  ${ENV_WEB&&!INSTALLEE()?'<button class="btn p" id="cmpInst">📲 Installer Clipia X10 Ultra</button>':''}</div>`,r=>{const b=$('#cmpInst',r);if(b)b.onclick=()=>{fermerTout();ouvrirPresentation();installerX10()}});
}

/* ═══ 5. ACCÈS : menu de gauche, Réglages ══════════════════════════════════ */
if(window.OUTILS_PLUS){
  if(!OUTILS_PLUS.some(o=>o.id==='cerveaux'))OUTILS_PLUS.splice(1,0,{id:'cerveaux',ico:'🧠',nom:'Cerveaux par catégorie et par agent',ouvrir:vueCerveaux});
  if(ENV_WEB&&!OUTILS_PLUS.some(o=>o.id==='installer'))OUTILS_PLUS.push({id:'installer',ico:'📲',nom:'Installer / présentation',ouvrir:ouvrirPresentation});
  if(!OUTILS_PLUS.some(o=>o.id==='compat'))OUTILS_PLUS.push({id:'compat',ico:'✅',nom:'Ce qui marche ici',ouvrir:pageCompat});
  if(window.PLUS&&PLUS.majTiroir)try{PLUS.majTiroir()}catch(e){}
}
const _majReglagesWeb=window.majReglages;
window.majReglages=function(){
  const r=_majReglagesWeb.apply(this,arguments);
  try{const zone=document.querySelector('#v-reglages .plein')||document.getElementById('v-reglages');if(zone){
    let d=document.getElementById('reglWeb');if(d)d.remove();d=document.createElement('div');d.id='reglWeb';
    d.innerHTML=`<h3>🧠 Cerveaux</h3><button class="btn" id="rwCv">Choisir le cerveau par catégorie et par agent</button><button class="btn" id="rwCmp">✅ Ce qui marche sur cet appareil</button>${ENV_WEB&&!INSTALLEE()?'<button class="btn" id="rwIn">📲 Installer Clipia X10 Ultra</button>':''}`;
    zone.appendChild(d);$('#rwCv',d).onclick=vueCerveaux;$('#rwCmp',d).onclick=pageCompat;const i=$('#rwIn',d);if(i)i.onclick=ouvrirPresentation}}catch(e){}
  return r;
};
window.PLUS=Object.assign(window.PLUS||{},{vueCerveaux,pageCompat,ouvrirPresentation,categorieDe,choixActuel});
try{majMoteur()}catch(e){}
try{if(window.PLUS&&PLUS.remplirMoteurs)PLUS.remplirMoteurs()}catch(e){}
