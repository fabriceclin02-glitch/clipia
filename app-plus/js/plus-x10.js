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
