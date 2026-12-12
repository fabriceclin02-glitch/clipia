'use strict';
/* Clipia X10 — présentation animée du premier lancement + guidage vocal.
   1. Clipia de profil, effet sonore jusqu'à ce qu'elle tourne la tête, puis :
      « Bonjour, je suis Clipia, ton assistant personnel. Je suis là pour t'aider
      à créer tes projets. C'est parti, on y va ! »
   2. Comment ça marche (expliqué à voix haute, carte par carte).
   3. Présentation des agents, un par un, à voix haute.
   4. Chaque page de l'assistant d'installation est guidée à la voix.
   La voix suit le réglage de Clipia : voix Google / Android, ou Qwen3-TTS.
   Images : si icones/clipia-profil.png et icones/clipia-face.png existent,
   elles remplacent le dessin de Clipia. */

const INTRO_PHRASE="Bonjour, je suis Clipia, ton assistant personnel. Je suis là pour t'aider à créer tes projets. C'est parti, on y va !";
const guideVocal=()=>M.lire('guideVocal',true);

/* ── parler et attendre la fin ─────────────────────────────────────────── */
let _jetonDire=0;
function dire(t){
  const j=++_jetonDire;
  return new Promise(res=>{
    if(!guideVocal()){setTimeout(res,Math.min(6000,900+t.length*45));return}
    let demarre=false,fini=false;const fin=()=>{if(fini)return;fini=true;clearInterval(iv);clearTimeout(tm);res()};
    try{parler(t,{force:true})}catch(e){}
    const debut=Date.now(),max=t.length*110+20000;
    const iv=setInterval(()=>{
      if(j!==_jetonDire)return fin();
      if(E.parle)demarre=true;
      else if(demarre)return fin();
      else if(Date.now()-debut>(lireModeVoix()==='navigateur'?3000:45000))return fin(); /* la voix n'a jamais démarré */
    },150);
    const tm=setTimeout(fin,max);
  });
}
const lireModeVoix=()=>{try{return(JSON.parse(localStorage.getItem('cc-set')||'{}').voixMoteur)||'navigateur'}catch(e){return'navigateur'}};
const taire=()=>{_jetonDire++;try{stopParole()}catch(e){}};
const attente=ms=>new Promise(r=>setTimeout(r,ms));

/* ── effets sonores (synthétisés, aucun fichier) ───────────────────────── */
let _ac=null;
function sonApparition(duree=2.6){
  try{
    _ac=_ac||new (window.AudioContext||window.webkitAudioContext)();if(_ac.state==='suspended')_ac.resume();
    const ac=_ac,t0=ac.currentTime;
    /* souffle qui monte */
    const n=ac.createBuffer(1,ac.sampleRate*duree,ac.sampleRate),d=n.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=Math.random()*2-1;
    const src=ac.createBufferSource();src.buffer=n;
    const bp=ac.createBiquadFilter();bp.type='bandpass';bp.Q.value=1.2;bp.frequency.setValueAtTime(250,t0);bp.frequency.exponentialRampToValueAtTime(3200,t0+duree);
    const g=ac.createGain();g.gain.setValueAtTime(0,t0);g.gain.linearRampToValueAtTime(.18,t0+duree*.75);g.gain.linearRampToValueAtTime(0,t0+duree);
    src.connect(bp).connect(g).connect(ac.destination);src.start(t0);src.stop(t0+duree);
    /* scintillement */
    [523.25,659.25,783.99,1046.5,1318.5].forEach((f,i)=>{const o=ac.createOscillator(),gg=ac.createGain();o.type='sine';o.frequency.value=f;
      const ts=t0+.3+i*duree*.16;gg.gain.setValueAtTime(0,ts);gg.gain.linearRampToValueAtTime(.05,ts+.05);gg.gain.exponentialRampToValueAtTime(.0005,ts+.9);
      o.connect(gg).connect(ac.destination);o.start(ts);o.stop(ts+1)});
  }catch(e){}
}
function sonDing(){
  try{const ac=_ac;if(!ac)return;const t0=ac.currentTime;
    [880,1318.5].forEach((f,i)=>{const o=ac.createOscillator(),g=ac.createGain();o.type='sine';o.frequency.value=f;g.gain.setValueAtTime(0,t0+i*.08);g.gain.linearRampToValueAtTime(.12,t0+i*.08+.02);g.gain.exponentialRampToValueAtTime(.0005,t0+i*.08+1.2);o.connect(g).connect(ac.destination);o.start(t0+i*.08);o.stop(t0+i*.08+1.3)});
  }catch(e){}
}

