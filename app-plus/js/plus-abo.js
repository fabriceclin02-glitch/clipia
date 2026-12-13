'use strict';
/* Clipia X10 Ultra — abonnements (13 déc. 2026)
   · 3 formules (js/abonnements-config.js) : Départ 5 €, Pro 19 €, Ultra 49 € par mois.
   · Jetons : chaque action coûte des jetons, crédit remis à zéro à chaque mois d'abonnement.
   · Temps : 7 h d'utilisation active, puis 3 h de pause, puis nouveau cycle.
   · Paiement Stripe (Payment Links) → code d'abonnement signé Ed25519, lié à l'e-mail, vérifié ici.
   · Rubrique 📚 Documentation (docs/) ; bouton animé « Rejoindre la communauté » en haut à droite.
   Verrou : tant que CLIPIA_ABOS.verrou=false, on compte et on affiche, on ne bloque personne.
   Tout passe par des enveloppes : aucun fichier existant n'est modifié. */
(()=>{
const C=window.CLIPIA_ABOS;if(!C)return;
const $=(s,r)=>(r||document).querySelector(s);
const JOUR=864e5,HEURE=36e5,JOUR0=Date.UTC(2026,0,1);
const CLE_PUBLIQUE='CgmMTkDSeniAXeXyJUMaAcHyVTZFoW+AGPME0A/6tJk=';   // clé publique des codes d'abonnement
const verrou=()=>!!C.verrou&&!M.lire('aboVerrouTestOff',false);
const formule=id=>C.formules.find(f=>f.id===id)||null;
const euros=n=>String(n).replace('.',',')+' €';
const nb=n=>Number(n).toLocaleString('fr-FR');
const hm=ms=>{const m=Math.max(0,Math.round(ms/60000));return Math.floor(m/60)+' h '+String(m%60).padStart(2,'0')};
const heure=t=>new Date(t).toLocaleTimeString('fr-FR',{hour:'2-digit',minute:'2-digit'});

/* ═══ 1. CODES D'ABONNEMENT ═══════════════════════════════════════════════
   CLIPA-… = base32 (Crockford) de 80 octets : 16 octets de message + 64 de signature Ed25519.
   Message : 0x41 · formule (1 Départ, 2 Pro, 3 Ultra) · id (4) · empreinte e-mail (4) · jour début (2) · jour fin (2) · 0 0 */
const ALPHA='0123456789ABCDEFGHJKMNPQRSTVWXYZ';
const deB32=s=>{let bits=0,v=0;const o=[];for(const ch of s){const i=ALPHA.indexOf(ch);if(i<0)continue;v=((v<<5)|i)&0xffff;bits+=5;if(bits>=8){o.push((v>>>(bits-8))&255);bits-=8}}return new Uint8Array(o)};
const normaliser=c=>String(c||'').toUpperCase().trim().replace(/^CLIPA[-\s]?/,'').replace(/O/g,'0').replace(/[IL]/g,'1').replace(/[^0-9A-Z]/g,'');
const b64u8=b=>Uint8Array.from(atob(b),c=>c.charCodeAt(0));
async function empreinte(email){const d=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(String(email||'').trim().toLowerCase()));return new Uint8Array(d).slice(0,4)}
async function verifierSignature(msg,sig){
  const pub=b64u8(CLE_PUBLIQUE);
  try{const k=await crypto.subtle.importKey('raw',pub,{name:'Ed25519'},false,['verify']);return await crypto.subtle.verify('Ed25519',k,sig,msg)}catch(e){}
  if(window.nobleEd25519)try{return await nobleEd25519.verifyAsync(sig,msg,pub)}catch(e){}
  throw new Error('Vérification impossible sur cet appareil (navigateur trop ancien).');
}
async function lireCode(code,email){
  const b=deB32(normaliser(code));
  if(b.length<80)return{ok:false,raison:'Code incomplet : copie-le en entier.'};
  const msg=b.slice(0,16),sig=b.slice(16,80);
  if(msg[0]!==0x41)return{ok:false,raison:'Ce n\'est pas un code d\'abonnement Clipia X10 Ultra.'};
  if(!(await verifierSignature(msg,sig)))return{ok:false,raison:'Code invalide.'};
  const e=await empreinte(email);if(e.some((x,i)=>x!==msg[6+i]))return{ok:false,raison:'Ce code a été émis pour une autre adresse e-mail. Utilise celle de ton paiement.'};
  const plan=['','depart','pro','ultra'][msg[1]];if(!plan)return{ok:false,raison:'Formule inconnue.'};
  const debut=JOUR0+((msg[10]<<8)|msg[11])*JOUR,fin=JOUR0+(((msg[12]<<8)|msg[13])+1)*JOUR;
  return{ok:true,plan,debut,fin,id:[...msg.slice(2,6)].map(x=>x.toString(16).padStart(2,'0')).join('')};
}
async function activer(code,email){
  const r=await lireCode(code,email);if(!r.ok)return r;
  if(r.fin<Date.now())return{ok:false,raison:'Ce code a expiré le '+new Date(r.fin-1).toLocaleDateString('fr-FR')+'. Récupère ton nouveau code (Mon abonnement → Récupérer mon code).'};
  const ancien=M.lire('abo',null);
  M.ecrire('abo',{code:String(code).trim(),email:String(email).trim().toLowerCase(),plan:r.plan,debut:r.debut,fin:r.fin,id:r.id,le:Date.now()});
  if(!ancien||ancien.debut!==r.debut||ancien.plan!==r.plan)M.ecrire('jetons',{per:'',util:0});   // nouveau mois payé : crédit neuf
  majTout();return r;
}
const abo=()=>{const a=M.lire('abo',null);return a&&a.fin>Date.now()?a:null};
const planActuel=()=>{const a=abo();return a?formule(a.plan):null};

/* ═══ 2. JETONS ══════════════════════════════════════════════════════════ */
function periode(){const a=abo();if(a)return a.plan+':'+Math.floor((Date.now()-a.debut)/(30*JOUR));const d=new Date();return 'libre:'+d.getFullYear()+'-'+(d.getMonth()+1)}
function compteur(){let j=M.lire('jetons',{per:'',util:0});if(j.per!==periode()){j={per:periode(),util:0};M.ecrire('jetons',j)}return j}
const quota=()=>{const p=planActuel();return p?p.jetons:null};
const reste=()=>{const q=quota();return q==null?null:Math.max(0,q-compteur().util)};
function depenser(n){const j=compteur();j.util+=n;M.ecrire('jetons',j);majCompteurs()}

/* ═══ 3. TEMPS : 7 h actives puis 3 h de pause ═══════════════════════════ */
const T=C.temps||{heuresParCycle:7,pauseHeures:3,inactiviteMinutes:2};
let derniereAction=Date.now(),dernierTic=Date.now();
['pointerdown','keydown','touchstart','wheel'].forEach(ev=>addEventListener(ev,()=>{derniereAction=Date.now()},{passive:true,capture:true}));
function temps(){return M.lire('aboTemps',{actif:0,pause:0})}
function enPause(){const t=temps();if(t.pause&&Date.now()<t.pause)return t.pause;if(t.pause){M.ecrire('aboTemps',{actif:0,pause:0})}return 0}
function tic(){
  const n=Date.now(),dt=Math.min(n-dernierTic,20000);dernierTic=n;
  if(enPause()){majCompteurs();return}
  if(typeof E!=='undefined'&&(E.ecoute||E.parle||E.occupe))derniereAction=n;
  if(document.hidden||n-derniereAction>T.inactiviteMinutes*60000)return;
  const t=temps();t.actif+=dt;
  if(t.actif>=T.heuresParCycle*HEURE){t.actif=0;t.pause=n+T.pauseHeures*HEURE;M.ecrire('aboTemps',t);
    if(verrou())montrerPause();else toast('⏱ 7 h d\'utilisation atteintes. Avec les abonnements, Clipia ferait ici une pause de 3 h (verrou pas encore activé).',8000);
  }else M.ecrire('aboTemps',t);
  majCompteurs();
}
setInterval(tic,10000);

/* ═══ 4. AUTORISATIONS ═══════════════════════════════════════════════════ */
const COUTS=C.couts||{};
const OUTIL_COUT={image:'image',video_ia:'video',video:'video',musique_ia:'musique',musique:'musique',objet3d:'objet3d'};
const OUTILS_PRO=['studio','auto','automatisation','conseil','rec','enregistrement','comfy','controle','terminal'];
const OUTILS_SYS_PRO=['video_ia','musique_ia','objet3d','video','musique'];
function outilPermis(id){const p=planActuel();if(!p)return true;if(p.outils.includes('*'))return true;if(p.outils.includes(id))return true;return !OUTILS_PRO.includes(id)}
function moteurPermis(id){const p=planActuel();if(!p)return true;if(p.moteurs.includes('*'))return true;return p.moteurs.includes(id)}
/* raison du refus, ou '' si permis */
function refus(type,quoi){
  if(!verrou())return '';
  const pause=enPause();if(pause)return 'pause:'+pause;
  const p=planActuel();if(!p)return 'abo';
  if(type==='outil'&&!outilPermis(quoi))return 'formule';
  if(type==='moteur'&&!moteurPermis(quoi))return 'formule';
  if(type==='payant'&&!p.payants)return 'formule';
  const c=COUTS[type==='sys'?(OUTIL_COUT[quoi]||'message'):type]||0;
  if(c&&reste()<c)return 'jetons';
  return '';
}
function expliquer(r,quoi){
  if(r.startsWith('pause:'))return montrerPause();
  if(r==='abo')return vueAbonnement('Pour utiliser Clipia, choisis une formule.');
  if(r==='formule')return vueAbonnement((quoi||'Cette fonction')+' fait partie d\'une formule supérieure.');
  if(r==='jetons')return vueAbonnement('Tu as utilisé tous tes jetons de ce mois. Ils reviennent au prochain mois d\'abonnement, ou passe à une formule supérieure.');
}
const texteRefus=r=>r.startsWith('pause:')?'Pause de Clipia jusqu\'à '+heure(+r.slice(6))+' (7 h d\'utilisation atteintes).':r==='abo'?'Il faut un abonnement Clipia X10 Ultra pour cette action.':r==='formule'?'Cette fonction n\'est pas comprise dans ta formule.':'Plus assez de jetons ce mois-ci.';

/* message à Clipia ou à un agent */
const _dem=window.demander;
window.demander=function(texte,opts){
  const t=String(texte||'').trim();
  if(!t||(window.PLUS&&PLUS.veille&&PLUS.veille.flag))return _dem.apply(this,arguments);   // le mot de réveil filtre d'abord
  let r=refus('message');
  if(!r&&!E.auto){if(!moteurPermis(E.moteur))r='formule';else if(E.moteur==='openrouter'&&!/:free$/.test(String((E.modeles||{}).openrouter||''))&&verrou()&&!(planActuel()||{}).payants)r='formule'}
  if(!r&&E.agentActif&&verrou()){const p=planActuel(),i=(E.agents||[]).findIndex(a=>a.id===E.agentActif);if(p&&i>=p.agents)r='formule'}
  if(r){try{afficher({sys:texteRefus(r)})}catch(e){}expliquer(r,'Ce moteur ou cet agent');return}
  depenser(COUTS.message||1);
  return _dem.apply(this,arguments);
};
/* outils exécutés par les agents (image, vidéo, musique, 3D, MCP…) */
function envelopperOutilsSys(){
  if(typeof OUTILS_SYS!=='object')return;
  for(const k of Object.keys(OUTILS_SYS)){const f=OUTILS_SYS[k];if(typeof f!=='function'||f.__abo)continue;
    const g=async function(a,ctx){
      const mcp=/^mcp/i.test(k);const type=mcp?'mcp':(OUTIL_COUT[k]?k:null);
      if(type){
        let r=mcp?refus('mcp'):refus('sys',k);
        if(!r&&OUTILS_SYS_PRO.includes(k)&&verrou()&&!outilPermis('studio'))r='formule';
        if(r)return texteRefus(r)+' (Mon abonnement)';
        const res=await f.apply(this,arguments);depenser(mcp?(COUTS.mcp||2):(COUTS[OUTIL_COUT[k]]||0));return res}
      return f.apply(this,arguments)};
    g.__abo=true;OUTILS_SYS[k]=g}
}
setTimeout(envelopperOutilsSys,500);setInterval(envelopperOutilsSys,15000);
/* outils du menu de gauche */
function envelopperOutilsMenu(){
  if(!Array.isArray(window.OUTILS_PLUS))return;
  for(const o of OUTILS_PLUS){if(o.__abo||typeof o.ouvrir!=='function')continue;const f=o.ouvrir;
    o.ouvrir=function(){if(['abonnement','doc','communaute'].includes(o.id))return f.apply(this,arguments);
      const r=enPause()&&verrou()?'pause:'+enPause():(verrou()&&!outilPermis(o.id)?'formule':'');if(r)return expliquer(r,'« '+o.nom+' »');return f.apply(this,arguments)};
    o.__abo=true}
}

/* ═══ 5. ÉCRANS ══════════════════════════════════════════════════════════ */
const css=document.createElement('style');css.textContent=`
.abF{border:1px solid var(--bord);border-radius:18px;padding:12px 14px;margin:10px 0;background:linear-gradient(135deg,#151a47,#0f1336)}
.abF.actuel{border-color:#43e6a8;box-shadow:0 0 0 1px #43e6a855}
.abF h3{margin:0 0 2px;display:flex;justify-content:space-between;align-items:baseline}.abF h3 b{font-size:22px}
.abF ul{margin:6px 0 10px 18px;padding:0;font-size:13.5px;color:var(--doux)}
.abBar{height:9px;border-radius:9px;background:#ffffff14;overflow:hidden;margin:6px 0 2px}.abBar i{display:block;height:100%;background:var(--grad)}
.abChk{display:flex;gap:8px;align-items:flex-start;font-size:12.5px;color:var(--doux);margin:8px 0}.abChk input{margin-top:3px;flex:none;width:18px;height:18px}
.abChk a{color:var(--cyan)}
#aboPause{position:fixed;inset:0;z-index:45;background:radial-gradient(circle at 50% 30%,#231a6e,#05061299 70%),#050612ee;display:none;flex-direction:column;align-items:center;justify-content:center;text-align:center;padding:30px;gap:12px}
#aboPause.on{display:flex}#aboPause b{font-size:44px;color:#fff;text-shadow:0 0 22px #7c5cff}#aboPause p{color:var(--doux);max-width:420px}
#aboPause .btn{max-width:320px}
#aboChip{display:inline-block;font-size:11.5px;color:var(--doux);margin-left:4px;white-space:nowrap;pointer-events:auto}
#commuBtn{position:fixed;right:10px;top:calc(var(--haut) + 8px);z-index:16;display:flex;flex-direction:column;align-items:center;gap:3px;cursor:pointer;background:none;border:0;padding:0;color:#fff;width:84px}
#commuBtn .cb{position:relative;width:54px;height:54px;border-radius:50%;overflow:hidden;box-shadow:0 0 0 2px #42d7ff,0 0 18px #7c5cffaa;animation:cbFlot 3.2s ease-in-out infinite}
#commuBtn .cb img,#commuBtn .cb video{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
#commuBtn .cb::after{content:'';position:absolute;inset:-4px;border-radius:50%;border:2px solid transparent;border-top-color:#d946ef;border-right-color:#42d7ff;animation:cbTour 2.4s linear infinite}
#commuBtn span{font-size:10.5px;line-height:1.15;text-align:center;font-weight:700;text-shadow:0 1px 6px #000;background:#0b0e2acc;border-radius:8px;padding:2px 5px}
#commuBtn i{position:absolute;right:14px;top:-2px;min-width:16px;height:16px;border-radius:9px;background:#ec4899;font-size:10px;font-style:normal;display:none;place-items:center;padding:0 4px}
@keyframes cbFlot{0%,100%{transform:translateY(0)}50%{transform:translateY(-4px)}}@keyframes cbTour{to{transform:rotate(360deg)}}
body.commuCache #commuBtn{display:none}
body.surParler #commuBtn{top:calc(var(--haut) + 62px)}
#commu{position:fixed;inset:0;z-index:35;background:#07061a;display:none;flex-direction:column}#commu.on{display:flex}
#commu iframe{flex:1;border:0;width:100%;padding-top:var(--haut)}
#docV{position:fixed;inset:0;z-index:36;background:#07061a;display:none;flex-direction:column}#docV.on{display:flex}
#docV .barre{display:flex;align-items:center;gap:8px;padding:calc(var(--haut) + 6px) 10px 6px;border-bottom:1px solid var(--bord)}
#docV iframe{flex:1;border:0;width:100%;background:#07061a}
`;document.head.appendChild(css);

function blocCompteurs(){
  const p=planActuel(),q=quota(),j=compteur(),t=temps(),pause=enPause();
  const cycle=T.heuresParCycle*HEURE;
  return `<div class="abF ${p?'actuel':''}"><h3><span>${p?'Formule '+p.nom:'Sans abonnement'}</span><b>${p?euros(p.prix)+'<small style="font-size:12px">/mois</small>':''}</b></h3>
  ${p?`<p class="aide">Valable jusqu'au ${new Date(abo().fin-1).toLocaleDateString('fr-FR')} · ${esc(abo().email)}</p>`:`<p class="aide">${verrou()?'Choisis une formule pour utiliser Clipia.':'Période d\'essai : les abonnements ne sont pas encore activés, tout reste ouvert. Les compteurs tournent pour que tu voies ce que ça donnerait.'}</p>`}
  <div style="font-size:13.5px">💠 Jetons ce mois : <b>${nb(j.util)}</b> utilisés${q!=null?` sur ${nb(q)} · reste <b>${nb(Math.max(0,q-j.util))}</b>`:''}</div>
  ${q!=null?`<div class="abBar"><i style="width:${Math.min(100,j.util/q*100).toFixed(1)}%"></i></div>`:''}
  <div style="font-size:13.5px;margin-top:8px">⏱ ${pause?`<b>En pause</b> jusqu'à <b>${heure(pause)}</b>`:`Utilisation active : <b>${hm(t.actif)}</b> sur ${T.heuresParCycle} h · reste <b>${hm(cycle-t.actif)}</b> avant ${T.pauseHeures} h de pause`}</div>
  <div class="abBar"><i style="width:${pause?100:Math.min(100,t.actif/cycle*100).toFixed(1)}%;${pause?'background:#f59e0b':''}"></i></div></div>`;
}
function carteFormule(f,actuelle){
  const it=[nb(f.jetons)+' jetons par mois',f.agents>=999?'Agents illimités':f.agents+' agents',f.mcp>=999?'Tous les connecteurs MCP':f.mcp+' connecteurs MCP',
    f.moteurs.includes('*')?'Tous les modèles, gratuits et payants (avec ta clé)':f.moteurs.includes('openrouter')?'Moteurs gratuits + OpenRouter, Z.ai':'Moteurs gratuits et locaux',
    f.outils.includes('*')?'Studio vidéo, chanson, 3D · automatisation · Conseil':'Conversation, voix, images, projets','7 h d\'utilisation puis 3 h de pause','Communauté Clipia'];
  return `<div class="abF ${actuelle?'actuel':''}"><h3><span>${esc(f.nom)}</span><b>${euros(f.prix)}<small style="font-size:12px">/mois</small></b></h3><p class="aide">${esc(f.resume||'')}</p><ul>${it.map(x=>'<li>'+esc(x)+'</li>').join('')}</ul>
  ${actuelle?'<div class="ok">✓ Ta formule actuelle</div>':`<button class="btn p" data-payer="${f.id}">S'abonner à ${esc(f.nom)} — ${euros(f.prix)}/mois</button>`}</div>`;
}
function ouvrirLien(u){try{if(window.NATIF&&NATIF.ouvrirLien){NATIF.ouvrirLien(u);return}}catch(e){}window.open(u,'_blank','noopener')}
function vueAbonnement(motif){
  compteur();const p=planActuel(),a=M.lire('abo',null);
  libre(`<h2>💳 Mon abonnement</h2>${motif?`<p class="ko" style="margin-bottom:8px">${esc(motif)}</p>`:''}
  ${blocCompteurs()}
  <h3>Les formules</h3>
  <label class="abChk"><input type="checkbox" id="abCgv"><span>J'accepte les <a href="#" data-doc="cgv">conditions générales de vente</a> et les <a href="#" data-doc="cgu">conditions d'utilisation</a>.</span></label>
  <label class="abChk"><input type="checkbox" id="abImm"><span>Je demande l'accès <b>immédiat</b> à l'abonnement. Si je me rétracte dans les 14 jours, je serai remboursé au prorata ; je reconnais perdre mon droit de rétractation pour le contenu numérique déjà fourni.</span></label>
  ${C.formules.map(f=>carteFormule(f,p&&p.id===f.id)).join('')}
  <p class="aide">Paiement sécurisé par Stripe. Renouvellement automatique chaque mois, <b>résiliable à tout moment</b>. Prix TTC. <a href="#" data-doc="jetons" style="color:var(--cyan)">Comment marchent les jetons ?</a></p>
  <h3>J'ai déjà payé</h3>
  <div class="champ"><label>E-mail utilisé pour le paiement</label><input type="email" id="abMail" value="${esc((a&&a.email)||'')}" autocomplete="email"></div>
  <div class="champ"><label>Code d'abonnement (CLIPA-…)</label><textarea id="abCode" rows="3" spellcheck="false" placeholder="CLIPA-XXXXX-XXXXX-…" style="width:100%;font-family:monospace;font-size:12px"></textarea></div>
  <button class="btn p" id="abAct">Activer mon code</button>
  ${C.serveur?'<button class="btn" id="abRecup">🔄 Récupérer mon code du mois</button>':''}
  <div id="abMsg" class="aide" style="min-height:1.2em"></div>
  <h3>Gérer</h3>
  ${C.portailClient?`<button class="btn" id="abPortail">Résilier ou changer de carte (Stripe)</button>`:`<button class="btn" id="abResil">Résilier mon abonnement</button>`}
  <button class="btn" data-doc="index">📚 Documentation et politiques</button>
  <p class="aide">Vendeur : ${esc(C.vendeur.nom)}, ${esc(C.vendeur.ville)} · <a href="mailto:${esc(C.vendeur.email)}" style="color:var(--cyan)">${esc(C.vendeur.email)}</a></p>`,r=>{
    r.onclick=async e=>{
      const d=e.target.closest('[data-doc]');if(d){e.preventDefault();ouvrirDoc(d.dataset.doc);return}
      const b=e.target.closest('[data-payer]');if(!b)return;
      if(!$('#abCgv',r).checked||!$('#abImm',r).checked){$('#abMsg',r).innerHTML='<span class="ko">Coche les deux cases au-dessus des formules pour continuer.</span>';$('#abCgv',r).scrollIntoView({behavior:'smooth',block:'center'});return}
      const f=formule(b.dataset.payer);
      if(!f.lien){$('#abMsg',r).innerHTML='<span class="ko">Le paiement de cette formule n\'est pas encore ouvert (lien Stripe à créer par l\'éditeur).</span>';return}
      M.ecrire('aboConsentement',{cgv:1,immediat:1,le:new Date().toISOString(),formule:f.id});
      const mail=$('#abMail',r).value.trim();ouvrirLien(f.lien+(mail?(f.lien.includes('?')?'&':'?')+'prefilled_email='+encodeURIComponent(mail):''));
      $('#abMsg',r).innerHTML='Après le paiement, ton code s\'affiche et t\'est envoyé par e-mail : colle-le ci-dessus.'};
    $('#abAct',r).onclick=async()=>{const m=$('#abMsg',r);m.textContent='Vérification…';
      try{const x=await activer($('#abCode',r).value,$('#abMail',r).value);if(!x.ok){m.innerHTML='<span class="ko">'+esc(x.raison)+'</span>';return}
        toast('✓ Formule '+formule(x.plan).nom+' activée jusqu\'au '+new Date(x.fin-1).toLocaleDateString('fr-FR')+'.');vueAbonnement()}catch(er){m.innerHTML='<span class="ko">'+esc(er.message)+'</span>'}};
    const rc=$('#abRecup',r);if(rc)rc.onclick=async()=>{const m=$('#abMsg',r);const mail=$('#abMail',r).value.trim(),ancien=(M.lire('abo',null)||{}).code||$('#abCode',r).value.trim();
      if(!mail||!ancien){m.innerHTML='<span class="ko">Indique ton e-mail et ton dernier code (même expiré).</span>';return}
      m.textContent='Je demande ton code du mois…';
      try{const x=await net(C.serveur.replace(/\/+$/,'')+'/renouveler',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({email:mail,code:ancien}),delai:20000});
        const j=JSON.parse(x.texte||'{}');if(!x.ok||!j.code){m.innerHTML='<span class="ko">'+esc(j.erreur||('Serveur : '+x.status))+'</span>';return}
        const y=await activer(j.code,mail);m.innerHTML=y.ok?'<span class="ok">✓ Code du mois activé.</span>':'<span class="ko">'+esc(y.raison)+'</span>';if(y.ok)vueAbonnement()}catch(er){m.innerHTML='<span class="ko">'+esc(er.message)+'</span>'}};
    const po=$('#abPortail',r);if(po)po.onclick=()=>ouvrirLien(C.portailClient);
    const rs=$('#abResil',r);if(rs)rs.onclick=()=>ouvrirLien('mailto:'+C.vendeur.email+'?subject='+encodeURIComponent('Résiliation de mon abonnement Clipia X10 Ultra')+'&body='+encodeURIComponent('Bonjour,\n\nJe résilie mon abonnement Clipia X10 Ultra'+(a?' (formule '+(formule(a.plan)||{}).nom+', e-mail '+a.email+')':'')+'.\n\nMerci.'));
  });
}
/* écran de pause (seulement quand le verrou est actif) */
let elPause=null;
function montrerPause(){
  const fin=enPause();if(!fin)return;
  if(!elPause){elPause=document.createElement('div');elPause.id='aboPause';document.body.appendChild(elPause)}
  elPause.innerHTML=`<div style="font-size:48px">⏳</div><h2>Clipia se repose</h2><p>Tu as utilisé Clipia ${T.heuresParCycle} heures. Elle reprend à</p><b id="apH">${heure(fin)}</b><p id="apR">dans ${hm(fin-Date.now())}</p>
  <button class="btn" id="apAbo">💳 Mon abonnement</button><button class="btn" id="apDoc">📚 Documentation</button>`;
  elPause.classList.add('on');$('#apAbo',elPause).onclick=()=>{elPause.classList.remove('on');vueAbonnement()};$('#apDoc',elPause).onclick=()=>{elPause.classList.remove('on');ouvrirDoc('index')};
}
setInterval(()=>{if(!elPause||!elPause.classList.contains('on'))return;const f=enPause();if(!f){elPause.classList.remove('on');toast('✨ Clipia est de retour !');return}const r=$('#apR',elPause);if(r)r.textContent='dans '+hm(f-Date.now())},20000);

/* ═══ 6. DOCUMENTATION ═══════════════════════════════════════════════════ */
let docV=null;
function ouvrirDoc(page){
  if(!docV){docV=document.createElement('div');docV.id='docV';docV.innerHTML=`<div class="barre"><button class="rond" id="dvRet" aria-label="Retour">←</button><b style="flex:1">📚 Documentation</b><button class="rond" id="dvX" aria-label="Fermer">✕</button></div><iframe id="dvF" title="Documentation"></iframe>`;document.body.appendChild(docV);
    const fermerDoc=()=>{docV.classList.remove('on');if(!(commu&&commu.classList.contains('on')))document.body.classList.remove('commuCache')};
    $('#dvX',docV).onclick=fermerDoc;
    $('#dvRet',docV).onclick=()=>{const f=$('#dvF',docV);try{if(f.contentWindow.location.pathname.endsWith('/index.html')){fermerDoc();return}f.contentWindow.history.back()}catch(e){f.src='docs/index.html'}}}
  try{fermerTout()}catch(e){}
  $('#dvF',docV).src='docs/'+(page||'index')+'.html';docV.classList.add('on');document.body.classList.add('commuCache');
}

/* ═══ 7. COMMUNAUTÉ : clone animé en haut à droite ══════════════════════ */
const btn=document.createElement('button');btn.id='commuBtn';btn.setAttribute('aria-label','Rejoindre la communauté');
btn.innerHTML=`<div class="cb"><img src="intro/mini.jpg" alt=""><video src="intro/mini-parle.mp4" muted loop playsinline autoplay poster="data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7" style="opacity:0"></video></div><i id="cbN"></i><span>Rejoindre la<br>communauté</span>`;
document.body.appendChild(btn);
{const v=$('video',btn);v.addEventListener('playing',()=>{v.style.opacity=1});v.addEventListener('error',()=>v.remove())}
let commu=null;
function ouvrirCommunaute(){
  try{fermerTout()}catch(e){}
  if(!commu){commu=document.createElement('div');commu.id='commu';commu.innerHTML='<iframe id="commuF" title="Communauté Clipia" allow="clipboard-write"></iframe>';document.body.appendChild(commu);$('#commuF',commu).src='communaute/index.html'}
  commu.classList.add('on');document.body.classList.add('commuCache');M.ecrire('commuVue',true);
}
function fermerCommunaute(){if(commu)commu.classList.remove('on');document.body.classList.remove('commuCache')}
btn.onclick=ouvrirCommunaute;
/* bouton visible seulement sur les écrans principaux (pas par-dessus l'intro, l'installation ou une feuille) */
setInterval(()=>{const cache=!!document.querySelector('#introX10.on,#assist.on,#presX10.on,.plein-v.on,#equipe9.on,#aboPause.on');btn.style.display=cache?'none':'';const vp=document.getElementById('v-parler');document.body.classList.toggle('surParler',!!(vp&&vp.classList.contains('on')))},800);
/* Clipia répond dans la communauté (avec le moteur de l'appli) ; 1 jeton par réponse */
addEventListener('message',async e=>{
  const d=e.data||{};
  if(d.type==='clipia-communaute-fermer')return fermerCommunaute();
  if(d.type==='clipia-doc')return ouvrirDoc(String(d.page||'index').replace(/[^a-z-]/g,''));
  if(d.type==='clipia-signalement'){const l=M.lire('signalements',[]);l.push({id:d.id,motif:d.motif,le:Date.now()});M.ecrire('signalements',l.slice(-200));return}
  if(d.type!=='clipia-communaute-question')return;
  const rep=t=>{try{e.source.postMessage({type:'clipia-communaute-reponse',id:d.id,texte:t},'*')}catch(er){}};
  const r=refus('message');if(r)return rep(texteRefus(r));
  try{const prenom=(E.profil&&E.profil.prenom)||'';
    const sys={role:'system',content:'Tu es Clipia, l\'assistante IA de Clipia X10 Ultra, dans la page Communauté (chat entre utilisateurs adultes). Réponds en français, avec chaleur et en peu de phrases. Aide à rédiger des messages bienveillants, explique les règles de la charte (respect, rien d\'illégal, pas d\'infos personnelles dans les salons publics, bouton Signaler) et réponds aux questions sur Clipia. Ne prétends jamais être humaine.'+(prenom?' La personne s\'appelle '+prenom+'.':'')};
    const hist=(Array.isArray(d.historique)?d.historique:[]).slice(-10).map(m=>({role:m.role==='assistant'?'assistant':'user',content:String(m.content||'').slice(0,2000)}));
    const x=await llm([sys,...hist]);depenser(COUTS.message||1);rep(x.texte)}
  catch(er){rep('Je n\'arrive pas à joindre mon moteur d\'IA pour le moment ('+String(er.message||er).slice(0,120)+').')}
});

/* ═══ 8. ACCÈS : menu de gauche, Réglages, compteur ══════════════════════ */
function majCompteurs(){const c=$('#aboChip');if(!c)return;const p=planActuel(),q=reste(),pa=enPause();
  c.textContent=pa?'⏳ '+heure(pa):'💠 '+nb(p?q:compteur().util);c.title=pa?'Pause jusqu\'à '+heure(pa):(p?nb(q)+' jetons restants ce mois':nb(compteur().util)+' jetons utilisés ce mois')}
function majTout(){majCompteurs();try{if(window.PLUS&&PLUS.majTiroir)PLUS.majTiroir()}catch(e){}}
if(Array.isArray(window.OUTILS_PLUS)){
  if(!OUTILS_PLUS.some(o=>o.id==='abonnement'))OUTILS_PLUS.unshift({id:'abonnement',ico:'💳',nom:'Mon abonnement et mes jetons',ouvrir:()=>vueAbonnement()});
  if(!OUTILS_PLUS.some(o=>o.id==='communaute'))OUTILS_PLUS.splice(1,0,{id:'communaute',ico:'👥',nom:'Communauté (chat)',ouvrir:ouvrirCommunaute});
  if(!OUTILS_PLUS.some(o=>o.id==='doc'))OUTILS_PLUS.push({id:'doc',ico:'📚',nom:'Documentation et politiques',ouvrir:()=>ouvrirDoc('index')});
  envelopperOutilsMenu();setInterval(envelopperOutilsMenu,5000);
  try{PLUS.majTiroir&&PLUS.majTiroir()}catch(e){}
}
{const ma=document.getElementById('moteurAff');if(ma&&ma.parentNode){const s=document.createElement('span');s.id='aboChip';s.style.cursor='pointer';s.onclick=e=>{e.stopPropagation();vueAbonnement()};ma.parentNode.insertBefore(s,ma.nextSibling)}}
majCompteurs();
const _mr=window.majReglages;
if(typeof _mr==='function')window.majReglages=function(){const r=_mr.apply(this,arguments);
  try{const z=document.querySelector('#v-reglages .plein')||document.getElementById('v-reglages');if(z){let d=document.getElementById('reglAbo');if(d)d.remove();
    d=document.createElement('div');d.id='reglAbo';
    d.innerHTML=`<h3>💳 Abonnement, communauté et documentation</h3>${blocCompteurs()}
    <button class="btn p" id="raAbo">Mon abonnement et les formules</button><button class="btn" id="raCom">👥 Rejoindre la communauté</button><button class="btn" id="raDoc">📚 Documentation et politiques</button>
    <button class="btn" id="raEff" style="color:#fca5a5">🗑 Tout effacer sur cet appareil</button>`;
    {const t=z.querySelector('h2,h1');if(t&&t.parentNode===z)t.after(d);else z.insertBefore(d,z.firstChild)}$('#raAbo',d).onclick=()=>vueAbonnement();$('#raCom',d).onclick=ouvrirCommunaute;$('#raDoc',d).onclick=()=>ouvrirDoc('index');
    $('#raEff',d).onclick=()=>{if(!confirm('Effacer TOUTES tes données Clipia sur cet appareil (conversations, mémoire, clés, agents, abonnement enregistré, compte de la communauté) ? C\'est définitif.'))return;
      try{Object.keys(localStorage).filter(k=>/^(clipia\.|cc\.)/.test(k)).forEach(k=>localStorage.removeItem(k))}catch(e){}try{indexedDB.databases&&indexedDB.databases().then(l=>l.forEach(x=>x.name&&indexedDB.deleteDatabase(x.name)))}catch(e){}
      toast('Données effacées. Redémarrage…');setTimeout(()=>location.reload(),1200)}}}catch(e){}
  return r};

/* ═══ 9. SIGNALER UNE RÉPONSE DE L'IA (exigé par Google Play pour les applis d'IA générative) ═══ */
const cssS=document.createElement('style');cssS.textContent=`.sigIA{display:inline-block;margin-left:8px;font-size:12px;color:var(--doux);background:#0b0e2acc;border:1px solid var(--bord);border-radius:9px;padding:1px 7px;cursor:pointer;pointer-events:auto;text-shadow:none;vertical-align:middle}`;document.head.appendChild(cssS);
function signalerIA(texte){
  libre(`<h2>⚑ Signaler une réponse de l'IA</h2><p class="aide">Contenu choquant, dangereux, faux ou inapproprié ? Ton signalement aide à améliorer Clipia.</p>
  <div class="champ"><label>Motif</label><select id="sgM"><option>Contenu offensant ou haineux</option><option>Contenu sexuel</option><option>Contenu dangereux ou illégal</option><option>Information fausse</option><option>Autre</option></select></div>
  <div class="champ"><label>Détails (facultatif)</label><textarea id="sgD" rows="3"></textarea></div>
  <button class="btn p" id="sgOk">Envoyer le signalement</button><p class="aide">L'extrait de la réponse est joint. Il part par e-mail à l'éditeur (${esc(C.vendeur.email)}).</p>`,r=>{
    $('#sgOk',r).onclick=()=>{const l=M.lire('signalementsIA',[]);const x={motif:$('#sgM',r).value,details:$('#sgD',r).value.slice(0,500),extrait:String(texte).slice(0,600),moteur:(E.auto?'auto':E.moteur),le:new Date().toISOString()};l.push(x);M.ecrire('signalementsIA',l.slice(-100));
      ouvrirLien('mailto:'+C.vendeur.email+'?subject='+encodeURIComponent('Signalement d\'une réponse IA — Clipia X10 Ultra')+'&body='+encodeURIComponent('Motif : '+x.motif+'\nDétails : '+x.details+'\nMoteur : '+x.moteur+'\nDate : '+x.le+'\n\nExtrait :\n'+x.extrait));
      fermerTout();toast('Merci, signalement enregistré.')}});
}
function ajouterBoutonsSignal(racine){(racine||document).querySelectorAll('#sous .elle,#hist .m.elle').forEach(d=>{if(d.querySelector('.sigIA')||!d.textContent.trim())return;const b=document.createElement('span');b.className='sigIA';b.textContent='⚑';b.title='Signaler cette réponse';b.onclick=e=>{e.stopPropagation();signalerIA(d.firstChild&&d.firstChild.nodeType===3?d.firstChild.textContent:d.textContent)};d.appendChild(b)})}
{const so=document.getElementById('sous');if(so)new MutationObserver(()=>ajouterBoutonsSignal()).observe(so,{childList:true});const hi=document.getElementById('hist');if(hi)new MutationObserver(()=>ajouterBoutonsSignal()).observe(hi,{childList:true})}

window.PLUS=Object.assign(window.PLUS||{},{signalerIA,vueAbonnement,ouvrirDoc,ouvrirCommunaute,aboActivite:activer,aboLireCode:lireCode,aboRefus:refus,aboCompteur:compteur,aboTemps:temps});
if(verrou()&&enPause())setTimeout(montrerPause,1500);
const q=new URLSearchParams(location.search);
if(q.has('abo'))setTimeout(()=>vueAbonnement(),1200);
if(q.has('communaute'))setTimeout(ouvrirCommunaute,1200);
if(q.has('doc'))setTimeout(()=>ouvrirDoc(q.get('doc')||'index'),1200);
})();
