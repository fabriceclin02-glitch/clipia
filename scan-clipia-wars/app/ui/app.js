'use strict';
/* Scan Clipia Wars — interface */
const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)];
const JETON=new URLSearchParams(location.search).get('t')||'';
const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const to=n=>{if(n==null)return'variable';n=+n;const u=['o','Ko','Mo','Go','To'];let i=0;while(n>=1024&&i<4){n/=1024;i++}return(i<2?Math.round(n):n.toFixed(1).replace('.',','))+' '+u[i]};
const NIV={suspect:'Suspect, à vérifier',a_verifier:'À vérifier',info:'Info'};
async function api(c,corps){const o={headers:{'X-Jeton':JETON}};if(corps!==undefined){o.method='POST';o.headers['Content-Type']='application/json';o.body=JSON.stringify(corps)}const r=await fetch('/api/'+c,o);return r.json()}

const grande=Sphere($('#sphere')),petite=Sphere($('#mini'),{points:380});
const modeS=m=>{grande.mode(m);petite.mode(m)};
let SCAN={},INFO={},SEL=new Map();

/* navigation */
function aller(v){$$('.vue').forEach(x=>x.classList.toggle('on',x.id==='v-'+v));$$('#nav a').forEach(a=>a.classList.toggle('on',a.dataset.v===v));if(v==='journal')chargerJournal();scrollTo(0,0)}
$$('#nav a').forEach(a=>a.onclick=()=>aller(a.dataset.v));
document.addEventListener('click',e=>{const t=e.target.closest('[data-aller]');if(t)aller(t.dataset.aller)});

/* suivi des travaux en arrière-plan */
async function suivre(){
  $('#progres').hidden=false;
  for(;;){const j=await api('etat');$('#pBarre').style.width=(j.pct||0)+'%';$('#pTexte').textContent=j.message||'';
    if(j.fini){$('#progres').hidden=true;modeS('calme');return j}
    await new Promise(r=>setTimeout(r,700))}
}

/* ── scan ── */
$('#bScan').onclick=async()=>{const r=await api('scan',{});if(!r.ok)return alerte('Un travail est déjà en cours, patiente un instant.');
  modeS('scan');$('#bScan').disabled=true;aller('accueil');const j=await suivre();$('#bScan').disabled=false;
  if(j.erreur)return alerte('Le scan a rencontré un problème : '+esc(j.erreur));
  SCAN=await api('resultats');SEL.clear();tout();$('#bScan').textContent='🔍 Relancer le scan'};

function tout(){resume();securite();nettoyage();disque();cmd();demarrage();taches();services();processus();programmes();compteurs();barreAction()}

function compteurs(){
  const nb=(l,f)=>(l||[]).filter(f||(x=>x.niveau==='suspect'||x.niveau==='a_verifier')).length;
  const set=(id,n,al)=>{const e=$('#n-'+id);e.textContent=n?n:'';e.classList.toggle('alerte',!!al&&n>0)};
  set('securite',(SCAN.suspects||[]).length,1);set('nettoyage',(SCAN.nettoyage||[]).length);
  set('disque',((SCAN.disque||{}).recents||[]).length,1);set('demarrage',(SCAN.demarrage||[]).length);
  set('taches',nb(SCAN.taches)||(SCAN.taches||[]).length,nb(SCAN.taches));set('services',nb(SCAN.services)||(SCAN.services||[]).length,nb(SCAN.services));
  set('processus',(SCAN.processus||[]).filter(p=>p.script).length);set('programmes',(SCAN.programmes||[]).length);
  set('cmd',((SCAN.surveillance||{}).resume||[]).filter(g=>g.recurrent).length,1);
}

