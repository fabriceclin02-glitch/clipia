'use strict';
/* Clipia X10 — connexion au « Clipia AI Hub » (service local du dossier hub/ du dépôt).
   Enveloppe comme plus-web.js : rien n'est supprimé ni remplacé.
   - nouveau cerveau « 💠 AI Hub » dans la liste des moteurs (API commune du hub) ;
   - écran « Clipia AI Hub » : diagnostic matériel, moteurs (Ollama, llama.cpp, LocalAI),
     installation avec confirmation et progression, modèles ;
   - bouton d'accès en haut de l'écran Cerveaux, dans le menu de gauche et dans Réglages.
   Couleurs : uniquement les variables de Clipia X10 (--carte, --bord, --grad, --ok, --alerte…). */

const HUB_DEFAUT='http://127.0.0.1:8765';
const HUB_TELECHARGER='https://github.com/fabriceclin02-glitch/clipia/releases/tag/clipia-hub-v0.1.0';
const hubCfg=()=>Object.assign({url:'',jeton:''},M.lire('hub',{}));
const hubPret=()=>{const c=hubCfg();return !!(c.url&&c.jeton)};

async function hubApi(chemin,{method='GET',corps=null,delai=30000}={}){
  const c=hubCfg();if(!hubPret())throw new Error('Clipia AI Hub : connecte d\'abord le hub (adresse et code).');
  let r;
  try{r=await net(c.url.replace(/\/+$/,'')+chemin,{method,headers:{'content-type':'application/json',authorization:'Bearer '+c.jeton},body:corps?JSON.stringify(corps):null,delai})}
  catch(e){throw new Error('Clipia AI Hub injoignable. Lance le programme Clipia AI Hub sur ton ordinateur. Si Chrome ou Edge demande d\'« accéder aux appareils de ton réseau local », clique Autoriser. ('+e.message+')')}
  let j=null;try{j=JSON.parse(r.texte)}catch(e){}
  if(!r.ok&&r.status!==409&&r.status!==202)throw new Error((j&&j.erreur)||messageHttp(r,'Clipia AI Hub'));
  return{status:r.status,j};
}

/* ═══ 1. LE CERVEAU « AI HUB » ═════════════════════════════════════════════ */
{
  const fin={};for(const k of ['pc','libre'])if(MOTEURS[k]){fin[k]=MOTEURS[k];delete MOTEURS[k]}
  MOTEURS.hub={nom:'Clipia AI Hub (modèles installés sur ton ordinateur)',court:'💠 AI Hub',base:'',defaut:'',ph:'(aucune clé)',lien:HUB_TELECHARGER,
    desc:'Gratuit, privé, hors ligne : les modèles installés par Clipia AI Hub (Ollama, llama.cpp, LocalAI) sur ton ordinateur.'};
  Object.assign(MOTEURS,fin);
  if(!ORDRE_SECOURS.includes('hub'))ORDRE_SECOURS.splice(1,0,'hub');
}
async function appelHub(msgs){
  const ch=(window.PLUS&&PLUS.choixActuel)?PLUS.choixActuel():null;
  const modele=(ch&&ch.moteur==='hub'&&ch.modele)||E.modeles.hub||'';
  const {j}=await hubApi('/v1/chat/completions',{method:'POST',corps:{model:modele,messages:msgs,temperature:.6},delai:600000});
  let t=((j&&j.choices||[])[0]||{}).message?.content||'';
  t=String(t).replace(/<think>[\s\S]*?<\/think>/g,'').trim();if(!t)throw new Error('Clipia AI Hub : réponse vide.');return t;
}
const _appelChatHub=window.appelChat;
window.appelChat=async function(id,msgs){if(id==='hub')return appelHub(msgs);return _appelChatHub.apply(this,arguments)};
const _modelesDeHub=window.modelesDe;
window.modelesDe=async function(id){if(id==='hub'){const {j}=await hubApi('/v1/models');return((j&&j.data)||[]).map(x=>x.id)}return _modelesDeHub.apply(this,arguments)};

/* ═══ 2. APPAIRAGE : lien « #hub=adresse|code » ouvert depuis la page du hub ═ */
{
  const h=location.hash||'';
  if(h.startsWith('#hub=')){
    const [u,j]=decodeURIComponent(h.slice(5)).split('|');
    if(/^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(u||'')&&/^[a-f0-9]{32,}$/.test(j||'')){
      M.ecrire('hub',{url:u,jeton:j});history.replaceState(null,'',location.pathname+location.search);
      setTimeout(()=>{const pr=document.getElementById('presX10');if(pr)pr.classList.remove('on');toast('💠 Clipia AI Hub connecté.',2500);vueHub()},600);
    }
  }
}

/* ═══ 3. ÉCRAN « CLIPIA AI HUB » ═══════════════════════════════════════════ */
{
  const st=document.createElement('style');
  st.textContent=`.hubc{background:var(--carte);border:1px solid var(--bord);border-radius:16px;padding:12px 14px;margin:0 0 12px}
.hubc table{width:100%;border-collapse:collapse;font-size:14px}.hubc td{padding:5px 4px;border-bottom:1px solid var(--bord);vertical-align:top}.hubc td:first-child{color:var(--doux);width:38%}
.hubb{height:8px;border-radius:99px;background:var(--carte2);overflow:hidden;margin:8px 0 4px}.hubb>i{display:block;height:100%;background:var(--grad);width:0}
.hubr{display:flex;gap:8px;flex-wrap:wrap;margin-top:8px}.hubr .btn{width:auto;flex:1 1 auto;margin:0}
.hubm{display:flex;align-items:center;gap:8px;justify-content:space-between}.hubm b{font-size:15px}`;
  document.head.appendChild(st);
}
const goStr=o=>o==null?'?':o>=1073741824?(o/1073741824).toFixed(1)+' Go':(o/1048576).toFixed(0)+' Mo';
const PROFILS={leger:'Léger',standard:'Standard',performance:'Performance',inconnu:'Inconnu'};
const CONSEILS={recommande:'<span class="ok">recommandé</span>',possible:'possible',incompatible:'<span class="ko">pas sur cette machine</span>'};

