'use strict';
/* Clipia X10 Ultra — mot de réveil « Clipia » réparé (13 déc. 2026).
   Ce qui n'allait pas :
   1. plus-x10.js coupe la veille par défaut (réglage 'veille10' = false) : dire « Clipia » ne faisait rien
      tant qu'on n'avait pas touché le bouton 👂, et rien ne le disait.
   2. La veille ne tournait que sur l'écran Parler.
   3. La détection était trop stricte : « clip IA », « Clippia », « Klipia », « clic pia »… étaient ignorés.
   Ici : détection tolérante, veille possible sur tous les écrans (l'appli bascule sur Parler),
   proposition d'activer la veille la première fois, et réglage visible dans Réglages.
   Rien n'est modifié dans plus.js ni plus-x10.js : tout passe par des enveloppes. */
(()=>{
if(!window.PLUS||!PLUS.veille)return;
const V=PLUS.veille;
const $=s=>document.querySelector(s);

/* ── détection tolérante ─────────────────────────────────────────────── */
const sansAccent=s=>String(s||'').normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase();
const VARIANTES=['clipia','clippia','clipya','clipiya','klipia','kclipia','clipea','clipie','clipiah','cliepia','clepia','glipia','clipa','clypia','klippia','clipiaa'];
function distance(a,b){const m=a.length,n=b.length;if(Math.abs(m-n)>2)return 9;let p=Array.from({length:n+1},(_,j)=>j);
  for(let i=1;i<=m;i++){const q=[i];for(let j=1;j<=n;j++)q[j]=Math.min(p[j]+1,q[j-1]+1,p[j-1]+(a[i-1]===b[j-1]?0:1));p=q}return p[n]}
/* renvoie {reste} si le mot de réveil est trouvé (au début ou n'importe où), sinon null */
function trouverReveil(texte){
  const brut=String(texte||'').trim();if(!brut)return null;
  const mots=brut.split(/\s+/);const net=mots.map(m=>sansAccent(m).replace(/[^a-z]/g,''));
  for(let i=0;i<mots.length;i++){
    for(const k of [1,2,3]){                                     // « clipia », « clip ia », « cli pi a »
      if(i+k>mots.length)break;const w=net.slice(i,i+k).join('');if(w.length<4||w.length>9)continue;
      const ok=VARIANTES.includes(w)||distance(w,'clipia')<=1||(k>1&&distance(w,'clipia')<=2&&/^c|^k|^g/.test(w));
      if(ok){const reste=mots.slice(i+k).join(' ').replace(/^[\s,.!?:;'’-]+/,'').trim();
        const avant=mots.slice(0,i).join(' ').replace(/\b(hey|hé|he|eh|ok|okay|dis|salut|bonjour|allo|allô)\b/gi,'').replace(/[\s,.!?:;'’-]+/g,'').trim();
        return{reste:reste||(avant?brut:''),position:i}}
    }
  }
  return null;
}
window.trouverReveil=trouverReveil;

/* ── enveloppe : on remplace le filtre trop strict de plus.js ─────────── */
const _dem=window.demander;
window.demander=function(texte,opts){
  if(!V.flag)return _dem.apply(this,arguments);
  V.flag=false;                                               // on traite ici : plus.js laisse passer
  const r=trouverReveil(texte);
  if(!r){try{afficher({})}catch(e){}return}                   // bruit ambiant : ignoré
  try{if(!$('#v-parler').classList.contains('on'))changerVue('parler')}catch(e){}
  try{bipDoux&&bipDoux()}catch(e){}
  if(!r.reste){if(!E.conversation)window.basculeConv();return}
  return window.demander(r.reste,opts);                       // repasse par toutes les enveloppes (jetons compris)
};

/* ── veille sur tous les écrans ──────────────────────────────────────── */
const partout=()=>M.lire('veillePartout',true);
setInterval(()=>{
  if(!V.on||!partout())return;
  const surParler=$('#v-parler')&&$('#v-parler').classList.contains('on');if(surParler)return;   // plus.js s'en charge
  const plein=document.querySelector('.feuille.on,.plein-v.on,#assist.on,#introX10.on,#aboPause.on,#commu.on');if(plein)return;
  const actif=document.activeElement;if(actif&&/INPUT|TEXTAREA|SELECT/.test(actif.tagName))return;  // on n'écoute pas pendant la frappe
  if(E.conversation||E.occupe||E.ecoute||E.parle||document.hidden)return;
  if(!(window.NATIF||window.SpeechRecognition||window.webkitSpeechRecognition))return;
  if(typeof recoOn!=='undefined'&&recoOn)return;
  V.flag=true;try{demarrerEcoute()}catch(e){V.flag=false}
},2600);

/* ── bouton 👂 : même réglage partout, plus explicite ─────────────────── */
function majBouton(){const b=$('#bWake');if(!b)return;b.style.opacity=V.on?1:.45;b.style.boxShadow=V.on?'0 0 12px #43e6a8':'none';b.title=V.on?'Mot de réveil actif : dis « Clipia »':'Mot de réveil coupé : touche pour l\'activer'}
function regler(on,silence){V.on=!!on;M.ecrire('veille10',V.on);M.ecrire('veille',V.on);M.ecrire('veilleDemandee',true);majBouton();
  if(!silence)toast(V.on?'👂 Dis « Clipia » (ou « Hé Clipia, … ») : je t\'écoute tant que l\'appli est ouverte.':'Mot de réveil coupé.')}
{const b=$('#bWake');if(b)b.onclick=()=>regler(!V.on)}
majBouton();
window.PLUS.reglerReveil=regler;

/* ── la première fois sur Parler : on propose d'activer ──────────────── */
function proposer(){
  if(V.on||M.lire('veilleDemandee',false))return;
  M.ecrire('veilleDemandee',true);
  libre(`<h2>👂 M'appeler par mon nom</h2><p>Veux-tu que je réagisse quand tu dis <b>« Clipia »</b> ? Le micro reste à l'écoute tant que l'application est ouverte à l'écran (jamais quand elle est fermée).</p>
  <p class="aide">Sur certains téléphones, Android joue un petit son à chaque relance du micro. Tu peux couper ou rallumer à tout moment avec le bouton 👂 au-dessus du clavier.</p>
  <button class="btn p" id="rvOui">Oui, active « Clipia »</button><button class="btn" id="rvNon">Plus tard</button>`,r=>{
    $('#rvOui',r).onclick=()=>{regler(true);fermerTout()};$('#rvNon',r).onclick=()=>fermerTout()});
}
const _cv=window.changerVue;
if(typeof _cv==='function')window.changerVue=function(v){const r=_cv.apply(this,arguments);if(v==='parler')setTimeout(proposer,1200);return r};

/* ── Réglages ────────────────────────────────────────────────────────── */
const _mr=window.majReglages;
if(typeof _mr==='function')window.majReglages=function(){const r=_mr.apply(this,arguments);
  try{const z=document.querySelector('#v-reglages .plein')||document.getElementById('v-reglages');if(z){let d=document.getElementById('reglReveil');if(d)d.remove();
    d=document.createElement('div');d.id='reglReveil';
    d.innerHTML=`<h3>👂 Mot de réveil « Clipia »</h3><div class="rang"><div class="choix ${V.on?'on':''}" id="rvAct">${V.on?'✓ Actif':'Coupé'}</div><div class="choix ${partout()?'on':''}" id="rvPart">${partout()?'✓ Sur tous les écrans':'Seulement sur Parler'}</div></div>
    <p class="aide">Dis « Clipia » ou « Hé Clipia, … » : elle passe sur l'écran Parler et te répond. Le micro n'écoute que lorsque l'appli est ouverte.</p>`;
    z.appendChild(d);$('#rvAct',d).onclick=()=>{regler(!V.on,true);window.majReglages()};$('#rvPart',d).onclick=()=>{M.ecrire('veillePartout',!partout());window.majReglages()}}}catch(e){}
  return r};
})();