function resume(){
  const s=SCAN.systeme||{},c=(s.disques||[])[0]||{},plein=c.total?Math.round(100*(1-c.libre/c.total)):0;
  const rec=(SCAN.nettoyage||[]).reduce((a,x)=>a+(x.taille||0),0),sus=(SCAN.suspects||[]).length,df=SCAN.defender||{};
  const cartes=[
    ['disque','Disque '+(c.lettre||'C:'),c.total?to(c.libre)+' libres':'—',c.total?`${plein} % plein<div class="jauge"><i class="${plein>90?'plein':''}" style="width:${plein}%"></i></div>`:'lance le scan'],
    ['nettoyage','Place récupérable',SCAN.debut?to(rec):'—','en fichiers inutiles'],
    ['securite','Éléments à vérifier',SCAN.debut?String(sus):'—',!SCAN.debut?'lance le scan':sus?'indices expliqués, pas des virus confirmés':'aucun indice relevé'],
    ['securite','Microsoft Defender',df.present?(df.antivirus?'Actif':'Inactif'):'?',df.present?('signatures du '+(df.maj_signatures||'?')):'état illisible'],
    ['cmd','Fenêtres CMD',SCAN.surveillance?String(((SCAN.surveillance||{}).resume||[]).reduce((a,g)=>a+g.nb,0)):'—',SCAN.surveillance?'consoles ouvertes pendant la surveillance':'lance la surveillance'],
  ];
  $('#resume').innerHTML=cartes.map(k=>`<div class="k" data-aller="${k[0]}"><small>${esc(k[1])}</small><b>${esc(k[2])}</b><span>${k[3]}</span></div>`).join('');
  $('#bandeau').hidden=!(SCAN.demo||Object.keys(SCAN.erreurs||{}).length||!INFO.admin);
  $('#bandeau').innerHTML=SCAN.demo?'Mode démonstration : données fictives (lancé hors Windows).':!INFO.admin?'Lancé sans droits administrateur : certaines parties sont incomplètes et les actions sur Windows seront refusées. Relance avec clic droit → « Exécuter en tant qu’administrateur ».':'Certaines parties du scan ont échoué : '+esc(Object.keys(SCAN.erreurs).join(', '));
}