function tableDiag(d){
  const g=(d.gpu||[]).map(x=>esc(x.nom||x.fabricant)+(x.vram_go?' ('+x.vram_go+' Go)':'')).join('<br>')||'aucune carte détectée';
  const a=d.accelerations||{};const acc=['cuda','rocm','vulkan'].filter(k=>a[k]).map(k=>k.toUpperCase()+' '+esc(a[k])).concat(a.metal?['Metal']:[]).join(', ')||'aucune (processeur seul)';
  const p=d.processeur||{},m=d.memoire||{};
  return `<table><tr><td>Système</td><td>${esc(d.systeme?.nom)} ${esc(d.systeme?.version||'')} · ${esc(d.architecture)}</td></tr>
  <tr><td>Processeur</td><td>${esc(p.nom||'?')}<br>${esc(p.coeurs_physiques??'?')} cœurs, ${esc(p.coeurs_logiques)} threads${p.frequence_mhz?', '+p.frequence_mhz+' MHz':''}</td></tr>
  <tr><td>Mémoire vive</td><td>${esc(m.total_go)} Go (${esc(m.disponible_go)} Go libres)</td></tr>
  <tr><td>Cartes graphiques</td><td>${g}</td></tr><tr><td>Accélération</td><td>${acc}</td></tr>
  <tr><td>NPU</td><td>${d.npu?.present?esc(d.npu.noms.join(', '))+' <span class="aide">(détecté, pas encore utilisé)</span>':'aucun'}</td></tr>
  <tr><td>Disque libre</td><td>${esc(d.disque?.libre_go)} Go</td></tr>
  <tr><td>Docker</td><td>${d.docker?.en_marche?'<span class="ok">en marche</span>':d.docker?.installe?'installé, arrêté':'absent'}</td></tr>
  <tr><td>Internet</td><td>${d.internet?.connecte?'<span class="ok">connecté</span>':d.internet?.connecte===false?'<span class="ko">hors ligne</span>':'non testé'}</td></tr>
  <tr><td>Profil</td><td><b>${esc(PROFILS[d.profil?.nom]||'?')}</b><br><span class="aide">${esc(d.profil?.conseil||'')}${d.profil?.alerte?' '+esc(d.profil.alerte):''}</span></td></tr></table>`;
}

function vueHub(){
  const c=hubCfg();
  libre(`<h2>💠 Clipia AI Hub</h2>
  <p class="aide">Le hub est un petit programme gratuit qui tourne sur ton ordinateur (Windows, Linux, macOS). Il lit ton matériel, installe les moteurs d'IA locaux et fait tourner les modèles chez toi, sans abonnement.</p>
  <div class="hubc"><b>Connexion</b>
   <div class="champ" style="margin-top:8px"><label>Adresse du hub</label><input type="url" id="hbU" value="${esc(c.url||HUB_DEFAUT)}"></div>
   <div class="champ"><label>Code du hub (affiché par le programme)</label><input type="password" id="hbJ" value="${esc(c.jeton)}" autocomplete="off"></div>
   <div class="hubr"><button class="btn p" id="hbC">Connecter</button><a class="btn" href="${HUB_TELECHARGER}" target="_blank" rel="noopener">⬇ Télécharger le hub</a></div>
   <p class="aide" id="hbE"></p></div>
  <h3>🖥 Ton ordinateur</h3><div class="hubc" id="hbD"><span class="aide">Connecte le hub pour lancer le diagnostic.</span></div>
  <h3>⚙️ Moteurs</h3><div id="hbM"></div>
  <h3>🧠 Modèles installés</h3><div class="hubc" id="hbL"><span class="aide">—</span></div>
  <h3>🎨 Création sur l'ordinateur</h3><div class="hubr"><button class="btn" id="hbLg">🎨 Logiciels de création libres</button><button class="btn" id="hbCt">🖥 Contrôle par les agents</button><button class="btn" id="hbTm">⌨️ Fenêtre de commande</button></div>`,r=>{
    $('#hbLg',r).onclick=()=>vueLogiciels();$('#hbCt',r).onclick=()=>vueControle();$('#hbTm',r).onclick=()=>vueTerminal();
    const out=$('#hbE',r);
    $('#hbC',r).onclick=async()=>{
      const u=$('#hbU',r).value.trim().replace(/\/+$/,''),j=$('#hbJ',r).value.trim();
      M.ecrire('hub',{url:u,jeton:j});out.textContent='Je teste…';
      try{await hubApi('/api/materiel');out.innerHTML='<span class="ok">✓ Connecté.</span>';charger(r)}catch(e){out.innerHTML='<span class="ko">✗ '+esc(e.message)+'</span>'}
    };
    if(hubPret())charger(r);
  });
}

async function charger(r,forcer){
  const D=$('#hbD',r),Mo=$('#hbM',r),L=$('#hbL',r);if(!D)return;
  try{
    const {j:d}=await hubApi('/api/materiel'+(forcer?'?forcer=1':''),{delai:90000});
    D.innerHTML=tableDiag(d)+'<div class="hubr"><button class="btn" id="hbRe">↻ Refaire le diagnostic</button></div>';
    $('#hbRe',D).onclick=()=>{D.innerHTML='<span class="aide">Diagnostic en cours…</span>';charger(r,true)};
  }catch(e){D.innerHTML='<span class="ko">'+esc(e.message)+'</span>';return}
  try{
    const {j:l}=await hubApi('/api/moteurs');
    Mo.innerHTML=l.map(m=>`<div class="hubc" data-mo="${esc(m.id)}"><div class="hubm"><b>${esc(m.nom)}</b><span>${m.en_marche?'<span class="ok">● en marche</span>':m.installe?'installé, arrêté':'non installé'}</span></div>
     <p class="aide">${m.version?'Version '+esc(m.version)+' · ':''}licence ${esc(m.licence)} · ${CONSEILS[m.conseil]||''}<br>${esc(m.raison||'')}</p>
     <div class="hubr">${m.installe?'':'<button class="btn p" data-a="inst">Installer</button>'}${m.installe&&!m.en_marche?'<button class="btn" data-a="dem">Démarrer</button>':''}${m.lance_par_hub?'<button class="btn" data-a="arr">Arrêter</button>':''}</div>
     <div data-z="t"></div></div>`).join('');
    Mo.querySelectorAll('[data-mo]').forEach(b=>{
      const id=b.dataset.mo,z=b.querySelector('[data-z="t"]');
      b.querySelectorAll('[data-a]').forEach(x=>x.onclick=()=>actionMoteur(r,id,x.dataset.a,z));
    });
  }catch(e){Mo.innerHTML='<div class="hubc ko">'+esc(e.message)+'</div>'}
  chargerModeles(r,L);
}

