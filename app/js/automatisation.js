'use strict';
/* Clipia X10.1 — Automatisation et agent Conseil.
 *
 * Une automatisation, c'est : un agent + une consigne + un cerveau + un moment.
 * Elle tourne quand l'application est ouverte. C'est une limite réelle et elle
 * est écrite à l'écran : sans module natif, un téléphone ne réveille pas une
 * page web endormie. L'idée du jour attend donc l'ouverture suivante — elle
 * n'est jamais perdue, seulement différée.
 */

const AUTO_CLE='automatisations', AUTO_JOURNAL='automatisationsJournal';
const AUTOS=()=>M.lire(AUTO_CLE,null)||AUTOS_DEFAUT();
const sauverAutos=l=>M.ecrire(AUTO_CLE,l);
const journal=()=>M.lire(AUTO_JOURNAL,[]);
const noterJournal=e=>M.ecrire(AUTO_JOURNAL,[e].concat(journal()).slice(0,30));

function AUTOS_DEFAUT(){
  const l=[{id:'conseil-quotidien',nom:'Idée du jour',agent:'conseil',moteur:'auto',
    consigne:"Propose-moi aujourd'hui UNE idée de projet ou de business que je peux lancer avec ce que j'ai déjà. Donne : l'idée en une phrase, à qui elle s'adresse, ce qu'elle peut rapporter de façon réaliste, les trois premières actions, et ce qui peut rater. Ne reprends aucune idée déjà proposée.",
    quand:'quotidien',heure:'08:00',actif:true,dernier:''}];
  M.ecrire(AUTO_CLE,l);return l;
}

const jourDuJour=()=>new Date().toISOString().slice(0,10);
const minutesDe=h=>{const m=/^(\d{1,2}):(\d{2})$/.exec(h||'08:00');return m?(+m[1])*60+(+m[2]):480};
function estDue(a){
  if(!a.actif||a.quand!=='quotidien')return false;
  if(a.dernier===jourDuJour())return false;
  const n=new Date();return n.getHours()*60+n.getMinutes()>=minutesDe(a.heure);
}

/* ── notification ───────────────────────────────────────────────────────── */
async function permissionNotif(){
  try{if(!('Notification'in window))return false;
    if(Notification.permission==='granted')return true;
    if(Notification.permission==='denied')return false;
    return (await Notification.requestPermission())==='granted';
  }catch(e){return false}
}
function notifier(titre,corps){
  try{if('Notification'in window&&Notification.permission==='granted'){new Notification(titre,{body:corps,icon:'icones/clipia-192.png',tag:'clipia-auto'});return true}}catch(e){}
  return false;
}

/* ── exécution ──────────────────────────────────────────────────────────── */
let _enCours=false;
async function lancerAuto(a,{silencieux=false}={}){
  if(_enCours||E.occupe)return null;
  _enCours=true;
  const avant=E.agentActif, avantMot=E.moteurPref;
  try{
    const ag=E.agents.find(x=>x.id===a.agent);
    E.agentActif=ag?ag.id:'';
    E.moteurPref=(a.moteur&&a.moteur!=='auto')?a.moteur:'';
    const r=await traiter(a.consigne,()=>{},null);
    const texte=(r&&r.texte)||'';
    const l=AUTOS();const k=l.findIndex(x=>x.id===a.id);
    if(k>=0){l[k].dernier=jourDuJour();sauverAutos(l)}
    noterJournal({id:a.id,nom:a.nom,quand:new Date().toISOString(),texte:texte.slice(0,4000),agent:ag?ag.nom:'Clipia'});
    if(texte&&!silencieux){
      if(!notifier('Clipia — '+a.nom,texte.slice(0,180)))
        toast('💡 <b>'+esc(a.nom)+'</b> : une nouvelle proposition t\'attend dans Automatisation.');
    }
    return texte;
  }catch(e){
    noterJournal({id:a.id,nom:a.nom,quand:new Date().toISOString(),erreur:e.message||'échec'});
    return null;
  }finally{
    E.agentActif=avant;E.moteurPref=avantMot;_enCours=false;
    if(window.UI&&UI.majAgents)try{majMoteur()}catch(e){}
  }
}