/* ── éléments cochables ── */
function ligne(it,type,opts){
  opts=opts||{};const id=it.id||(type+'|'+(it.chemin||it.nom));const coche=SEL.has(id);
  const badges=[];if(NIV[it.niveau])badges.push(`<span class="badge b-${it.niveau}">${NIV[it.niveau]}</span>`);
  if(it.a_garder)badges.push('<span class="badge b-garder">Plutôt à garder</span>');if(it.actif===false)badges.push('<span class="badge b-off">Déjà désactivé</span>');
  const desactive=it.protege||opts.bloque||(it.actif===false&&['demarrage','tache','service'].includes(type));
  const verbe={nettoyer:'nettoyer',demarrage:'désactiver au démarrage',tache:'désactiver la tâche',service:'désactiver le service',processus:'arrêter',programme:'désinstaller',corbeille_fichier:'envoyer à la corbeille',quarantaine:'mettre en quarantaine'}[type];
  return `<div class="el ${coche?'coche':''}" data-id="${esc(id)}"><input type="checkbox" ${coche?'checked':''} ${desactive?'disabled':''} title="${esc(verbe)}"
    data-sel='${esc(JSON.stringify({id,type,nom:it.nom||it.affichage||it.chemin,chemin:it.chemin||''}))}'>
    <div><div class="t">${esc(opts.titre||it.nom||it.affichage||it.chemin)} ${badges.join(' ')}</div>
    ${it.quoi?`<div class="d"><b>C'est quoi :</b> ${esc(it.quoi)}</div>`:''}
    ${it.casse?`<div class="d"><b>${esc(SI[type]||'Si on agit')} :</b> ${esc(it.casse)}</div>`:''}
    ${opts.extra||''}
    ${(it.commande||it.ligne||it.chemin)&&!opts.sansCode?`<code>${esc(it.commande||it.ligne||it.chemin)}</code>`:''}
    ${(it.raisons||[]).length?'<ul>'+it.raisons.map(r=>`<li>${esc(r)}</li>`).join('')+'</ul>':''}
    ${it.protege?'<div class="d">Processus vital de Windows : on n’y touche pas.</div>':''}</div>
    <div class="droite">${opts.droite||''}${it.chemin?`<br><button class="lien" data-ouvrir="${esc(it.chemin)}">📂 Emplacement</button>`:''}</div></div>`;
}
const SI={nettoyer:'Si on nettoie',demarrage:'Si on le désactive',tache:'Si on la désactive',service:'Si on le désactive',processus:'Si on l’arrête',programme:'Si on le désinstalle',corbeille_fichier:'Si on le met à la corbeille',quarantaine:'Si on le met en quarantaine',defender_supprimer:'Si Defender les supprime'};
const vide=t=>`<div class="vide">${t}</div>`;
document.addEventListener('change',e=>{const c=e.target;if(!c.dataset.sel)return;const o=JSON.parse(c.dataset.sel);
  if(c.checked)SEL.set(o.id,o);else SEL.delete(o.id);$$(`.el[data-id="${CSS.escape(o.id)}"]`).forEach(el=>{el.classList.toggle('coche',c.checked);const i=el.querySelector('input');if(i)i.checked=c.checked});barreAction()});
document.addEventListener('click',e=>{const b=e.target.closest('[data-ouvrir]');if(b)api('ouvrir',{chemin:b.dataset.ouvrir})});
function barreAction(){$('#actionbar').hidden=!SEL.size;$('#nbCoches').textContent=SEL.size+' élément'+(SEL.size>1?'s':'')+' coché'+(SEL.size>1?'s':'')}
$('#bDecocher').onclick=()=>{SEL.clear();$$('input[data-sel]').forEach(c=>{c.checked=false;c.closest('.el').classList.remove('coche')});barreAction()};

/* ── vues ── */
function securite(){
  const d=SCAN.defender||{};const det=d.detections||[];
  const autres=(d.antivirus_installes||[]).map(a=>a.nom).filter(n=>!/defender/i.test(n));
  $('#defender').innerHTML=!d.present?'<b>État de Microsoft Defender illisible.</b> <p class="aide">Ouvre « Sécurité Windows » pour vérifier.</p>':
   `<div class="t"><b>Microsoft Defender : ${d.antivirus?'<span class="ok-t">actif</span>':'<span class="ko-t">inactif</span>'}</b> · protection en temps réel : ${d.temps_reel?'<span class="ok-t">oui</span>':'<span class="ko-t">non</span>'}</div>
   <p class="aide">Signatures du ${esc(d.maj_signatures||'?')} · dernière analyse rapide : ${esc(d.dernier_rapide||'jamais')} · complète : ${esc(d.dernier_complet||'jamais')}${autres.length?' · autre antivirus présent : '+esc(autres.join(', ')):''}</p>
   <div class="boutons" style="justify-content:flex-start"><button class="btn p petit" id="bDefR">🛡 Analyse rapide Defender</button><button class="btn petit" id="bDefC">Analyse complète (longue)</button></div>
   <h3 style="margin-top:10px">Ce que Defender a détecté (${det.length})</h3>
   ${det.length?det.map(x=>`<div class="el"><span></span><div><div class="t">${esc(x.nom||'Menace')} ${x.reussi?'<span class="badge b-garder">déjà traitée</span>':'<span class="badge b-suspect">non traitée</span>'}</div><div class="d">${esc(x.quand)}</div>${(x.fichiers||[]).map(f=>`<code>${esc(f)}</code>`).join('')}</div><div></div></div>`).join('')+
     (det.some(x=>!x.reussi)?ligne({id:'defender_supprimer',nom:'Laisser Defender supprimer les menaces qu’il a trouvées',quoi:'Defender met en quarantaine ou supprime ce qu’il a détecté.',casse:'Si c’était une fausse alerte, le fichier est récupérable dans Sécurité Windows → Historique de protection.'},'defender_supprimer',{sansCode:1}):''):vide('Aucune détection enregistrée par Defender.')}`;
  const b1=$('#bDefR'),b2=$('#bDefC');if(b1)b1.onclick=()=>defender('rapide');if(b2)b2.onclick=()=>defender('complete');
  const sus=SCAN.suspects||[];const parId={};['demarrage','taches','services','processus'].forEach(k=>(SCAN[k]||[]).forEach(x=>parId[x.id]=[x,k]));
  const types={demarrage:'demarrage',taches:'tache',services:'service',processus:'processus'};
  $('#l-suspects').innerHTML=sus.length?sus.map(s=>{const [it,k]=parId[s.id]||[s,'processus'];return ligne(it,types[k],{titre:s.categorie+' · '+(it.nom||it.affichage)})+
     (it.chemin&&!/\\windows\\/i.test(it.chemin)&&k!=='processus'?ligne({id:'q|'+it.chemin,nom:'Mettre le fichier en quarantaine : '+it.chemin,chemin:it.chemin,quoi:'Le fichier est déplacé dans un dossier de quarantaine de Scan Clipia Wars, restaurable.',casse:'Le programme ne peut plus se lancer du tout.'},'quarantaine',{sansCode:1}):'')}).join(''):vide(SCAN.debut?'Aucun élément suspect relevé.':'Lance le scan pour voir.');
}
async function defender(t){const r=await api('defender',{type:t});if(!r.ok)return alerte('Un travail est déjà en cours.');modeS('scan');aller('accueil');const j=await suivre();SCAN=await api('resultats');tout();aller('securite');
  alerte(j.erreur?'Analyse Defender : '+esc(j.erreur):'Analyse Microsoft Defender terminée. Les détections éventuelles apparaissent dans la liste.')}

function nettoyage(){const l=SCAN.nettoyage||[];$('#l-nettoyage').innerHTML=l.length?l.map(x=>ligne(x,'nettoyer',{droite:`<b style="font-size:16px;color:#fff">${to(x.taille)}</b>`,sansCode:1})).join(''):vide('Lance le scan pour mesurer.')}
$('#bSurs').onclick=()=>{(SCAN.nettoyage||[]).filter(x=>x.sur).forEach(x=>SEL.set(x.id,{id:x.id,type:'nettoyer',nom:x.nom}));nettoyage();barreAction()};

function disque(){
  const s=SCAN.systeme||{},d=SCAN.disque||{};
  $('#disques').innerHTML=(s.disques||[]).map(c=>{const p=Math.round(100*(1-c.libre/c.total));return `<div class="carte"><small class="aide">${esc(c.lettre)} ${esc(c.nom||'')}</small><b style="font-size:22px;display:block">${to(c.libre)} libres</b><span class="aide">sur ${to(c.total)} · ${p} % plein</span><div class="jauge"><i class="${p>90?'plein':''}" style="width:${p}%"></i></div></div>`}).join('');
  const f=x=>ligne({id:'f|'+x.chemin,nom:x.chemin.split('\\').pop(),chemin:x.chemin,quoi:'Modifié le '+x.modifie},'corbeille_fichier',{droite:`<b style="color:#fff">${to(x.taille)}</b>`});
  $('#l-recents').innerHTML=(d.recents||[]).length?d.recents.map(f).join(''):vide(d.nb_fichiers?'Aucun gros fichier récent.':'Lance le scan.');
  const tous=(d.niveau1||[]).concat(d.dossiers||[]),max=Math.max(1,...tous.map(x=>x.taille));
  $('#l-dossiers').innerHTML=tous.length?tous.slice(0,30).map(x=>`<div class="bar"><div><i style="width:${100*x.taille/max}%"></i>${esc(x.chemin)} <button class="lien" data-ouvrir="${esc(x.chemin)}">📂</button></div><span>${to(x.taille)}</span></div>`).join('')+(d.partiel?'<p class="aide">Comptage arrêté avant la fin (disque très grand) : les tailles sont des minimums.</p>':''):vide('Lance le scan.');
  $('#l-fichiers').innerHTML=(d.fichiers||[]).length?d.fichiers.map(f).join(''):vide('Lance le scan.');
  $('#l-journaux').innerHTML=(SCAN.journaux||[]).length?SCAN.journaux.map(x=>ligne({id:'f|'+x.chemin,nom:x.chemin.split('\\').pop(),chemin:x.chemin,quoi:'Journal (historique technique) d’un programme ou de Windows.',casse:'On perd cet historique. Si le programme écrit encore dedans, il le recrée.'},'corbeille_fichier',{droite:`<b style="color:#fff">${to(x.taille)}</b>`})).join(''):vide('Aucun gros journal.');
}

function cmd(){
  const s=SCAN.surveillance;
  $('#r-cmd').innerHTML=!s?vide('Pas encore de surveillance. Choisis une durée et lance-la : les fenêtres qui s’ouvrent pendant ce temps seront identifiées avec le programme qui les lance.'):
    `<p class="aide">Surveillance de ${s.duree} s (${s.mode==='trace'?'tous les lancements captés':s.mode==='sondage'?'mode simple sans droits administrateur : les fenêtres très brèves peuvent échapper':esc(s.mode)}) · ${s.evenements.length} programme(s) lancé(s).</p>`+
    ((s.resume||[]).length?s.resume.map(g=>`<div class="el grp"><span></span><div><div class="t">${esc(g.nom)} ← lancé par <span style="color:var(--cyan)">${esc(g.parent)}</span> <span class="badge ${g.recurrent?'b-a_verifier':'b-info'}">${g.nb} fois</span></div>
      <div class="d">${esc(g.explication)}.${/svchost|taskeng|taskhost/i.test(g.parent)?' Lancé par le service des tâches de Windows : regarde les <a class="lien" data-aller="taches">tâches planifiées</a> ci-dessous.':''}${/explorer/i.test(g.parent)?' Lancé par l’Explorateur : souvent un raccourci au <a class="lien" data-aller="demarrage">démarrage</a>.':''}</div>
      ${g.parent_chemin?`<code>Parent : ${esc(g.parent_chemin)}</code>`:''}${(g.exemples||[]).map(x=>`<code>${esc(x)}</code>`).join('')}</div><div class="droite">${g.parent_chemin?`<button class="lien" data-ouvrir="${esc(g.parent_chemin)}">📂 Parent</button>`:''}</div></div>`).join(''):vide('Aucune fenêtre de commande ne s’est ouverte pendant la surveillance. Si elles apparaissent rarement, relance avec une durée plus longue.'))+
    (s.evenements.length?`<details style="margin-top:10px"><summary class="aide">Tous les programmes lancés (${s.evenements.length})</summary>${s.evenements.map(e=>`<code>${esc(e.heure)} · ${esc(e.nom)} (n°${e.pid}) ← ${esc(e.parent)} · ${esc(e.ligne||'')}</code>`).join('')}</details>`:'');
  const tc=(SCAN.taches||[]).filter(t=>(t.raisons||[]).some(r=>/console ou un script/.test(r)));
  $('#l-cmd-taches').innerHTML=tc.length?tc.map(t=>ligne(t,'tache',{titre:(t.chemin_tache||'')+t.nom,droite:`dernière : ${esc(t.derniere||'?')}<br>prochaine : ${esc(t.prochaine||'?')}`})).join(''):vide(SCAN.debut?'Aucune tâche planifiée ne relance de console toutes les quelques minutes.':'Lance le scan complet pour les voir.');
  compteurs();
}
$('#bSurv').onclick=async()=>{const d=+$('#dureeSurv').value;const r=await api('surveiller',{duree:d});if(!r.ok)return alerte('Un travail est déjà en cours.');
  modeS('scan');$('#bSurv').disabled=true;$('#r-cmd').innerHTML=`<div class="progres"><div class="barre-p"><i id="survB"></i></div><span>Surveillance en cours : laisse l'ordinateur tourner normalement…</span></div>`;
  const t0=Date.now(),tim=setInterval(()=>{const b=$('#survB');if(b)b.style.width=Math.min(100,(Date.now()-t0)/(d*10))+'%'},500);
  const j=await suivre();clearInterval(tim);$('#bSurv').disabled=false;SCAN=await api('resultats');cmd();resume();if(j.erreur)alerte('Surveillance : '+esc(j.erreur))};