async function actionMoteur(r,id,a,z){
  try{
    if(a==='dem'){z.innerHTML='<p class="aide">Démarrage…</p>';const {j}=await hubApi('/api/moteurs/'+id+'/demarrer',{method:'POST',corps:{},delai:200000});z.innerHTML='<p class="ok">✓ Démarré.</p>';charger(r);return}
    if(a==='arr'){const {j}=await hubApi('/api/moteurs/'+id+'/arreter',{method:'POST',corps:{}});z.innerHTML=j.ok?'<p class="ok">✓ Arrêté.</p>':'<p class="aide">'+esc(j.raison)+'</p>';charger(r);return}
    if(a==='inst'){
      z.innerHTML='<p class="aide">Je prépare le plan d\'installation…</p>';
      const {j}=await hubApi('/api/moteurs/'+id+'/installer',{method:'POST',corps:{}});
      const p=j.plan||{};
      if(!p.possible){z.innerHTML='<p class="ko">'+esc(p.raison||'Installation impossible.')+'</p>'+(p.alternative?'<p class="aide">Alternative : '+esc(p.alternative)+'</p>':'');return}
      const txt='Installer '+id+' '+(p.version||'')+' ?\n\n'+(p.etapes||[]).map((e,i)=>(i+1)+'. '+e).join('\n')+'\n\nTaille : '+goStr(p.taille_octets)+'\nEmpreinte vérifiée : '+(p.empreinte_verifiee?'oui':'NON')+'\nRisque : '+(p.risque||'');
      if(!confirm(txt)){z.innerHTML='<p class="aide">Annulé.</p>';return}
      const {j:t}=await hubApi('/api/moteurs/'+id+'/installer',{method:'POST',corps:{confirme:true}});
      suivreTache(r,t.id,z);
    }
  }catch(e){z.innerHTML='<p class="ko">'+esc(e.message)+'</p>'}
}

async function suivreTache(r,tid,z){
  z.innerHTML='<p class="aide" data-e>…</p><div class="hubb"><i></i></div><p class="aide" data-p></p><div class="hubr"><button class="btn" data-x>Annuler</button></div>';
  z.querySelector('[data-x]').onclick=()=>hubApi('/api/taches/'+tid+'/annuler',{method:'POST',corps:{}}).catch(()=>{});
  for(;;){
    let t;try{({j:t}=await hubApi('/api/taches/'+tid))}catch(e){z.innerHTML='<p class="ko">'+esc(e.message)+'</p>';return}
    const p=t.progression||{};
    z.querySelector('[data-e]').textContent=t.etape;
    z.querySelector('.hubb>i').style.width=(p.pourcent||0)+'%';
    z.querySelector('[data-p]').textContent=p.total?`${p.pourcent??0} % · ${goStr(p.recu)} / ${goStr(p.total)}${p.vitesse?' · '+goStr(p.vitesse)+'/s':''}${p.reste_s!=null?' · reste '+Math.ceil(p.reste_s/60)+' min':''}`:(p.statut||'');
    if(t.etat!=='en_cours'){
      z.innerHTML=t.etat==='termine'?'<p class="ok">✓ Terminé : '+esc(t.etapes.slice(-1)[0]||'')+'</p>':t.etat==='annule'?'<p class="aide">Annulé. Tu pourras reprendre : le téléchargement repart où il s\'est arrêté.</p>':'<p class="ko">✗ '+esc(t.erreur)+'</p>';
      if(t.etat==='termine')setTimeout(()=>charger(r),800);return;
    }
    await new Promise(s=>setTimeout(s,1000));
  }
}

async function chargerModeles(r,L){
  try{
    const {j}=await hubApi('/v1/models');const l=(j&&j.data)||[];
    L.innerHTML=(l.length?l.map(m=>`<div class="hubm" style="padding:6px 0;border-bottom:1px solid var(--bord)"><span>${esc(m.id)}<br><span class="aide">${esc([m.parametres,m.quantification,m.taille_octets?goStr(m.taille_octets):''].filter(Boolean).join(' · '))}</span></span>
      <button class="btn mini" data-u="${esc(m.id)}" style="width:auto">${E.modeles.hub===m.id&&aCle('hub')?'✓ Utilisé':'Utiliser'}</button></div>`).join(''):'<span class="aide">Aucun modèle pour l\'instant (ou aucun moteur démarré).</span>')+
      `<div class="champ" style="margin-top:12px"><label>Télécharger un modèle Ollama (nom exact de la bibliothèque Ollama)</label><input type="text" id="hbN" placeholder="ex. qwen3:0.6b"></div>
       <div class="hubr"><button class="btn" id="hbT">⬇ Télécharger avec Ollama</button></div><div id="hbZ"></div>
       <p class="aide">La Bibliothèque IA (fiches, licences, compatibilité) arrive à la phase 3.</p>`;
    L.querySelectorAll('[data-u]').forEach(b=>b.onclick=async()=>{
      const id=b.dataset.u;b.textContent='Je teste…';const s=E.modeles.hub;E.modeles.hub=id;
      try{const t=await appelHub([{role:'user',content:'Réponds uniquement : ok'}]);E.cles.hub='local';sauver();toast('💠 '+esc(id)+' répond : « '+esc(t.slice(0,30))+' »',3000);
        window.dispatchEvent(new Event('clipia-moteurs'));try{majMoteur()}catch(e){}chargerModeles(r,L)}
      catch(e){E.modeles.hub=s;b.textContent='Utiliser';toast('<span class="ko">'+esc(e.message)+'</span>',5000)}
    });
    $('#hbT',L).onclick=async()=>{
      const n=$('#hbN',L).value.trim(),z=$('#hbZ',L);if(!n)return;
      if(!confirm('Télécharger '+n+' avec Ollama sur ton ordinateur ?'))return;
      try{const {j:t,status}=await hubApi('/api/moteurs/ollama/modeles',{method:'POST',corps:{nom:n,confirme:true}});if(status!==202)throw new Error((t&&t.erreur)||'Refusé');suivreTache(r,t.id,z)}
      catch(e){z.innerHTML='<p class="ko">'+esc(e.message)+'</p>'}
    };
  }catch(e){L.innerHTML='<span class="ko">'+esc(e.message)+'</span>'}
}