/* ── dessin de Clipia (profil et face) ─────────────────────────────────── */
const SVG_DEFS=`<defs>
 <linearGradient id="ciPeau" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f6dccb"/><stop offset="1" stop-color="#e8bfa6"/></linearGradient>
 <linearGradient id="ciCheveux" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#7c5cff"/><stop offset=".55" stop-color="#4b3bd1"/><stop offset="1" stop-color="#2f8cff"/></linearGradient>
 <radialGradient id="ciHalo"><stop offset="0" stop-color="#7c5cff" stop-opacity=".55"/><stop offset="1" stop-color="#7c5cff" stop-opacity="0"/></radialGradient></defs>`;
const SVG_FACE=`<svg viewBox="0 0 200 240" class="ci-svg">${SVG_DEFS}
 <circle cx="100" cy="115" r="110" fill="url(#ciHalo)"/>
 <path d="M38 120 C30 60 60 22 100 22 C140 22 170 60 162 120 C160 170 150 205 140 225 L60 225 C50 205 40 170 38 120Z" fill="url(#ciCheveux)"/>
 <rect x="86" y="160" width="28" height="40" rx="10" fill="url(#ciPeau)"/>
 <path d="M60 205 C70 192 130 192 140 205 L150 240 L50 240Z" fill="#11153a" stroke="#42d7ff" stroke-width="1.5"/>
 <ellipse cx="100" cy="112" rx="45" ry="56" fill="url(#ciPeau)"/>
 <path d="M55 100 C58 62 85 50 104 52 C126 54 146 70 146 96 C130 80 110 72 88 76 C74 79 62 88 55 100Z" fill="url(#ciCheveux)"/>
 <g class="ci-oeil"><ellipse cx="82" cy="112" rx="7" ry="5" fill="#fff"/><circle cx="82" cy="112" r="3.6" fill="#42d7ff"/><circle cx="82" cy="112" r="1.6" fill="#10143a"/></g>
 <g class="ci-oeil"><ellipse cx="118" cy="112" rx="7" ry="5" fill="#fff"/><circle cx="118" cy="112" r="3.6" fill="#42d7ff"/><circle cx="118" cy="112" r="1.6" fill="#10143a"/></g>
 <path d="M73 101 Q82 96 91 100 M109 100 Q118 96 127 101" stroke="#3a2a80" stroke-width="2.2" fill="none" stroke-linecap="round"/>
 <path d="M100 116 Q97 128 100 131" stroke="#c99a84" stroke-width="2" fill="none" stroke-linecap="round"/>
 <ellipse class="ci-bouche" cx="100" cy="143" rx="9" ry="2.6" fill="#c75b78"/>
 <circle cx="76" cy="128" r="6" fill="#ff8fb0" opacity=".25"/><circle cx="124" cy="128" r="6" fill="#ff8fb0" opacity=".25"/>
 <circle cx="56" cy="122" r="3" fill="#42d7ff"/><circle cx="144" cy="122" r="3" fill="#42d7ff"/></svg>`;
const SVG_PROFIL=`<svg viewBox="0 0 200 240" class="ci-svg">${SVG_DEFS}
 <circle cx="100" cy="115" r="110" fill="url(#ciHalo)"/>
 <path d="M50 110 C45 55 80 22 112 26 C140 30 150 55 146 80 C140 120 120 160 110 225 L48 225 C55 190 54 150 50 110Z" fill="url(#ciCheveux)"/>
 <rect x="96" y="160" width="26" height="40" rx="10" fill="url(#ciPeau)"/>
 <path d="M70 205 C82 193 132 193 142 205 L150 240 L60 240Z" fill="#11153a" stroke="#42d7ff" stroke-width="1.5"/>
 <path d="M112 60 C135 60 150 80 150 102 C150 108 158 114 160 120 C161 124 154 125 152 127 C153 131 151 134 150 136 C152 140 149 144 146 146 C146 156 140 166 126 168 C110 170 98 160 94 140 C90 112 92 62 112 60Z" fill="url(#ciPeau)"/>
 <path d="M86 90 C92 55 128 44 150 70 C140 66 128 66 118 72 C104 80 96 96 92 112Z" fill="url(#ciCheveux)"/>
 <ellipse cx="136" cy="110" rx="4.5" ry="4" fill="#fff"/><circle cx="138" cy="110" r="2.4" fill="#42d7ff"/>
 <path d="M128 100 Q137 96 145 100" stroke="#3a2a80" stroke-width="2.2" fill="none" stroke-linecap="round"/>
 <circle cx="108" cy="122" r="3" fill="#42d7ff"/></svg>`;