function demarrage(){const l=SCAN.demarrage||[];$('#l-demarrage').innerHTML=l.length?l.map(x=>ligne(x,'demarrage',{droite:esc(x.source||'')+(x.editeur?'<br>'+esc(x.editeur):'')})).join(''):vide(SCAN.debut?'Rien au démarrage.':'Lance le scan.')}
function taches(){const l=SCAN.taches||[];$('#l-taches').innerHTML=l.length?l.map(x=>ligne(x,'tache',{titre:(x.chemin_tache||'')+x.nom,droite:`${esc(x.etat||'')}<br>dernière : ${esc(x.derniere||'?')}<br>prochaine : ${esc(x.prochaine||'?')}`})).join(''):vide(SCAN.debut?'Aucune tâche hors Microsoft.':'Lance le scan.')}
function services(){const l=SCAN.services||[];$('#l-services').innerHTML=l.length?l.map(x=>ligne(x,'service',{titre:(x.affichage||x.nom),droite:`${esc(x.etat||'')} · ${esc(x.demarrage||'')}`+(x.editeur?'<br>'+esc(x.editeur):'')})).join(''):vide(SCAN.debut?'Aucun service non Microsoft.':'Lance le scan.')}
function processus(){
  const q=($('#fProc').value||'').toLowerCase(),seul=$('#fScripts').checked;
  const l=(SCAN.processus||[]).filter(p=>(!seul||p.script||p.niveau==='suspect'||p.niveau==='a_verifier')&&(!q||(p.nom+' '+p.ligne+' '+p.chemin).toLowerCase().includes(q)));
  $('#l-processus').innerHTML=l.length?l.slice(0,300).map(p=>ligne(p,'processus',{titre:`${p.nom} (n°${p.pid})`,extra:`<div class="d"><b>Lancé par :</b> ${esc(p.parent)} · depuis ${esc(p.debut||'?')}</div>`,droite:to(p.memoire)+' de mémoire'})).join(''):vide(SCAN.debut?'Aucun script en cours.':'Lance le scan.')}