/* ═══ 4. ACCÈS : écran Cerveaux, menu de gauche, Réglages ═══════════════════ */
const _vueCerveauxHub=window.vueCerveaux;
window.vueCerveaux=function(){
  const r=_vueCerveauxHub.apply(this,arguments);
  try{const z=$('#libreContenu');const h=z&&z.querySelector('h2');if(h){const d=document.createElement('div');d.className='hubc';
    d.innerHTML=`<div class="hubm"><b>💠 Clipia AI Hub</b><span class="aide">${hubPret()?(aCle('hub')?'<span class="ok">● '+esc(E.modeles.hub)+'</span>':'connecté'):'non connecté'}</span></div><p class="aide">Modèles installés sur ton ordinateur : diagnostic, moteurs, installation.</p><button class="btn" id="cvHub">Ouvrir Clipia AI Hub</button>`;
    h.insertAdjacentElement('afterend',d);$('#cvHub',d).onclick=vueHub}}catch(e){}
  return r;
};
if(window.PLUS)PLUS.vueCerveaux=window.vueCerveaux;

/* ═══ 7. FENÊTRE DE COMMANDE (CMD, PowerShell, bash…) ══════════════════════
   Ordinateur : via Clipia AI Hub (session dans l'app ou vraie fenêtre sur le bureau).
   Téléphone (APK) : shell Android limité aux droits de l'application (NATIF.shell).
   C'est la personne qui tape : pas de confirmation. Les agents passent par le Contrôle. */
{
  const st=document.createElement('style');
  st.textContent=`.trm{background:var(--bg);border:1px solid var(--bord);border-radius:12px;padding:10px;height:46vh;overflow:auto;font:13px/1.45 ui-monospace,Consolas,Menlo,monospace;color:var(--texte);white-space:pre-wrap;word-break:break-word;text-align:left}
.trm .trc{color:var(--cyan)}.trm .tre{color:var(--alerte)}
.trl{display:flex;gap:6px;margin-top:8px}.trl input{flex:1;min-width:0;font:14px ui-monospace,Consolas,Menlo,monospace;background:var(--carte2);color:var(--texte);border:1px solid var(--bord);border-radius:12px;padding:10px 12px}.trl .btn{width:auto;margin:0}`;
  document.head.appendChild(st);
}
const trmHist=()=>M.lire('trmHist',[]);
function trmLigne(inp,envoyer){
  let pos=-1;
  inp.onkeydown=e=>{
    const h=trmHist();
    if(e.key==='Enter'){e.preventDefault();const v=inp.value;inp.value='';pos=-1;if(v.trim()){const n=h.filter(x=>x!==v);n.unshift(v);M.ecrire('trmHist',n.slice(0,100))}envoyer(v)}
    else if(e.key==='ArrowUp'){e.preventDefault();if(pos<h.length-1){pos++;inp.value=h[pos]}}
    else if(e.key==='ArrowDown'){e.preventDefault();if(pos>0){pos--;inp.value=h[pos]}else{pos=-1;inp.value=''}}
  };
}
function trmAjout(box,t,cls){const sp=document.createElement('span');if(cls)sp.className=cls;sp.textContent=t;box.appendChild(sp);
  while(box.childNodes.length>4000)box.removeChild(box.firstChild);box.scrollTop=box.scrollHeight}