{
  const st=document.createElement('style');
  st.textContent=`
#introX10{position:fixed;inset:0;z-index:261;background:transparent;display:none;flex-direction:column;align-items:center;justify-content:flex-start;overflow:auto;padding:calc(var(--haut,0px) + 18px) 18px calc(var(--bas,0px) + 22px);color:var(--texte);user-select:none;-webkit-user-select:none}
#introX10.on{display:flex}
#introX10 .ih{width:100%;max-width:560px;display:flex;justify-content:space-between;align-items:center;font-size:13px;color:var(--doux)}
#introX10 .ih button{background:transparent;border:1px solid var(--bord);color:var(--texte);border-radius:999px;padding:6px 12px;font-size:13px;cursor:pointer}
#introX10 .scene{position:relative;width:min(70vw,300px);aspect-ratio:200/240;margin:10px auto 6px;perspective:900px}
#introX10 .tete{position:absolute;inset:0;transform-style:preserve-3d;transition:transform 1.25s cubic-bezier(.6,.05,.25,1)}
#introX10 .tete>div{position:absolute;inset:0;backface-visibility:hidden;-webkit-backface-visibility:hidden}
#introX10 .tete .profil{transform:rotateY(0deg)}
#introX10 .tete .face{transform:rotateY(180deg)}
#introX10 .tete.tourne{transform:rotateY(180deg)}
#introX10 .tete img,#introX10 .ci-svg{width:100%;height:100%;object-fit:contain;display:block}
#introX10 .scene.attente .tete{animation:ciRespire 3s ease-in-out infinite}
@keyframes ciRespire{50%{transform:translateY(-6px)}}
#introX10 .ci-oeil{transform-origin:center;transform-box:fill-box;animation:ciCligne 4.2s infinite}
@keyframes ciCligne{0%,93%,100%{transform:scaleY(1)}96%{transform:scaleY(.1)}}
#introX10.parle .ci-bouche{animation:ciBouche .22s ease-in-out infinite alternate;transform-origin:center;transform-box:fill-box}
@keyframes ciBouche{from{transform:scaleY(1)}to{transform:scaleY(3.2)}}
#introX10 .anneau{position:absolute;inset:-6%;border-radius:50%;border:2px solid #7c5cff55;animation:ciAnneau 2.4s linear infinite;pointer-events:none}
#introX10 .anneau.b{animation-delay:1.2s;border-color:#42d7ff44}
@keyframes ciAnneau{from{transform:scale(.85);opacity:1}to{transform:scale(1.25);opacity:0}}
#introX10 h1{font-size:26px;margin:6px 0 4px;text-align:center}
#introX10 .sous{color:var(--doux);text-align:center;min-height:3em;max-width:520px;margin:0 auto}
#introX10 .zone{width:100%;max-width:560px;margin-top:8px}
#introX10 .cartes{display:grid;gap:10px}
#introX10 .carte{background:var(--carte);border:1px solid var(--bord);border-radius:14px;padding:12px 14px;display:flex;gap:12px;align-items:center;transition:all .35s;opacity:.55}
#introX10 .carte.on{opacity:1;border-color:var(--violet);box-shadow:0 0 0 2px #7c5cff55,0 8px 30px #7c5cff33;transform:scale(1.02)}
#introX10 .carte i{font-style:normal;font-size:26px}
#introX10 .carte canvas{width:54px;height:54px;flex:none}
#introX10 .carte b{display:block}
#introX10 .carte span{font-size:13.5px;color:var(--doux)}
#introX10 .bas{width:100%;max-width:560px;display:flex;gap:10px;margin-top:16px}
#introX10 .bas button{flex:1;padding:14px;border-radius:14px;font-size:16px;cursor:pointer;border:1px solid var(--bord);background:transparent;color:var(--texte)}
#introX10 .bas .p{background:var(--grad);border:0;font-weight:700;color:#fff}
#introX10 .toucher{margin-top:14px;font-size:17px;padding:14px 26px;border-radius:999px;border:0;background:var(--grad);color:#fff;font-weight:700;cursor:pointer;animation:ciRespire 2s ease-in-out infinite}
#introX10 .pts{display:flex;gap:6px;justify-content:center;margin:4px 0}
#introX10 .pts i{width:8px;height:8px;border-radius:50%;background:var(--bord)}#introX10 .pts i.on{background:var(--violet)}
#aGuide{position:fixed;top:calc(var(--haut,0px) + 112px);right:12px;z-index:271;background:#11153acc;border:1px solid var(--bord);color:var(--texte);border-radius:999px;padding:4px 10px;font-size:12px;cursor:pointer}
#ciFond{position:fixed;inset:0;width:100vw;height:100vh;z-index:260;pointer-events:none;display:none}
#ciFond.on{display:block}#ciFond.sousAssist{z-index:49}
body.ciAssistFond #assist{background:rgba(8,10,28,.62)!important}
body.ciAssistFond #assist h1,body.ciAssistFond #assist .corps>p:first-child{padding-right:100px}
#ciMini{position:fixed;top:calc(var(--haut,0px) + 10px);right:10px;width:96px;height:96px;z-index:270;display:none;cursor:pointer}
#ciMini.on{display:block;animation:ciEntre .6s cubic-bezier(.2,.9,.3,1.3)}
@keyframes ciEntre{from{transform:scale(.2);opacity:0}to{transform:scale(1);opacity:1}}
#ciMini .tete{position:absolute;inset:14%;border-radius:50%;overflow:hidden;background:#11153a;box-shadow:0 0 24px #7c5cff88}
#ciMini .tete svg,#ciMini .tete img{width:100%;height:100%;object-fit:cover;transform:scale(1.35) translateY(4%)}
.ci-deco{position:absolute;inset:0;border-radius:50%;pointer-events:none}
.ci-deco.r1{border:2px dashed #42d7ffaa;animation:ciTourne 9s linear infinite}
.ci-deco.r2{inset:6%;border:2px solid transparent;border-top-color:#7c5cff;border-bottom-color:#ff6ba8;animation:ciTourne 3.5s linear infinite reverse}
.ci-deco.r3{inset:-8%;background:conic-gradient(from 0deg,#7c5cff00,#7c5cff66,#42d7ff00,#43e6a866,#7c5cff00);-webkit-mask:radial-gradient(circle,transparent 62%,#000 64%,#000 70%,transparent 72%);mask:radial-gradient(circle,transparent 62%,#000 64%,#000 70%,transparent 72%);animation:ciTourne 6s linear infinite}
.ci-deco.orb{inset:-4%;animation:ciTourne 5s linear infinite}
.ci-deco.orb::before,.ci-deco.orb::after{content:'';position:absolute;width:9px;height:9px;border-radius:50%;background:#42d7ff;box-shadow:0 0 12px #42d7ff;top:-4px;left:calc(50% - 4px)}
.ci-deco.orb::after{background:#ff6ba8;box-shadow:0 0 12px #ff6ba8;top:auto;bottom:-4px}
@keyframes ciTourne{to{transform:rotate(360deg)}}
#ciMini.parle .ci-bouche{animation:ciBouche .2s ease-in-out infinite alternate;transform-origin:center;transform-box:fill-box}
#ciMini .ci-oeil{transform-origin:center;transform-box:fill-box;animation:ciCligne 4.2s infinite}
#introX10 .scene .ci-deco{inset:-10%}#introX10 .scene .ci-deco.r2{inset:-4%}#introX10 .scene .ci-deco.r3{inset:-18%}
#introX10.avecMini .ih{padding-right:104px}
`;
  document.head.appendChild(st);
}