$('#fScripts').onchange=processus;$('#fProc').oninput=processus;
function programmes(){const q=($('#fProg').value||'').toLowerCase();const l=(SCAN.programmes||[]).filter(p=>!q||(p.nom+' '+p.editeur).toLowerCase().includes(q));
  $('#l-programmes').innerHTML=l.length?l.map(p=>ligne(p,'programme',{extra:`<div class="d"><b>Éditeur :</b> ${esc(p.editeur||'inconnu')} · version ${esc(p.version||'?')}</div>`,droite:`installé le ${esc(p.date||'?')}<br>${p.taille?to(p.taille):''}`,sansCode:1})).join(''):vide(SCAN.debut?'Aucun programme.':'Lance le scan.')}
$('#fProg').oninput=programmes;

/* ── passage à l'action ── */
const ETIQ={nettoyer:'🧹 Nettoyer',demarrage:'🚀 Désactiver au démarrage',tache:'⏰ Désactiver la tâche',service:'⚙ Désactiver le service',processus:'🛑 Arrêter le processus',programme:'📦 Désinstaller',corbeille_fichier:'🗑 Envoyer à la corbeille',quarantaine:'🔒 Mettre en quarantaine',defender_supprimer:'🛡 Defender supprime ses détections'};
const PERSO=/\\(documents|images|pictures|desktop|bureau|videos|vidéos|music|musique|downloads|onedrive)\\/i;
$('#bAgir').onclick=()=>confirmer();
function confirmer(sansRest){
  const els=[...SEL.values()];const perso=els.some(e=>PERSO.test(e.chemin||''));
  const grp={};els.forEach(e=>(grp[e.type]=grp[e.type]||[]).push(e));
  modale(`<h2>⚡ Confirmer les actions</h2>
   <p>Voici exactement ce qui va être fait, et rien d'autre :</p>
   ${Object.entries(grp).map(([t,l])=>`<b>${ETIQ[t]||t}</b><ul>${l.map(e=>`<li>${esc(e.nom)}</li>`).join('')}</ul>`).join('')}
   <p class="aide">${sansRest?'⚠ Tu as choisi de continuer <b>sans</b> point de restauration.':'Avant de commencer, un <b>point de restauration Windows</b> est créé (1 à 3 minutes) pour pouvoir revenir en arrière.'} Tout est noté dans le journal.</p>
   ${perso?`<label class="confirme"><input type="checkbox" id="cPerso"><span>Certains fichiers sont dans tes <b>dossiers personnels</b> (Documents, Images, Bureau, Téléchargements…). Je confirme vouloir y toucher.</span></label>`:''}
   <label class="confirme"><input type="checkbox" id="cOk"><span>J'ai lu la liste et je confirme ces ${els.length} action(s).</span></label>
   <div class="boutons"><button class="btn" id="mAnn">Annuler</button><button class="btn p" id="mGo" disabled>${sansRest?'Lancer sans point de restauration':'Créer le point de restauration et lancer'}</button></div>`);
  const maj=()=>{$('#mGo').disabled=!($('#cOk').checked&&(!perso||$('#cPerso').checked))};$('#cOk').onchange=maj;if(perso)$('#cPerso').onchange=maj;
  $('#mAnn').onclick=fermer;$('#mGo').onclick=()=>agir(els,perso&&$('#cPerso').checked,sansRest);
}
async function agir(els,persoOk,sansRest){
  fermer();const r=await api('agir',{elements:els,confirme:true,perso_ok:!!persoOk,sans_restauration:!!sansRest});if(!r.ok)return alerte(r.erreur?esc(r.erreur):'Un travail est déjà en cours.');
  modeS('action');aller('accueil');const j=await suivre();
  if(j.erreur)return alerte('Problème : '+esc(j.erreur));const res=j.resultat||{};
  if(res.bloque){const e=(res.restauration||{}).erreur||'';return modale(`<h2>Point de restauration impossible</h2><p>Windows n'a pas pu créer le point de restauration${e?' : <code class="code">'+esc(e)+'</code>':''}.</p><p>Souvent, la « Protection du système » est désactivée ou Scan Clipia Wars n'a pas les droits administrateur. <b>Rien n'a été modifié.</b></p>
     <div class="boutons"><button class="btn" id="mAnn">Ne rien faire</button><button class="btn danger" id="mSans">Continuer quand même</button></div>`),$('#mAnn').onclick=fermer,$('#mSans').onclick=()=>{fermer();confirmer(true)}}
  const ok=(res.resultats||[]).filter(x=>x.ok).length,gagne=(res.resultats||[]).reduce((a,x)=>a+(x.gagne||0),0);
  modale(`<h2>${ok===(res.resultats||[]).length?'✅':'⚠'} ${ok} action(s) réussie(s) sur ${(res.resultats||[]).length}</h2>
    ${res.restauration&&res.restauration.ok?`<p class="aide">Point de restauration : ${esc(res.restauration.nom)}</p>`:''}${gagne?`<p><b>${to(gagne)}</b> libérés.</p>`:''}
    <ul>${(res.resultats||[]).map(x=>`<li class="${x.ok?'ok-t':'ko-t'}">${esc(x.texte)}</li>`).join('')}</ul>
    <p class="aide">Je relance le scan pour mettre les listes à jour.</p><div class="boutons"><button class="btn p" id="mOk">OK</button></div>`);
  $('#mOk').onclick=()=>{fermer();$('#bScan').click()};SEL.clear();barreAction();
}