async function vueTerminal(){
  if(NATIF&&NATIF.shell)return vueTerminalAndroid();
  libre(`<h2>⌨️ Fenêtre de commande</h2><p class="aide">Tape tes commandes toi-même (CMD, PowerShell, bash…) sur ton ordinateur, via Clipia AI Hub. C'est toi qui décides : rien n'est demandé quand c'est toi qui tapes. Les commandes des agents, elles, demandent toujours ton accord.</p>
   <div id="trO"><div class="hubc"><span class="aide">${hubPret()?'Je regarde les fenêtres de commande de ton ordinateur…':'Il faut Clipia AI Hub sur ton ordinateur : dans le navigateur seul, une page web ne peut pas lancer de commandes (le navigateur l\'interdit).'}</span>${hubPret()?'':'<div class="hubr"><button class="btn p" id="trH">💠 Connecter Clipia AI Hub</button></div>'}</div></div>`,async r=>{
    const h=$('#trH',r);if(h)h.onclick=vueHub;if(!hubPret())return;
    const O=$('#trO',r);let d;
    try{({j:d}=await hubApi('/api/terminal'))}catch(e){O.innerHTML='<div class="hubc ko">'+esc(e.message)+'</div>';return}
    if(!d.shells.length){O.innerHTML='<div class="hubc ko">Aucune fenêtre de commande trouvée sur cet ordinateur.</div>';return}
    O.innerHTML=`<div class="hubc"><div class="champ"><label>Fenêtre de commande (${esc(d.systeme)})</label><select id="trS">${d.shells.map(s=>`<option value="${esc(s.id)}">${esc(s.nom)}</option>`).join('')}</select></div>
      <div class="hubr"><button class="btn p" id="trN">▶ Ouvrir dans Clipia</button><button class="btn" id="trF">🪟 Ouvrir une vraie fenêtre sur l'ordinateur</button></div>
      ${d.sessions.filter(s=>s.ouverte).length?'<p class="aide" style="margin-top:8px">Déjà ouvertes : '+d.sessions.filter(s=>s.ouverte).map(s=>`<a href="#" data-rep="${esc(s.id)}">${esc(s.nom)}</a>`).join(' · ')+'</p>':''}</div>
      <div id="trZ"></div>`;
    $('#trF',O).onclick=async()=>{try{await hubApi('/api/terminal/fenetre',{method:'POST',corps:{shell:$('#trS',O).value}});toast('Fenêtre ouverte sur ton ordinateur.',2200)}catch(e){toast('<span class="ko">'+esc(e.message)+'</span>')}};
    $('#trN',O).onclick=async()=>{try{const {j:s}=await hubApi('/api/terminal/sessions',{method:'POST',corps:{shell:$('#trS',O).value}});brancher(s.id,s.nom)}catch(e){toast('<span class="ko">'+esc(e.message)+'</span>')}};
    O.querySelectorAll('[data-rep]').forEach(a=>a.onclick=e=>{e.preventDefault();brancher(a.dataset.rep,a.textContent)});
    function brancher(id,nom){
      const Z=$('#trZ',O);
      Z.innerHTML=`<div class="hubm" style="margin:6px 0"><b>${esc(nom)}</b><span style="display:flex;gap:6px"><button class="btn mini" style="width:auto;margin:0" id="trC">Ctrl+C</button><button class="btn mini" style="width:auto;margin:0" id="trX">Fermer</button></span></div>
        <div class="trm" id="trB"></div><div class="trl"><input id="trI" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Tape une commande puis Entrée (↑ ↓ : historique)"><button class="btn p" id="trE">↵</button></div>`;
      const B=$('#trB',Z),I=$('#trI',Z);let depuis=0,vivant=true;
      const envoyer=async v=>{trmAjout(B,'> '+v+'\n','trc');try{await hubApi('/api/terminal/sessions/'+id+'/entree',{method:'POST',corps:{texte:v}})}catch(e){trmAjout(B,e.message+'\n','tre')}};
      trmLigne(I,envoyer);$('#trE',Z).onclick=()=>{const v=I.value;I.value='';envoyer(v);I.focus()};
      $('#trC',Z).onclick=()=>hubApi('/api/terminal/sessions/'+id+'/interrompre',{method:'POST',corps:{}}).catch(()=>{});
      $('#trX',Z).onclick=async()=>{vivant=false;await hubApi('/api/terminal/sessions/'+id,{method:'DELETE'}).catch(()=>{});Z.innerHTML=''};
      (async function lire(){
        if(!vivant||!document.body.contains(B))return;
        try{const {j}=await hubApi('/api/terminal/sessions/'+id+'/sortie?depuis='+depuis);if(j.coupe)trmAjout(B,'[…début coupé…]\n','tre');if(j.texte)trmAjout(B,j.texte);depuis=j.fin;if(!j.ouverte){vivant=false;return}}
        catch(e){trmAjout(B,e.message+'\n','tre');vivant=false;return}
        setTimeout(lire,400);
      })();
      I.focus();
    }
  });
}

/* Téléphone : shell Android de l'application (pas de droits administrateur). */
function vueTerminalAndroid(){
  libre(`<h2>⌨️ Fenêtre de commande (Android)</h2><p class="aide">Shell Android de Clipia : commandes de base (ls, cat, cd, ping, getprop…), avec les seuls droits de l'application. Pas d'accès administrateur (root), ni aux fichiers des autres applications. Pour CMD ou PowerShell, utilise Clipia sur ton ordinateur avec Clipia AI Hub.</p>
   <div class="trm" id="trB"></div><div class="trl"><input id="trI" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Commande puis Entrée"><button class="btn p" id="trE">↵</button></div>`,r=>{
    const B=$('#trB',r),I=$('#trI',r);let dossier='';
    const envoyer=v=>{if(!v.trim())return;trmAjout(B,(dossier||'~')+' $ '+v+'\n','trc');
      const id='sh'+Date.now()+Math.random().toString(36).slice(2,6);
      window.__clipiaShellAttente=window.__clipiaShellAttente||{};
      window.__clipiaShellAttente[id]=(ok,sortie,code,dos)=>{if(dos)dossier=dos;trmAjout(B,sortie+(sortie&&!sortie.endsWith('\n')?'\n':''),ok&&code===0?'':'tre');if(!ok||code)trmAjout(B,'[code '+code+']\n','tre')};
      NATIF.shell(id,v,dossier)};
    if(!window.__clipiaShell)window.__clipiaShell=(id,ok,sortie,code,dos)=>{const f=(window.__clipiaShellAttente||{})[id];if(f){delete window.__clipiaShellAttente[id];f(ok,sortie,code,dos)}};
    trmLigne(I,envoyer);$('#trE',r).onclick=()=>{const v=I.value;I.value='';envoyer(v);I.focus()};
    envoyer('pwd');
  });
}

if(window.OUTILS_PLUS){
  const o=OUTILS_PLUS.find(x=>x.id==='cerveaux');if(o)o.ouvrir=window.vueCerveaux;
  if(!OUTILS_PLUS.some(x=>x.id==='hub'))OUTILS_PLUS.splice(2,0,{id:'hub',ico:'💠',nom:'Clipia AI Hub (ton ordinateur)',ouvrir:vueHub});
  if(window.PLUS&&PLUS.majTiroir)try{PLUS.majTiroir()}catch(e){}
}
const _majReglagesHub=window.majReglages;
window.majReglages=function(){
  const r=_majReglagesHub.apply(this,arguments);
  try{const d=document.getElementById('reglWeb');if(d&&!d.querySelector('#rwHub')){const b=document.createElement('button');b.className='btn';b.id='rwHub';b.textContent='💠 Clipia AI Hub (modèles sur ton ordinateur)';b.onclick=vueHub;d.appendChild(b);
    const cv=d.querySelector('#rwCv');if(cv)cv.onclick=window.vueCerveaux}}catch(e){}
  return r;
};
/* ═══ 5. LOGICIELS LIBRES DE CRÉATION ═════════════════════════════════════
   Ordinateur : liste, cases à cocher et installation par le hub (winget, Flathub, Homebrew).
   Téléphone (APK) : applications libres équivalentes, publiées sur F-Droid.
   La liste Android ci-dessous est une copie de hub/clipia_hub/logiciels.json (un test vérifie
   qu'elles restent identiques). */