async function verifierAutos(){
  const due=AUTOS().filter(estDue);
  for(const a of due)await lancerAuto(a);
  if(due.length&&$('#v-auto')&&$('#v-auto').classList.contains('on'))majAuto();
}

/* ── écran ──────────────────────────────────────────────────────────────── */
function majAuto(){
  const p=$('#pAuto');if(!p)return;
  const l=AUTOS(),j=journal();
  const derniere=j[0];
  p.innerHTML=`<h1>Automatisation</h1>
  <p class="doux">Un agent, une consigne, un cerveau, un moment. Clipia s'en occupe sans que tu redemandes.</p>

  ${derniere?`<div class="ag actif"><b>💡 ${esc(derniere.nom)}</b>
    <p class="aide" style="margin:2px 0 8px">${esc(derniere.agent||'Clipia')} · ${new Date(derniere.quand).toLocaleString('fr-FR',{dateStyle:'short',timeStyle:'short'})}</p>
    <div style="white-space:pre-wrap;font-size:14px;line-height:1.5">${esc((derniere.texte||derniere.erreur||'').slice(0,900))}${(derniere.texte||'').length>900?'…':''}</div>
    <div class="rang" style="margin-top:10px"><button class="btn mini" data-a="reprendre" data-id="${esc(derniere.id)}">Reprendre dans Parler</button></div></div>`:''}

  ${l.map(a=>{const ag=E.agents.find(x=>x.id===a.agent);
    return `<div class="ag"><b>${esc(a.nom)}</b>
    <p class="aide" style="margin:2px 0 0">${esc(ag?ag.nom:'Clipia')}${a.quand==='quotidien'?' · chaque jour à '+esc(a.heure):' · à la demande'}</p>
    <div class="tags"><i>${a.actif?'Active':'En pause'}</i>${a.moteur&&a.moteur!=='auto'&&MOTEURS[a.moteur]?`<i>🧠 ${esc(MOTEURS[a.moteur].court||MOTEURS[a.moteur].nom)}</i>`:'<i>🧠 automatique</i>'}${a.dernier?`<i>dernière : ${esc(a.dernier)}</i>`:''}</div>
    <div class="rang"><button class="btn mini" data-a="go" data-id="${esc(a.id)}">▶ Lancer</button>
    <button class="btn mini" data-a="pause" data-id="${esc(a.id)}">${a.actif?'Mettre en pause':'Réactiver'}</button>
    <button class="btn mini" data-a="edit" data-id="${esc(a.id)}">Modifier</button></div></div>`}).join('')}

  <button class="btn p" data-a="nouvelle" style="margin-top:6px">+ Nouvelle automatisation</button>
  <button class="btn" data-a="notif">🔔 Autoriser les notifications</button>
  <p class="aide" style="margin-top:14px">Les automatisations se déclenchent <b>à l'ouverture de l'application</b>. Un téléphone ne réveille pas une page web endormie : si tu n'ouvres pas Clipia de la journée, l'idée du jour t'attend à la prochaine ouverture.</p>`;

  p.onclick=async e=>{const b=e.target.closest('button');if(!b)return;const act=b.dataset.a,id=b.dataset.id;
    const l=AUTOS(),a=l.find(x=>x.id===id);
    if(act==='notif'){toast(await permissionNotif()?'✓ Notifications autorisées.':'Notifications refusées : les résultats resteront affichés ici.')}
    if(act==='pause'&&a){a.actif=!a.actif;sauverAutos(l);majAuto()}
    if(act==='edit'&&a)formAuto(a);
    if(act==='nouvelle')formAuto(null);
    if(act==='reprendre'){const d=journal()[0];if(d&&d.texte){changerVue('parler');afficher({elle:d.texte})}}
    if(act==='go'&&a){b.disabled=true;b.textContent='…';const t=await lancerAuto(a,{silencieux:true});majAuto();
      if(t){changerVue('parler');afficher({elle:t})}else toast('L\'automatisation n\'a rien renvoyé. Vérifie le cerveau choisi.')}
  };
}