/* ── journal et PDF ── */
async function chargerJournal(){const j=await api('journal');$('#journal').textContent=(j.lignes||[]).join('\n')||'Aucune action pour l’instant.\n(Journal : '+j.chemin+')'}
$('#bJournal').onclick=chargerJournal;
$('#bPdf').onclick=async()=>{if(!SCAN.debut)return alerte('Lance d’abord le scan complet, le rapport s’appuie dessus.');const r=await api('pdf',{});if(!r.ok)return alerte('Un travail est déjà en cours.');
  $('#bPdf').disabled=true;const j=await suivre();$('#bPdf').disabled=false;const res=j.resultat||{};
  $('#pdfInfo').innerHTML=j.erreur?'<span class="ko-t">Échec : '+esc(j.erreur)+'</span>':(res.pdf?'✅ Rapport PDF enregistré : ':'Edge introuvable : rapport enregistré en page web (imprime-la en PDF) : ')+`<code class="code">${esc(res.chemin)}</code> <button class="lien" data-ouvrir="${esc(res.chemin)}">📂 Ouvrir l’emplacement</button>`};

/* ── fenêtres ── */
function modale(h){$('#modale').innerHTML=h;$('#voile').hidden=false}
function fermer(){$('#voile').hidden=true}
function alerte(h){modale(`<p>${h}</p><div class="boutons"><button class="btn p" id="mOk">OK</button></div>`);$('#mOk').onclick=fermer}
$('#quitter').onclick=async()=>{await api('quitter',{});document.body.innerHTML='<p style="padding:40px">Scan Clipia Wars est fermé. Tu peux fermer cette fenêtre.</p>'};
setInterval(()=>api('ping',{}).catch(()=>{}),20000);

(async()=>{INFO=await api('info');$('#ver').textContent='Version '+INFO.version+(INFO.demo?' · démo':'');$('#admin').innerHTML=INFO.admin?'🔑 Administrateur':'⚠ Sans droits administrateur';
  const r=await api('resultats');if(r&&r.debut){SCAN=r;tout()}else resume();
  const j=await api('etat');if(!j.fini){modeS('scan');suivre().then(async()=>{SCAN=await api('resultats');tout()})}})();