const CATS_LOGICIELS={"texte": "Écriture et textes", "ebook": "E-books (livres numériques)", "graphisme": "Création graphique", "photo": "Photo", "animation": "Animation 2D", "video": "Création vidéo", "musique": "Création musicale", "web": "Création de sites web", "print": "Cartes de visite, flyers et mise en page", "schemas": "Schémas, plans et notes", "3d": "3D"};
const LOGICIELS_ANDROID=[{"id": "librera", "nom": "Librera Reader", "categories": ["ebook"], "role": "Lecture d'e-books (EPUB, PDF, MOBI…) pour relire ses livres", "paquet": "com.foobnix.pro.pdf.reader", "licence": "GPL-3.0-or-later"}, {"id": "pocketpaint", "nom": "Pocket Paint", "categories": ["graphisme"], "role": "Dessin et retouche simple", "paquet": "org.catrobat.paintroid", "licence": "AGPL-3.0-or-later"}, {"id": "imagetoolbox", "nom": "Image Toolbox", "categories": ["graphisme", "photo"], "role": "Retouche, filtres, recadrage, conversion d'images", "paquet": "ru.tech.imageresizershrinker", "licence": "Apache-2.0"}, {"id": "openvideoeditor", "nom": "Open Video Editor", "categories": ["video"], "role": "Montage vidéo simple", "paquet": "io.github.devhyper.openvideoeditor", "licence": "GPL-3.0-or-later"}, {"id": "opencamera", "nom": "Open Camera", "categories": ["photo", "video"], "role": "Photo et vidéo avancées", "paquet": "net.sourceforge.opencamera", "licence": "GPL-3.0-or-later"}, {"id": "pagan", "nom": "Pagan", "categories": ["musique"], "role": "Composition musicale", "paquet": "com.qfs.pagan", "licence": "GPL-3.0-only"}, {"id": "drum", "nom": "Drum Machine", "categories": ["musique"], "role": "Boîte à rythmes", "paquet": "se.tube42.drum.android", "licence": "GPL-2.0-only"}, {"id": "acode", "nom": "Acode", "categories": ["web"], "role": "Éditeur de code pour sites web", "paquet": "com.foxdebug.acode", "licence": "MIT"}, {"id": "markor", "nom": "Markor", "categories": ["texte", "web", "print"], "role": "Textes, Markdown, pages simples", "paquet": "net.gsantner.markor", "licence": "Apache-2.0"}];
const ICO_CAT={texte:'✍️',ebook:'📚',graphisme:'🎨',photo:'📷',animation:'🎞️',video:'🎬',musique:'🎵',web:'🌐',print:'🪪',schemas:'🗺️','3d':'🧊'};

function appsAndroidInstallees(){try{return new Set(JSON.parse(NATIF.listeApps()||'[]').map(x=>x.pkg))}catch(e){return new Set()}}
function blocAndroid(){
  const ins=NATIF&&NATIF.listeApps?appsAndroidInstallees():new Set();
  return `<h3>📱 Sur le téléphone (applications libres, F-Droid)</h3><div class="hubc">${LOGICIELS_ANDROID.map(l=>`<div class="hubm" style="padding:6px 0;border-bottom:1px solid var(--bord)">
   <span>${ICO_CAT[l.categories[0]]||''} <b>${esc(l.nom)}</b><br><span class="aide">${esc(l.role)} · licence ${esc(l.licence)}</span></span>
   ${ins.has(l.paquet)?`<button class="btn mini" style="width:auto" data-lan="${esc(l.paquet)}">Ouvrir</button>`:`<button class="btn mini" style="width:auto" data-fd="${esc(l.paquet)}">${NATIF?'Installer':'Voir'}</button>`}</div>`).join('')}
   <p class="aide">Sur un téléphone, Clipia peut ouvrir ces applications, mais pas en prendre le contrôle (Android l'interdit à une application ordinaire). Les gros logiciels (GIMP, Blender, Kdenlive…) n'existent pas sur Android.</p></div>`;
}
function lierAndroid(r){
  r.querySelectorAll('[data-fd]').forEach(b=>b.onclick=()=>{const u='https://f-droid.org/packages/'+b.dataset.fd+'/';if(NATIF&&NATIF.ouvrirLien)NATIF.ouvrirLien(u);else window.open(u,'_blank','noopener')});
  r.querySelectorAll('[data-lan]').forEach(b=>b.onclick=()=>{if(NATIF&&NATIF.lancerApp)NATIF.lancerApp(b.dataset.lan)});
}