/* images fournies par Fab (facultatives) : elles remplacent le dessin */
const imgOuSvg=(fichier,svg)=>`<img src="icones/${fichier}" alt="" onerror="this.outerHTML=this.dataset.svg" data-svg="${svg.replace(/"/g,'&quot;')}">`;

let _introEtape=0,_introFin=null;
function introOverlay(){
  let o=document.getElementById('introX10');
  if(!o){o=document.createElement('div');o.id='introX10';o.setAttribute('role','dialog');o.setAttribute('aria-label','Présentation de Clipia');document.body.appendChild(o)}
  return o;
}
let _bpOn=false;
function boucleParle(){
  if(_bpOn)return;_bpOn=true;
  const tic=()=>{const o=document.getElementById('introX10'),m=document.getElementById('ciMini');
    const vis=(o&&o.classList.contains('on'))||(m&&m.classList.contains('on'));
    if(!vis){_bpOn=false;return}
    if(o)o.classList.toggle('parle',!!E.parle);if(m)m.classList.toggle('parle',!!E.parle);
    requestAnimationFrame(tic)};requestAnimationFrame(tic);
}

/* ── fond animé plein écran : aurores boréales + arborescences + étoiles ── */
const FOND={cv:null,x:null,w:0,h:0,on:false,arbres:[],etoiles:[],t0:0};
function fondInit(){
  if(FOND.cv)return;const c=document.createElement('canvas');c.id='ciFond';document.body.appendChild(c);FOND.cv=c;FOND.x=c.getContext('2d');
  const taille=()=>{const d=Math.min(1.5,devicePixelRatio||1);FOND.w=c.width=innerWidth*d;FOND.h=c.height=innerHeight*d;FOND.d=d;
    FOND.etoiles=Array.from({length:Math.round(innerWidth*innerHeight/5000)},()=>({x:Math.random(),y:Math.random(),r:Math.random()*1.4+.3,p:Math.random()*6.28}))};
  taille();addEventListener('resize',taille);
}
function nouvelArbre(){
  const W=FOND.w,H=FOND.h,cote=Math.floor(Math.random()*4);
  const [x,y,a]=cote===0?[Math.random()*W,H,-Math.PI/2]:cote===1?[Math.random()*W,0,Math.PI/2]:cote===2?[0,Math.random()*H,0]:[W,Math.random()*H,Math.PI];
  const hue=[265,195,160,320][Math.floor(Math.random()*4)];
  return{branches:[{x,y,a:a+(Math.random()-.5)*.6,l:0,max:(60+Math.random()*90)*FOND.d,g:0,pts:[[x,y]]}],hue,age:0,vie:420+Math.random()*240};
}
function fondDessiner(now){
  if(!FOND.on)return;const x=FOND.x,W=FOND.w,H=FOND.h,t=(now-FOND.t0)/1000,d=FOND.d;
  x.globalCompositeOperation='source-over';
  const bg=x.createLinearGradient(0,0,0,H);bg.addColorStop(0,'#05061a');bg.addColorStop(.6,'#0a0c26');bg.addColorStop(1,'#080a1c');x.fillStyle=bg;x.fillRect(0,0,W,H);
  /* étoiles */
  for(const e of FOND.etoiles){const a=.35+.65*Math.abs(Math.sin(t*1.3+e.p));x.fillStyle=`rgba(220,225,255,${a})`;x.beginPath();x.arc(e.x*W,e.y*H,e.r*d,0,6.283);x.fill()}
  /* aurores : rubans ondulants qui bougent dans tous les sens */
  x.globalCompositeOperation='lighter';
  const rubans=[[150,.22,.9,0],[275,.35,.7,2],[190,.55,1.1,4],[320,.75,.8,1],[120,.15,1.3,3]];
  for(const [hue,yb,vit,ph] of rubans){
    const yc=H*(yb+.08*Math.sin(t*.23*vit+ph));
    for(let k=0;k<3;k++){
      x.beginPath();const amp=H*(.06+.03*k),ep=H*(.10+.05*Math.sin(t*.5+ph+k));
      for(let i=0;i<=40;i++){const px=i/40*W;const py=yc+Math.sin(i/40*6.283*(1.2+k*.3)+t*vit+ph)*amp+Math.sin(i/40*15+t*1.7*vit)*amp*.25;i?x.lineTo(px,py):x.moveTo(px,py)}
      for(let i=40;i>=0;i--){const px=i/40*W;const py=yc+ep+Math.sin(i/40*6.283*(1.2+k*.3)+t*vit+ph+.6)*amp;x.lineTo(px,py)}
      x.closePath();const g=x.createLinearGradient(0,yc-amp,0,yc+ep+amp);
      const h2=(hue+30*Math.sin(t*.3+k))%360;g.addColorStop(0,`hsla(${h2},95%,60%,0)`);g.addColorStop(.45,`hsla(${h2},95%,62%,${.10-k*.025})`);g.addColorStop(1,`hsla(${h2+40},95%,55%,0)`);
      x.fillStyle=g;x.fill();
    }
  }
  /* arborescences lumineuses qui poussent depuis les bords */
  if(FOND.arbres.length<7&&Math.random()<.05)FOND.arbres.push(nouvelArbre());
  x.lineCap='round';
  FOND.arbres=FOND.arbres.filter(ar=>{
    ar.age++;const fade=ar.age<ar.vie-90?1:Math.max(0,(ar.vie-ar.age)/90);
    const nouv=[];
    for(const b of ar.branches){
      if(b.l<b.max){const v=2.4*d;b.a+=(Math.random()-.5)*.12;const nx=b.pts[b.pts.length-1][0]+Math.cos(b.a)*v,ny=b.pts[b.pts.length-1][1]+Math.sin(b.a)*v;b.pts.push([nx,ny]);b.l+=v;
        if(b.g<5&&Math.random()<.035){nouv.push({x:nx,y:ny,a:b.a+(Math.random()<.5?-1:1)*(.35+Math.random()*.5),l:0,max:b.max*.72,g:b.g+1,pts:[[nx,ny]]})}}
      x.strokeStyle=`hsla(${ar.hue+b.g*12},95%,${65+b.g*4}%,${(.55-b.g*.07)*fade})`;x.lineWidth=Math.max(.6,(2.6-b.g*.4))*d;
      x.shadowColor=`hsla(${ar.hue},100%,65%,${.8*fade})`;x.shadowBlur=8*d;
      x.beginPath();b.pts.forEach((p,i)=>i?x.lineTo(p[0],p[1]):x.moveTo(p[0],p[1]));x.stroke();
      const q=b.pts[b.pts.length-1];if(b.l<b.max){x.fillStyle=`hsla(${ar.hue},100%,80%,${fade})`;x.beginPath();x.arc(q[0],q[1],2.2*d,0,6.283);x.fill()}
    }
    ar.branches.push(...nouv);x.shadowBlur=0;
    return ar.age<ar.vie;
  });
  /* le fond se coupe quand plus rien ne l'utilise */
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

/* ── Clipia en petit, avec son décor qui tourne ─────────────────────────── */
function miniOn(){
  let m=document.getElementById('ciMini');
  if(!m){m=document.createElement('div');m.id='ciMini';m.title='Clipia — touche pour couper ou remettre la voix';
    m.innerHTML=`<div class="ci-deco r3"></div><div class="ci-deco r1"></div><div class="ci-deco r2"></div><div class="ci-deco orb"></div><div class="tete">${imgOuSvg('clipia-face.png',SVG_FACE)}</div>`;
    m.onclick=()=>{const v=!guideVocal();M.ecrire('guideVocal',v);if(!v)taire();toast(v?'🔊 Clipia te guide à la voix.':'🔇 Guide vocal coupé.',1800)};
    document.body.appendChild(m)}
  m.classList.add('on');boucleParle();
}
function miniOff(){const m=document.getElementById('ciMini');if(m)m.classList.remove('on','parle')}

function entete(n){
  return `<div class="ih"><span>${n>0?'Étape '+n+' sur 3':''}</span><span style="display:flex;gap:6px"><button id="inVoix">${guideVocal()?'🔊 Voix':'🔇 Muet'}</button><button id="inPasse">Passer ✕</button></span></div>`;
}
function lierEntete(o){
  o.querySelector('#inPasse').onclick=()=>terminerIntro();
  o.querySelector('#inVoix').onclick=e=>{const v=!guideVocal();M.ecrire('guideVocal',v);e.target.textContent=v?'🔊 Voix':'🔇 Muet';if(!v)taire()};
}
function teteHTML(face){
  return `<div class="scene ${face?'':'attente'}"><div class="ci-deco r3"></div><div class="ci-deco r1"></div><div class="ci-deco r2"></div><div class="ci-deco orb"></div><div class="anneau"></div><div class="anneau b"></div><div class="tete ${face?'tourne':''}"><div class="profil">${imgOuSvg('clipia-profil.png',SVG_PROFIL)}</div><div class="face">${imgOuSvg('clipia-face.png',SVG_FACE)}</div></div></div>`;
}
async function tape(el,txt,vit){el.textContent='';for(const c of txt){if(!el.isConnected)return;el.textContent+=c;await attente(vit)}}

/* Étape 0 : Clipia de profil, on touche pour la rencontrer */
function introAccueil(){
  _introEtape=0;const o=introOverlay();o.classList.add('on');o.classList.remove('avecMini');fondStart(false);miniOff();
  o.innerHTML=entete(0)+teteHTML(false)+`<h1 id="inT"></h1><p class="sous" id="inS"></p><button class="toucher" id="inGo">▶ Rencontrer Clipia</button>`;
  lierEntete(o);
  /* le son et la voix ont besoin d'un premier toucher (règle des navigateurs) */
  o.querySelector('#inGo').onclick=async()=>{
    const b=o.querySelector('#inGo');b.remove();
    sonApparition(2.6);await attente(2300);
    const t=o.querySelector('.tete'),sc=o.querySelector('.scene');if(!t)return;sc.classList.remove('attente');t.classList.add('tourne');
    await attente(1150);sonDing();boucleParle();
    const p=dire(INTRO_PHRASE);
    const h=o.querySelector('#inT'),s=o.querySelector('#inS');
    if(h)await tape(h,'Bonjour, je suis Clipia',45);
    if(s)await tape(s,'ton assistant personnel. Je suis là pour t\'aider à créer tes projets. C\'est parti, on y va !',28);
    await p;if(_introEtape!==0||!o.classList.contains('on'))return;
    await attente(400);introCommentCaMarche();
  };
}

/* Étape 1 : comment ça marche */
const ETAPES_CCM=[
  ['🗣','Tu me parles ou tu m\'écris','Touche la sphère pour parler, ou écris dans la barre du bas. Je te réponds à voix haute.','D\'abord, tu me parles ou tu m\'écris. Touche la sphère pour parler, ou écris dans la barre du bas, et je te réponds à voix haute.'],
  ['🧠','Je réfléchis avec le cerveau que tu choisis','Groq, Gemini, OpenRouter, Clipia FCML 1.1… gratuits. Un cerveau par catégorie ou par agent.','Ensuite, je réfléchis avec le cerveau que tu choisis. Il y en a des gratuits, et tu peux en mettre un différent pour chaque catégorie ou chaque agent.'],
  ['🧩','Mes agents se mettent au travail','Je confie les tâches aux bons spécialistes : code, images, musique, vidéo…','Puis je confie le travail à mes agents, chacun son métier : code, images, musique, vidéo.'],
  ['📁','Tu retrouves tout dans tes projets','Créations rangées par projet, automatisations, idée du jour.','Enfin, tu retrouves tout dans tes projets, avec tes automatisations et une idée nouvelle chaque jour.']
];
async function introCommentCaMarche(){
  _introEtape=1;const o=introOverlay();o.classList.add('avecMini');fondStart(false);miniOn();
  o.innerHTML=entete(1)+`<div class="pts"><i class="on"></i><i></i><i></i></div><h1 style="margin-top:34px">Comment ça marche</h1><p class="sous">Quatre étapes, et je m'occupe du reste.</p>
   <div class="zone cartes">${ETAPES_CCM.map((e,i)=>`<div class="carte" data-i="${i}"><i>${e[0]}</i><div><b>${esc(e[1])}</b><span>${esc(e[2])}</span></div></div>`).join('')}</div>
   <div class="bas"><button id="inPrec">← Retour</button><button class="p" id="inSuiv">Suivant →</button></div>`;
  lierEntete(o);
  o.querySelector('#inPrec').onclick=()=>{taire();introAccueil()};
  o.querySelector('#inSuiv').onclick=()=>{taire();introAgents()};
  boucleParle();
  for(let i=0;i<ETAPES_CCM.length;i++){
    if(_introEtape!==1)return;o.querySelectorAll('.carte').forEach(c=>c.classList.toggle('on',+c.dataset.i===i));
    await dire(ETAPES_CCM[i][3]);
  }
  if(_introEtape===1){await dire('Maintenant, je te présente mon équipe.');if(_introEtape===1)introAgents()}
}

/* Étape 2 : présentation des agents */
const _avIntro=[];
function boucleAvIntro(now){
  const o=document.getElementById('introX10');if(!o||!o.classList.contains('on')||_introEtape!==2){_avIntro.length=0;return}
  _avIntro.forEach(a=>{if(a.cv.isConnected)try{PLUS.dessinerAvatar(a,now)}catch(e){}});requestAnimationFrame(boucleAvIntro);
}
async function introAgents(){
  _introEtape=2;const o=introOverlay();o.classList.add('avecMini');fondStart(false);miniOn();const ags=E.agents.slice(0,12);
  o.innerHTML=entete(2)+`<div class="pts"><i class="on"></i><i class="on"></i><i></i></div><h1 style="margin-top:34px">Mon équipe</h1><p class="sous">${ags.length} agents prêts à travailler pour toi. Tu pourras en créer d'autres.</p>
   <div class="zone cartes" id="inAg">${ags.map((a,i)=>`<div class="carte" data-i="${i}"><canvas width="108" height="108" data-id="${esc(a.id)}"></canvas><div><b>${esc(a.nom)}</b><span>${esc(a.role||'')}</span></div></div>`).join('')}</div>
   <div class="bas"><button id="inPrec">← Retour</button><button class="p" id="inSuiv">Suivant →</button></div>`;
  lierEntete(o);
  o.querySelector('#inPrec').onclick=()=>{taire();introCommentCaMarche()};
  o.querySelector('#inSuiv').onclick=()=>{taire();introFin()};
  _avIntro.length=0;
  if(window.PLUS&&PLUS.dessinerAvatar&&PLUS.look)o.querySelectorAll('canvas[data-id]').forEach(cv=>_avIntro.push({cv,id:cv.dataset.id,l:PLUS.look(cv.dataset.id),sans:false,t0:performance.now()-Math.random()*2500,blink:1500+Math.random()*2500,bt:-1,spin:2500+Math.random()*3500,st:-1,A:0}));
  requestAnimationFrame(boucleAvIntro);boucleParle();
  await dire('Voici mon équipe. Chacun a son métier, sa voix et son cerveau.');
  for(let i=0;i<ags.length;i++){
    if(_introEtape!==2)return;const c=o.querySelector(`.carte[data-i="${i}"]`);
    o.querySelectorAll('.carte').forEach(x=>x.classList.toggle('on',x===c));if(c)c.scrollIntoView({behavior:'smooth',block:'center'});
    const a=ags[i];await dire(a.nom+'. '+String(a.role||'').replace(/\.$/,'')+'.');
  }
  if(_introEtape===2)introFin();
}

/* Étape 3 : on passe à l'installation */
async function introFin(){
  _introEtape=3;const o=introOverlay();o.classList.remove('avecMini');fondStart(false);miniOff();
  const web=!NATIF&&!(matchMedia('(display-mode: standalone)').matches||navigator.standalone===true);
  o.innerHTML=entete(3)+`<div class="pts"><i class="on"></i><i class="on"></i><i class="on"></i></div>`+teteHTML(true)+`<h1>On s'installe ensemble ?</h1><p class="sous">${E.profil.fait?'Tout est déjà réglé : on peut commencer.':'Je te guide à la voix, page par page. Ça prend deux minutes.'}</p>
   <div class="bas"><button class="p" id="inSuiv">${E.profil.fait?'Commencer':'C\'est parti →'}</button></div>`;
  lierEntete(o);boucleParle();
  o.querySelector('#inSuiv').onclick=()=>{taire();terminerIntro()};
  await dire(E.profil.fait?'Tout est déjà prêt. Touche Commencer.':(web?'Maintenant, je te guide pour m\'installer, page par page. Touche C\'est parti.':'Maintenant, on règle tout ensemble, page par page. Touche C\'est parti.'));
}

function terminerIntro(){
  _introEtape=-1;taire();M.ecrire('introVue',true);
  const o=document.getElementById('introX10');if(o){o.classList.remove('on','parle');o.innerHTML=''}
  if(!E.profil.fait&&guideVocal()){fondStart(true);miniOn()}else fondStop();
  /* ensuite : présentation d'installation (navigateur) puis assistant de réglage, déjà ouverts dessous */
  if(!E.profil.fait&&typeof assistant==='function'&&!document.querySelector('#assist.on'))try{assistant(0)}catch(e){}
  else if(!E.profil.fait)guiderEtape(typeof etapeA==='number'?etapeA:0);
  if(_introFin)_introFin();
}
function lancerIntro(){introAccueil()}

/* ═══ GUIDAGE VOCAL DE L'ASSISTANT D'INSTALLATION ══════════════════════════ */
const GUIDE_ETAPES=[
  ()=>'Bienvenue ! Pour commencer, dis-moi comment je dois t\'appeler. Écris ton prénom, puis touche Suivant.',
  ()=>'Maintenant, choisis si je te tutoie ou si je te vouvoie, quel ton je prends, et si mes réponses sont courtes ou détaillées. L\'aperçu te montre comment je parlerai. Puis touche Suivant.',
  ()=>'Ici, tu règles ma voix. Choisis une voix et sa vitesse, touche Écouter la voix pour l\'entendre, puis Autoriser le micro, pour pouvoir me parler. Ensuite, touche Suivant.',
  ()=>'Voici mon cerveau. Je te conseille Groq : c\'est gratuit et très rapide. Touche Groq, suis les trois étapes pour créer ta clé, colle-la, puis touche Suivant. Tu peux aussi passer cette étape.',
  ()=>'Voici mes pouvoirs : le code, la musique, les agents, les images et les vidéos. Touche la case Images pour l\'activer ou la couper, puis touche Suivant.',
  ()=>'Cette étape est facultative. Si tu as Clipia sur ton ordinateur, tu peux le relier pour agir sur tes fichiers. Sinon, touche Passer.',
  ()=>'Tout est prêt'+(E.profil.prenom?', '+E.profil.prenom:'')+' ! Touche Commencer, puis touche la sphère pour me parler.'
];
function guiderEtape(n){
  if(!guideVocal()||document.getElementById('introX10')?.classList.contains('on'))return;
  const f=GUIDE_ETAPES[n];if(!f)return;fondStart(true);miniOn();
  const pres=document.getElementById('presX10');
  if(pres&&pres.classList.contains('on')){
    /* page d'installation (navigateur) au-dessus : on la présente d'abord, l'étape ensuite */
    if(!guiderEtape._pres){guiderEtape._pres=true;setTimeout(()=>dire('Pour commencer, installe-moi sur ton appareil : touche Installer Clipia X10. Ou bien, touche Ouvrir dans le navigateur.'),250)}
    clearInterval(guiderEtape._iv);guiderEtape._iv=setInterval(()=>{if(!pres.classList.contains('on')){clearInterval(guiderEtape._iv);if(document.getElementById('assist')?.classList.contains('on'))guiderEtape(typeof etapeA==='number'?etapeA:n)}},400);
    return;
  }
  setTimeout(()=>dire(f()),250);
}
if(typeof assistant==='function'){
  const _assistantIntro=window.assistant;
  window.assistant=function(n){const r=_assistantIntro.apply(this,arguments);try{guiderEtape(n)}catch(e){}return r};
}

/* ═══ DÉMARRAGE ════════════════════════════════════════════════════════════ */
if(window.OUTILS_PLUS&&!OUTILS_PLUS.some(o=>o.id==='intro')){
  OUTILS_PLUS.splice(1,0,{id:'intro',ico:'🎬',nom:'Revoir la présentation de Clipia',ouvrir:lancerIntro});
  if(window.PLUS&&PLUS.majTiroir)try{PLUS.majTiroir()}catch(e){}
}
window.PLUS=Object.assign(window.PLUS||{},{lancerIntro,terminerIntro,guiderEtape});
{
  const q=new URLSearchParams(location.search);
  if(q.has('intro')||!M.lire('introVue',false))lancerIntro();
}