function formAuto(a){
  const n=a||{id:'',nom:'',agent:'conseil',moteur:'auto',consigne:'',quand:'quotidien',heure:'08:00',actif:true,dernier:''};
  libre(`<h2>${a?'Modifier':'Nouvelle'} automatisation</h2>
  <div class="champ"><label>Nom</label><input type="text" id="un" value="${esc(n.nom)}" placeholder="Ex : Idée du jour"></div>
  <div class="champ"><label>Agent chargé de la tâche</label>
    <select id="ua" class="selmot"><option value="">Clipia (générale)</option>${E.agents.map(x=>`<option value="${esc(x.id)}" ${x.id===n.agent?'selected':''}>${esc(x.nom)} — ${esc(x.role.slice(0,46))}</option>`).join('')}</select>
    <p class="aide" style="margin:6px 0 0">Pas l'agent qu'il faut ? Crée-le dans <b>Agents</b>, il apparaîtra ici.</p></div>
  <div class="champ"><label>Cerveau</label>${menuMoteurs('um',n.moteur)}</div>
  <div class="champ"><label>Consigne</label><textarea id="uc" rows="5" style="min-height:120px;max-height:240px" placeholder="Ce que l'agent doit faire, à chaque fois.">${esc(n.consigne)}</textarea></div>
  <label>Quand</label><div class="rang champ" id="uq"><span class="choix ${n.quand==='quotidien'?'on':''}" data-q="quotidien">Chaque jour</span><span class="choix ${n.quand==='manuel'?'on':''}" data-q="manuel">À la demande</span></div>
  <div class="champ" id="uhw" style="${n.quand==='quotidien'?'':'display:none'}"><label>Heure</label><input type="time" id="uh" value="${esc(n.heure)}"></div>
  <button class="btn p" id="usv">Enregistrer</button>${a?'<button class="btn danger" id="usu">Supprimer</button>':''}`,r=>{
    $$('#uq .choix',r).forEach(c=>c.onclick=()=>{$$('#uq .choix',r).forEach(x=>x.classList.toggle('on',x===c));$('#uhw',r).style.display=c.dataset.q==='quotidien'?'':'none'});
    $('#usv',r).onclick=()=>{
      const nom=$('#un',r).value.trim(),consigne=$('#uc',r).value.trim();
      if(!nom||!consigne){toast('Il faut un nom et une consigne.');return}
      const l=AUTOS();
      const o={id:a?a.id:'a'+Date.now(),nom,agent:$('#ua',r).value,moteur:$('#um',r).value,consigne,
        quand:$('#uq .on',r).dataset.q,heure:$('#uh',r)?$('#uh',r).value||'08:00':'08:00',actif:a?a.actif:true,dernier:a?a.dernier:''};
      const k=l.findIndex(x=>x.id===o.id);if(k>=0)l[k]=o;else l.push(o);
      sauverAutos(l);fermerTout();majAuto();
    };
    const su=$('#usu',r);if(su)su.onclick=()=>{sauverAutos(AUTOS().filter(x=>x.id!==a.id));fermerTout();majAuto()};
  });
}

window.VUES=window.VUES||{};window.VUES.auto=majAuto;
/* Au démarrage : on laisse l'interface s'installer, puis on regarde ce qui est dû. */
setTimeout(()=>{try{verifierAutos()}catch(e){}},4000);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)setTimeout(()=>{try{verifierAutos()}catch(e){}},1500)});