async function vueLogiciels(){
  libre(`<h2>🎨 Logiciels de création</h2><p class="aide">Uniquement des logiciels libres et gratuits, licence vérifiée sur la source officielle. Coche ceux que tu veux : rien n'est installé sans ton accord.</p>
   <div id="lgO"><div class="hubc"><span class="aide">${hubPret()?'Je lis ton ordinateur…':'Pour installer sur ton ordinateur, connecte d\'abord Clipia AI Hub.'}</span>${hubPret()?'':'<div class="hubr"><button class="btn" id="lgH">💠 Clipia AI Hub</button></div>'}</div></div>
   ${blocAndroid()}`,async r=>{
    lierAndroid(r);const h=$('#lgH',r);if(h)h.onclick=vueHub;
    if(!hubPret())return;
    const O=$('#lgO',r);
    try{
      const {j:d}=await hubApi('/api/logiciels',{delai:240000});const g=d.gestionnaire;
      const parCat={};d.logiciels.forEach(l=>l.categories.forEach(c=>(parCat[c]=parCat[c]||[]).push(l)));
      const vus=new Set();
      O.innerHTML=`<h3>🖥 Sur ton ordinateur (${esc(g.nom)})</h3>${g.pret?'':`<div class="hubc"><span class="ko">${esc(g.aide)}</span>${g.lien?`<div class="hubr"><a class="btn" href="${esc(g.lien)}" target="_blank" rel="noopener">Ouvrir le lien</a></div>`:''}</div>`}
       ${Object.keys(CATS_LOGICIELS).filter(c=>parCat[c]).map(c=>`<div class="hubc"><b>${ICO_CAT[c]||''} ${esc(CATS_LOGICIELS[c])}</b>${parCat[c].map(l=>{const dbl=vus.has(l.id);vus.add(l.id);return `<label class="hubm" style="padding:7px 0;border-bottom:1px solid var(--bord);cursor:pointer">
         <span><b>${esc(l.nom)}</b>${l.installe?' <span class="ok">✓ installé</span>':''}<br><span class="aide">${esc(l.role)} · licence ${esc(l.licence)}</span></span>
         ${l.installe?`<button class="btn mini" style="width:auto" data-ouv="${esc(l.id)}">Ouvrir</button>`:l.disponible===false?'<span class="aide" style="text-align:right">pas disponible<br>sur ce système</span>':dbl?'<span class="aide">(coché plus haut)</span>':`<input type="checkbox" data-coche="${esc(l.id)}" style="width:22px;height:22px">`}</label>`}).join('')}</div>`).join('')}
       ${g.pret?'<div class="hubr"><button class="btn p" id="lgI">Installer la sélection</button></div><div id="lgZ"></div>':''}`;
      O.querySelectorAll('[data-ouv]').forEach(b=>b.onclick=async e=>{e.preventDefault();try{await hubApi('/api/controle/action',{method:'POST',corps:{agent:'clipia',action:'ouvrir',params:{logiciel:b.dataset.ouv,attendre:1}}});toast('Ouvert sur ton ordinateur.',2000)}catch(x){toast('<span class="ko">'+esc(x.message)+'</span>')}});
      const bi=$('#lgI',O);if(bi)bi.onclick=async()=>{
        const ids=[...O.querySelectorAll('[data-coche]:checked')].map(x=>x.dataset.coche);if(!ids.length)return toast('Coche au moins un logiciel.');
        const {j}=await hubApi('/api/logiciels/installer',{method:'POST',corps:{ids}});const p=j.plan||{};
        if(!confirm('Installer sur ton ordinateur :\n\n'+(p.logiciels||[]).map(l=>'• '+l.nom+' ('+l.licence+') — '+l.source).join('\n')+((p.indisponibles||[]).length?'\n\nLaissés de côté (pas disponibles ici) : '+p.indisponibles.map(x=>x.nom).join(', '):'')+'\n\n'+(p.risque||'')))return;
        const {j:t}=await hubApi('/api/logiciels/installer',{method:'POST',corps:{ids,confirme:true}});
        suivreTache(r,t.id,$('#lgZ',O));
      };
    }catch(e){O.innerHTML='<div class="hubc ko">'+esc(e.message)+'</div>'}
  });
}

/* ═══ 6. CONTRÔLE DE L'ORDINATEUR PAR LES AGENTS ═══════════════════════════ */
const MODES_CTRL={prudent:'Prudent : il demande avant d\'ouvrir ou de toucher à quoi que ce soit',createur:'Créateur : il ouvre les logiciels seul, demande avant clavier et souris',total:'Contrôle total : clavier, souris et logiciels seul ; demande toujours pour le terminal et les gestes dangereux'};
const RESUME_ACTION=e=>{const p=e.params||{};return {capture:'regarder ton écran (capture)',ouvrir:'ouvrir '+(p.logiciel||''),ecrire:'taper : « '+String(p.texte||'').slice(0,120)+' »',touches:'appuyer sur '+(p.touches||''),cliquer:'cliquer en '+p.x+','+p.y,terminal:'ouvrir un terminal (commandes)',attendre:'attendre',lister:'lister tes logiciels'}[e.action]||e.action};

async function vueControle(){
  libre(`<h2>🖥 Contrôle de l'ordinateur</h2><p class="aide">Tes agents peuvent ouvrir tes logiciels de création et s'en servir (écran, clavier, souris). Tout est noté dans le journal. Le terminal et les gestes dangereux demandent toujours ton accord.</p>
   <div class="hubr"><button class="btn" id="ctA" style="border-color:var(--alerte);color:var(--alerte)">⛔ Arrêt d'urgence</button><button class="btn" id="ctR">▶ Reprendre</button></div>
   <h3>Pouvoir de chaque agent</h3><div class="hubc" id="ctM"><span class="aide">…</span></div>
   <h3>En attente de ton accord</h3><div class="hubc" id="ctW"><span class="aide">…</span></div>
   <h3>Journal</h3><div class="hubc" id="ctJ"><span class="aide">…</span></div>`,async r=>{
    if(!hubPret()){$('#ctM',r).innerHTML='<span class="ko">Connecte d\'abord Clipia AI Hub.</span>';return}
    $('#ctA',r).onclick=async()=>{await hubApi('/api/controle/arret',{method:'POST',corps:{}});toast('⛔ Tous les agents sont arrêtés.',3000);maj()};
    $('#ctR',r).onclick=async()=>{await hubApi('/api/controle/reprendre',{method:'POST',corps:{}});toast('Les agents peuvent reprendre.',2000);maj()};
    const {j:m}=await hubApi('/api/controle/modes');const modes=m.modes||{};
    const ags=[{id:'clipia',nom:'Clipia'}].concat(E.agents.map(a=>({id:a.id,nom:a.nom})));
    $('#ctM',r).innerHTML=ags.map(a=>`<div class="champ"><label>${esc(a.nom)}</label><select data-ag="${esc(a.id)}">${Object.keys(MODES_CTRL).map(k=>`<option value="${k}" ${(modes[a.id]||'createur')===k?'selected':''}>${esc(MODES_CTRL[k])}</option>`).join('')}</select></div>`).join('');
    $('#ctM',r).querySelectorAll('[data-ag]').forEach(s=>s.onchange=async()=>{await hubApi('/api/controle/modes',{method:'POST',corps:{agent:s.dataset.ag,mode:s.value}});toast('Enregistré.',1200)});
    async function maj(){
      try{
        const {j:w}=await hubApi('/api/controle/attente');const W=$('#ctW',r);if(!W)return;
        W.innerHTML=(w.arret?'<p class="ko">⛔ Arrêt d\'urgence actif.</p>':'')+(w.actions.length?w.actions.map(e=>`<div style="padding:6px 0;border-bottom:1px solid var(--bord)"><b>${esc(e.agent)}</b> veut ${esc(RESUME_ACTION(e))}<br><span class="aide">${esc(e.raison)}</span><div class="hubr"><button class="btn p" data-ok="${e.id}">Accepter</button><button class="btn" data-non="${e.id}">Refuser</button></div></div>`).join(''):'<span class="aide">Rien en attente.</span>');
        W.querySelectorAll('[data-ok],[data-non]').forEach(b=>b.onclick=async()=>{await hubApi('/api/controle/'+(b.dataset.ok||b.dataset.non)+'/decision',{method:'POST',corps:{accepter:!!b.dataset.ok}});maj()});
        const {j:l}=await hubApi('/api/controle/journal?n=40');
        $('#ctJ',r).innerHTML=l.length?l.map(e=>`<div style="padding:4px 0;border-bottom:1px solid var(--bord);font-size:13.5px">${{fait:'✅',echec:'❌',refuse:'⛔',en_attente:'⏳',en_cours:'…'}[e.etat]||''} <b>${esc(e.agent)}</b> · ${esc(RESUME_ACTION(e))} <span class="aide">${esc(e.date)}${e.resultat&&e.resultat.erreur?' · '+esc(e.resultat.erreur):''}</span></div>`).join(''):'<span class="aide">Aucune action pour l\'instant.</span>';
      }catch(e){}
      if(document.getElementById('ctW'))setTimeout(maj,2500);
    }
    maj();
  });
}

/* Outil des agents : « ordinateur » */
{
  const doc='<outil nom="ordinateur" action="ouvrir|capture|ecrire|touches|cliquer|terminal|attendre|lister" logiciel="gimp|inkscape|krita|scribus|libreoffice|audacity|lmms|musescore|kdenlive|shotcut|obs|handbrake|blender|vscodium|artcraft|zettlr|ghostwriter|joplin|calibre|sigil|darktable|rawtherapee|pencil2d|synfig|openshot|natron|hydrogen|drawio|xournalpp|freecad" fichier="chemin facultatif" touches="ex : ctrl+s" x="…" y="…" secondes="…">texte à taper (action ecrire)</outil> — agit sur l\'ordinateur de la personne avec ses logiciels de création libres (via Clipia AI Hub). Commence par action="lister" pour voir ce qui est installé. Certaines actions attendent l\'accord de la personne.';
  if(!TOUS_OUTILS.includes('ordinateur'))TOUS_OUTILS.push('ordinateur');
  LIBELLE_OUTIL.ordinateur='Contrôle de l\'ordinateur (logiciels de création)';DOC_OUTILS.ordinateur=doc;
  OUTILS_SYS.ordinateur=async(a,ctx)=>{
    const at=a.at||{},action=(at.action||'').trim();if(!action)return 'Action manquante.';
    if(!hubPret())return 'Clipia AI Hub n\'est pas connecté : la personne doit lancer le hub sur son ordinateur (menu → 💠 Clipia AI Hub).';
    const agent=(ctx.agent&&ctx.agent.id)||'clipia',et=ctx.etape||(()=>{});
    const params={logiciel:at.logiciel,fichier:at.fichier,touches:at.touches,x:at.x,y:at.y,secondes:at.secondes,texte:a.corps||at.texte};
    Object.keys(params).forEach(k=>params[k]==null&&delete params[k]);
    let {j:e}=await hubApi('/api/controle/action',{method:'POST',corps:{agent,action,params},delai:120000});
    if(e.etat==='en_attente'){
      et('J\'attends ton accord…');
      const oui=confirm('🖥 '+(ctx.agent?ctx.agent.nom:'Clipia')+' veut '+RESUME_ACTION(e)+' sur ton ordinateur.\n('+e.raison+')\n\nAccepter ?');
      ({j:e}=await hubApi('/api/controle/'+e.id+'/decision',{method:'POST',corps:{accepter:oui},delai:120000}));
    }
    if(e.etat==='refuse')return 'Refusé : '+(e.raison||'')+'. N\'insiste pas, propose autre chose.';
    if(e.etat==='echec')return 'ÉCHEC : '+((e.resultat||{}).erreur||'');
    if(action==='capture'&&e.resultat&&e.resultat.fichier)return 'Capture faite ('+Math.round(e.resultat.octets/1024)+' Ko), enregistrée sur l\'ordinateur : '+e.resultat.fichier+'. Tu ne peux pas la voir toi-même : demande à la personne ce qu\'elle voit si besoin.';
    return 'Fait : '+RESUME_ACTION(e)+(e.resultat?' — '+JSON.stringify(e.resultat).slice(0,300):'');
  };
  (()=>{if(M.lire('outilOrdinateur1'))return;const donner={illustrateur:1,compositeur:1,realisateur:1,codeur:1,chef:1};let maj=false;
    E.agents.forEach(a=>{if(donner[a.id]&&!a.outils.includes('ordinateur')){a.outils.push('ordinateur');maj=true}});M.ecrire('outilOrdinateur1',true);if(maj)sauver()})();
}

if(window.OUTILS_PLUS){
  if(!OUTILS_PLUS.some(x=>x.id==='logiciels'))OUTILS_PLUS.splice(3,0,{id:'logiciels',ico:'🎨',nom:'Logiciels de création (libres)',ouvrir:vueLogiciels});
  if(!OUTILS_PLUS.some(x=>x.id==='terminal'))OUTILS_PLUS.splice(5,0,{id:'terminal',ico:'⌨️',nom:'Fenêtre de commande (CMD, PowerShell, bash)',ouvrir:vueTerminal});
  if(!NATIF&&!OUTILS_PLUS.some(x=>x.id==='controle'))OUTILS_PLUS.splice(4,0,{id:'controle',ico:'🖥',nom:'Contrôle de l\'ordinateur par les agents',ouvrir:vueControle});
  if(window.PLUS&&PLUS.majTiroir)try{PLUS.majTiroir()}catch(e){}
}
window.PLUS=Object.assign(window.PLUS||{},{vueLogiciels,vueControle,vueTerminal});
window.PLUS=Object.assign(window.PLUS||{},{vueHub,hubApi});
try{if(window.PLUS&&PLUS.remplirMoteurs)PLUS.remplirMoteurs()}catch(e){}
