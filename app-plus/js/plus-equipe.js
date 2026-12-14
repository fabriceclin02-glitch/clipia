/* Clipia X10 Ultra — environnement animé autour de Clipia, équipe des 9 agents,
   page de conversation (appel, micro, mission, exemples de projets), « Voir mon travail en live »,
   mémoire longue (rien ne se perd), boîte mail et autorisations à l'installation.
   Les agents peuvent travailler sur le serveur Clipia installé sur AWS (adresse + code d'accès)
   ou, à défaut, ici avec le cerveau choisi. */
(()=>{
const $=(s,r=document)=>r.querySelector(s),$$=(s,r=document)=>[...r.querySelectorAll(s)];

/* ═══ 1. LES 9 AGENTS ═══════════════════════════════════════════════════ */
const AGENTS9=[
 {id:'clipia',nom:'Clipia',role:'Super agent',c:'#42d7ff',desc:'Elle pilote toute l\'équipe, se souvient de tout et te répond.',perso:'Tu es Clipia, le super agent : tu supervises toute l\'équipe, tu te souviens de tout et tu parles avec chaleur.'},
 {id:'kiera',nom:'Kiera',role:'Orchestratrice',c:'#c86bff',desc:'Elle découpe chaque mission et la répartit entre les agents.',perso:'Tu es Kiera, l\'orchestratrice : tu découpes chaque mission en étapes et tu dis précisément quel agent fait quoi.'},
 {id:'atlas',nom:'Atlas',role:'Pilote de l\'ordinateur',c:'#f59e0b',desc:'Il ouvre les logiciels, tape, clique et installe sur sa machine.',perso:'Tu es Atlas : tu pilotes l\'ordinateur (logiciels, clavier, souris, installations) avec prudence.'},
 {id:'hugo',nom:'Hugo',role:'Prospecteur',c:'#0ea5e9',desc:'Il trouve les entreprises à contacter et leurs coordonnées.',perso:'Tu es Hugo, le prospecteur : tu trouves des entreprises cibles, leurs sites et leurs contacts publics.'},
 {id:'ines',nom:'Inès',role:'Vérificatrice (audits)',c:'#ec4899',desc:'Elle audite chaque site : vitesse, mobile, sécurité, référencement.',perso:'Tu es Inès, la vérificatrice : tu audites les sites (vitesse, mobile, sécurité, référencement, accessibilité) et tu listes les défauts à corriger.'},
 {id:'leo',nom:'Léo',role:'Créateur de maquettes',c:'#f97316',desc:'Il dessine et code les nouveaux sites.',perso:'Tu es Léo, créateur de maquettes : tu proposes et codes de nouveaux sites modernes.'},
 {id:'nina',nom:'Nina',role:'Vidéaste',c:'#22c55e',desc:'Elle monte les vidéos de présentation et les clips.',perso:'Tu es Nina, vidéaste : tu écris et montes des vidéos courtes de présentation.'},
 {id:'paul',nom:'Paul',role:'Expéditeur (mails)',c:'#eab308',desc:'Il prépare et envoie les mails, seulement avec ton accord.',perso:'Tu es Paul, l\'expéditeur : tu rédiges les mails de prospection et tu ne les envoies jamais sans validation.'},
 {id:'camille',nom:'Camille',role:'Suivi clients',c:'#ef4444',desc:'Elle relance, répond et suit chaque client.',perso:'Tu es Camille, suivi clients : tu relances poliment, tu réponds et tu tiens le suivi à jour.'}
];
const parId=id=>AGENTS9.find(a=>a.id===id);
const EXEMPLES=[
 {t:'Refaire les sites des artisans de ma ville',m:'Trouve 10 artisans de ma ville avec un site vieillissant, audite chaque site, crée une nouvelle maquette pour chacun et prépare un mail de prospection (audit + aperçu + lien vers la maquette), sans rien envoyer.'},
 {t:'Lancer une campagne vidéo',m:'Crée une vidéo de présentation de 20 secondes pour mon entreprise, avec un slogan, puis prépare sa diffusion sur les réseaux.'},
 {t:'Créer une appli de réservation',m:'Crée une application web de réservation pour des chambres d\'hôtes : calendrier, formulaire, confirmation par mail.'},
 {t:'Relancer mes prospects',m:'Reprends les prospects sans réponse depuis 7 jours et prépare une relance polie pour chacun.'},
 {t:'Auditer un site',m:'Audite le site que je vais te donner : vitesse, mobile, sécurité, référencement, accessibilité. Liste les défauts à corriger, du plus grave au moins grave.'}
];

/* visage robotique teinté + anneaux qui tournent (même dessin que Clipia) */
const hexTeinte=h=>{const m=/^#?([0-9a-f]{6})$/i.exec(h||'');if(!m)return 215;const n=parseInt(m[1],16),r=(n>>16&255)/255,g=(n>>8&255)/255,b=(n&255)/255,mx=Math.max(r,g,b),mn=Math.min(r,g,b),d=mx-mn;if(!d)return 0;let t=mx===r?((g-b)/d)%6:mx===g?(b-r)/d+2:(r-g)/d+4;return (t*60+360)%360};
function visage(a,taille){
  const h=a.id==='clipia'?0:((hexTeinte(a.c)-200+360)%360);
  return `<div class="eqv" style="--c:${a.c};--t:${taille}px"><i class="an a1"></i><i class="an a2"></i><i class="an a3"></i><div class="fc"><img src="intro/mini.jpg" alt="" style="filter:hue-rotate(${h.toFixed(0)}deg) saturate(${a.id==='clipia'?1:1.3})"></div><b class="pt" data-pt="${a.id}"></b></div>`;
}
function ecranLive(a){return `<button class="eqm" data-live="${a.id}" style="--c:${a.c}"><i class="an"></i><span class="ec"><span class="lg"></span><span class="lg"></span><span class="lg"></span><span class="cu"></span></span><span class="pi"></span><small>Voir mon travail en live</small></button>`}

/* ═══ 2. STYLES ═════════════════════════════════════════════════════════ */
const CSS=`
.eqin button.tete,.dicTete{width:46px;height:46px;border-radius:50%;padding:0;overflow:visible;position:relative;flex:0 0 auto;border:2px solid var(--c,#42d7ff);background:#0b0f2e;box-shadow:0 0 10px var(--c,#42d7ff)66;cursor:pointer;display:grid;place-items:center}
.eqin button.tete>*{transform:scale(.95)}.dicTete img{width:100%;height:100%;border-radius:50%;object-fit:cover}
.eqin button.tete.on,.dicTete.on{animation:dicT 1s infinite alternate;box-shadow:0 0 18px var(--c,#42d7ff),0 0 34px var(--c,#42d7ff)88}
@keyframes dicT{from{transform:scale(1)}to{transform:scale(1.1)}}
.dicMic{width:46px;height:46px;border-radius:50%;border:1px solid #2b3a7a;background:#0b0f2ecc;color:#fff;font-size:19px;flex:0 0 auto;cursor:pointer}
.dicMic.rec,.eqin button.rec{background:#ff5c7a;border-color:#ff5c7a;animation:eqP .6s infinite alternate}
.dicAide{position:fixed;left:50%;transform:translateX(-50%);top:84px;z-index:60;background:#0b0f2ef0;border:1px solid #ff5c7a;color:#fff;padding:8px 14px;border-radius:14px;font-size:14px;max-width:88vw;pointer-events:none}
#envCl{position:fixed;inset:0;width:100%;height:100%;z-index:1;pointer-events:none;mix-blend-mode:screen;opacity:0;transition:opacity .8s}
#envCl.on{opacity:1}
body.envCreer #pCreer{background:transparent}
#equipe9{position:fixed;inset:0;z-index:60;display:none;background:radial-gradient(120% 90% at 50% 30%,#141a4a,#05061a 70%);color:#eef0ff;overflow:hidden}
#equipe9.on{display:block}
#equipe9 canvas.env{position:absolute;inset:0;width:100%;height:100%;pointer-events:none}
#equipe9 .cont{position:absolute;inset:0;overflow-y:auto;padding:calc(env(safe-area-inset-top,0px) + 12px) 14px calc(env(safe-area-inset-bottom,0px) + 18px);-webkit-overflow-scrolling:touch}
#equipe9 .tete{display:flex;align-items:center;gap:10px;margin-bottom:6px}
#equipe9 .tete h1{flex:1;font-size:clamp(18px,5vw,26px);margin:0;background:linear-gradient(90deg,#42d7ff,#c86bff,#ff4fd8);-webkit-background-clip:text;background-clip:text;color:transparent}
#equipe9 .x{border:1px solid #2b3a7a;background:#0b0f2ecc;color:#eef0ff;border-radius:12px;padding:8px 12px;font-size:15px}
#equipe9 .aide{color:#a9b2e0;font-size:13px}
.eqg{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:14px;margin-top:10px}
.eqc{position:relative;background:#0b0f2ecc;border:1px solid #2b3a7a;border-radius:18px;padding:12px 8px 10px;text-align:center;cursor:pointer;box-shadow:0 0 24px #42d7ff14;transition:transform .2s}
.eqc:active{transform:scale(.97)}.eqc.chef{grid-column:1/-1;border-color:#42d7ff88}
.eqc b.n{display:block;font-size:17px;margin-top:6px}.eqc small{display:block;color:#a9b2e0;font-size:12px;min-height:2.4em}
.eqv{position:relative;width:var(--t);height:var(--t);margin:0 auto}
.eqv .fc{position:absolute;inset:16%;border-radius:50%;overflow:hidden;box-shadow:0 0 18px var(--c),inset 0 0 12px #0008;border:2px solid var(--c)}
.eqv .fc img{width:100%;height:100%;object-fit:cover}
.eqv .an{position:absolute;inset:0;border-radius:50%;border:2px dashed var(--c);opacity:.85;animation:eqT 9s linear infinite}
.eqv .an.a2{inset:6%;border:1px solid var(--c);border-left-color:transparent;border-right-color:transparent;animation-duration:5s;animation-direction:reverse;transform:rotateX(60deg)}
.eqv .an.a3{inset:-6%;border:3px dotted var(--c);opacity:.5;animation-duration:14s}
.eqv .pt{position:absolute;right:12%;bottom:12%;width:12px;height:12px;border-radius:50%;background:#556;border:2px solid #05061a}
.eqv .pt.travaille{background:#43e6a8;box-shadow:0 0 10px #43e6a8;animation:eqP 1s infinite alternate}.eqv .pt.erreur{background:#ff5c7a}
@keyframes eqT{to{transform:rotate(360deg)}}@keyframes eqP{to{opacity:.4}}
.eqv.parle .fc{animation:eqParle .35s ease-in-out infinite alternate}@keyframes eqParle{to{box-shadow:0 0 34px var(--c),inset 0 0 12px #0008;transform:scale(1.04)}}
.eqm{position:relative;display:block;margin:10px auto 0;width:118px;border:0;background:none;color:#cfe;cursor:pointer;padding:0}
.eqm .an{position:absolute;left:50%;top:30px;width:112px;height:112px;margin:-56px 0 0 -56px;border-radius:50%;border:1px dashed var(--c);opacity:.55;animation:eqT 7s linear infinite;pointer-events:none}
.eqm .ec{position:relative;display:block;width:100px;height:60px;margin:0 auto;border-radius:6px;border:3px solid #9aa6d8;background:linear-gradient(160deg,#0d1442,#070a22);box-shadow:0 0 14px var(--c);overflow:hidden}
.eqm .ec .lg{display:block;height:4px;margin:7px 8px 0;border-radius:2px;background:var(--c);opacity:.7;animation:eqL 2.2s steps(12) infinite}
.eqm .ec .lg:nth-child(2){width:60%;animation-delay:.6s}.eqm .ec .lg:nth-child(3){width:75%;animation-delay:1.1s}
.eqm .ec .cu{position:absolute;width:6px;height:9px;background:#fff;clip-path:polygon(0 0,100% 70%,40% 65%,30% 100%);animation:eqC 4s ease-in-out infinite}
@keyframes eqL{from{width:10%}to{width:80%}}@keyframes eqC{0%{left:20%;top:60%}30%{left:70%;top:30%}60%{left:40%;top:20%}100%{left:20%;top:60%}}
.eqm .pi{display:block;width:30px;height:9px;margin:0 auto;background:linear-gradient(#9aa6d8,#5c6699);clip-path:polygon(25% 0,75% 0,100% 100%,0 100%)}
.eqm small{display:block;font-size:11px;margin-top:4px;color:var(--c);font-weight:700;letter-spacing:.3px}
.eqa{display:flex;flex-direction:column;height:100%}
.eqa .haut{display:flex;align-items:center;gap:10px;flex-wrap:wrap}
.eqa .haut .id{flex:1;min-width:140px}.eqa .haut .id b{font-size:20px;display:block}.eqa .haut .id span{color:#a9b2e0;font-size:13px}
.eqa .act{display:flex;gap:8px}
.eqa .act button{border:1px solid #2b3a7a;background:#0b0f2ecc;color:#eef0ff;border-radius:999px;padding:9px 14px;font-size:15px}
.eqa .act button.appel{background:linear-gradient(135deg,#25d366,#128c7e);border-color:#25d366;font-weight:700}
.eqa .act button.appel.en{background:linear-gradient(135deg,#ff5c7a,#c0213d);border-color:#ff5c7a}
.eqfil{flex:1;min-height:180px;overflow-y:auto;margin:10px 0;display:flex;flex-direction:column;gap:8px;padding:4px}
.eqb{max-width:86%;padding:9px 12px;border-radius:16px;line-height:1.45;font-size:15px;white-space:pre-wrap;word-wrap:break-word}
.eqb.moi{align-self:flex-end;background:linear-gradient(135deg,#7c5cff,#c86bff);border-bottom-right-radius:4px}
.eqb.lui{align-self:flex-start;background:#0b0f2ee6;border:1px solid var(--c,#2b3a7a);border-bottom-left-radius:4px}
.eqb.sys{align-self:center;background:none;color:#a9b2e0;font-size:12px}
.eqex{display:flex;gap:8px;overflow-x:auto;padding-bottom:6px}
.eqex button{flex:0 0 auto;border:1px solid #42d7ff66;background:#0b0f2ecc;color:#cfefff;border-radius:999px;padding:7px 12px;font-size:13px}
.eqin{display:flex;gap:8px;align-items:flex-end}
.eqpj{display:flex;flex-wrap:wrap;gap:6px;margin-top:6px;white-space:normal;align-items:flex-start}.eqpj img{max-width:120px;max-height:120px;border-radius:10px;display:block}
.eqpjA{display:flex;flex-wrap:wrap;gap:6px;margin:0 0 6px}.eqpjA:empty{display:none}
.eqpjC{display:inline-block;height:auto;line-height:1.3;white-space:nowrap;max-width:100%;overflow:hidden;text-overflow:ellipsis;padding:4px 10px;border-radius:999px;background:#11153a;border:1px solid #2b3a7a;font-size:12.5px;cursor:pointer}.eqpjC a{color:#7ff3ff}
.eqin textarea{flex:1;min-height:46px;max-height:140px;border-radius:16px;border:1px solid #2b3a7a;background:#0b0f2e;color:#eef0ff;padding:11px 13px;font:inherit;font-size:15px;resize:none}
.eqin button{width:46px;height:46px;border-radius:50%;border:1px solid #2b3a7a;background:#0b0f2ecc;color:#fff;font-size:19px;flex:0 0 auto}
.eqin button.p{background:linear-gradient(135deg,#42d7ff,#7c5cff);border:0}.eqin button.rec{background:#ff5c7a;animation:eqP .6s infinite alternate}
.eqlive{position:relative;margin:10px auto;max-width:760px}
.eqlive .moni{position:relative;border:10px solid #1c2350;border-bottom-width:18px;border-radius:12px;background:#000;aspect-ratio:16/10;overflow:hidden;box-shadow:0 0 40px var(--c,#42d7ff55)}
.eqlive .moni img{width:100%;height:100%;object-fit:contain;display:block}
.eqlive .moni .vide{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;text-align:center;padding:20px;color:#a9b2e0;font-size:14px}
.eqlive .pied{width:30%;height:22px;margin:0 auto;background:linear-gradient(#2a3270,#151a44);clip-path:polygon(30% 0,70% 0,100% 100%,0 100%)}
.eqlive .ann{position:absolute;left:50%;top:45%;width:115%;aspect-ratio:1;transform:translate(-50%,-50%);border-radius:50%;border:2px dashed var(--c,#42d7ff);opacity:.35;animation:eqT 18s linear infinite;pointer-events:none}
.eqjr{max-height:38vh;overflow-y:auto;font-size:13px;background:#0b0f2ecc;border:1px solid #2b3a7a;border-radius:12px;padding:8px 10px}
.eqjr div{padding:3px 0;border-bottom:1px solid #1c2350}.eqjr time{color:#7f8ac0;margin-right:6px}
.eqchamp{margin:8px 0}.eqchamp label{display:block;font-size:13px;color:#a9b2e0;margin-bottom:4px}
.eqchamp input,.eqchamp select{width:100%;padding:10px 12px;border-radius:12px;border:1px solid #2b3a7a;background:#0b0f2e;color:#eef0ff;font:inherit}
.eqok{color:#43e6a8}.eqko{color:#ff5c7a}
`;
const st=document.createElement('style');st.textContent=CSS;document.head.appendChild(st);

/* ═══ 3. ENVIRONNEMENT ANIMÉ (arborescences + anneaux qui tournent autour de Clipia) ═══ */
function environnement(cv,opts={}){
  const g=cv.getContext('2d');const d=Math.min(window.devicePixelRatio||1,innerWidth<700?1:1.5);
  const COUL=['#42d7ff','#c86bff','#ff4fd8','#7c5cff','#43e6a8'];
  let W=0,H=0,branches=[];
  const taille=()=>{W=cv.clientWidth||innerWidth;H=cv.clientHeight||innerHeight;cv.width=W*d;cv.height=H*d;g.setTransform(d,0,0,d,0,0);
    branches=[];const R=Math.hypot(W,H)/2;let s=7;const al=()=>(s=(s*9301+49297)%233280)/233280;
    for(let i=0;i<12;i++){const a=i/12*Math.PI*2+al()*.2,r0=R*(.22+al()*.08),seg=[];let x=Math.cos(a)*r0,y=Math.sin(a)*r0,ang=a,L=R*(.07+al()*.05);
      for(let k=0;k<6;k++){const nx=x+Math.cos(ang)*L,ny=y+Math.sin(ang)*L;seg.push([x,y,nx,ny,k]);
        if(al()<.55){const b=ang+(al()<.5?-1:1)*(.5+al()*.5),bl=L*.6;seg.push([nx,ny,nx+Math.cos(b)*bl,ny+Math.sin(b)*bl,k+.5])}
        x=nx;y=ny;ang+=(al()-.5)*.7;L*=.9}
      branches.push({seg,c:COUL[i%COUL.length],v:(i%2?1:-1)*(.02+al()*.03)})}};
  taille();addEventListener('resize',taille);
  let t0=performance.now(),actif=true,lisse=0;
  const dessin=now=>{
    if(!cv.isConnected)return;requestAnimationFrame(dessin);
    if(!actif||(opts.visible&&!opts.visible()))return;
    const t=(now-t0)/1000,brut=Math.max(0,Math.min(1,window._nivVoix!=null?window._nivVoix:(window.E&&E.parle?.45:0)));
    lisse+=(brut-lisse)*.08;const niv=lisse;   /* niveau de voix lissé : aucun à-coup */
    g.clearRect(0,0,W,H);const cx=W/2,cy=H*(opts.cy||.42);
    g.lineCap='round';
    /* arborescences qui tournent lentement et poussent jusqu'aux bords */
    /* 10.6 : moins de branches, traits fins, pousse continue (chaque segment s'allonge en douceur, plus d'apparition d'un coup) */
    for(const b of branches){
      g.save();g.translate(cx,cy);g.rotate(t*b.v);
      const pousse=(Math.sin(t*.35+b.v*50)+1)/2*3+3+niv*1.5;
      g.strokeStyle=b.c;g.globalAlpha=.5;g.lineWidth=1;g.beginPath();
      for(const s of b.seg){const f=Math.max(0,Math.min(1,pousse-s[4]));if(f<=0)continue;
        g.moveTo(s[0],s[1]);g.lineTo(s[0]+(s[2]-s[0])*f,s[1]+(s[3]-s[1])*f)}
      g.stroke();g.restore()}
    /* anneaux qui tournent autour d'elle (comme la première page) */
    const R=Math.min(W,H);
    [[.30,1,'#42d7ff',[10,6]],[.36,-1.4,'#c86bff',[2,8]],[.43,.7,'#ff4fd8',[30,14]],[.52,-.5,'#7c5cff',[4,4]]].forEach(([r,v,c,dash],i)=>{
      g.save();g.translate(cx,cy);g.rotate(t*v*.35);g.scale(1,i%2?.42:1);g.setLineDash(dash);g.strokeStyle=c;g.globalAlpha=.45+niv*.4;g.lineWidth=1.6+niv*2;
      g.beginPath();g.arc(0,0,R*r*(1+niv*.06),0,Math.PI*2);g.stroke();g.restore()});
    g.setLineDash([]);g.globalAlpha=1;
  };
  requestAnimationFrame(dessin);
  return{arreter(){actif=false},reprendre(){actif=true}};
}
/* fond de la page Clipia (Parler) et de la page de création */
const env=document.createElement('canvas');env.id='envCl';document.body.appendChild(env);
const vueOn=id=>{const v=document.getElementById(id);return !!(v&&v.classList.contains('on'))};
const surEnv=()=>(vueOn('v-parler')||vueOn('v-creer'))&&!document.querySelector('#introX10.on,#assist.on,#presX10.on,#equipe9.on');
environnement(env,{visible:surEnv,cy:.40});
setInterval(()=>{const on=surEnv();env.classList.toggle('on',on);document.body.classList.toggle('envCreer',on&&vueOn('v-creer'))},400);

/* ═══ 4. SERVEUR DES AGENTS SUR AWS (Clipia serveur : adresse https + code d'accès) ═══ */
/* 10.6 : chaque agent peut avoir SA machine (M 'agentsAws.<id>') ; sinon il utilise le serveur commun */
const awsPropre=ag=>{const c=ag?M.lire('agentsAws.'+ag,{}):{};return !!(c&&c.url&&c.code)};
const awsCfg=ag=>Object.assign({url:'',code:''},awsPropre(ag)?M.lire('agentsAws.'+ag,{}):M.lire('agentsAws',{}));
const awsPret=ag=>{const c=awsCfg(ag);return !!(c.url&&c.code)};
const awsUrl=(p,ag)=>awsCfg(ag).url.replace(/\/+$/,'')+p;
async function awsJson(p,ag){const r=await net(awsUrl(p,ag),{headers:{authorization:'Bearer '+awsCfg(ag).code},delai:20000});if(!r.ok)throw new Error(r.status===401?'Code d\'accès refusé par le serveur AWS.':'Serveur AWS : erreur '+r.status);return JSON.parse(r.texte||'{}')}
/* mission envoyée au serveur : flux SSE (navigateur) ou réponse entière (APK) */
async function awsMission(objectif,surEvt,ag){
  const corps=JSON.stringify({objectif,projet:'clipia-x10'});const h={'content-type':'application/json',authorization:'Bearer '+awsCfg(ag).code};
  const lire=txt=>{for(const l of String(txt).split('\n')){if(!l.startsWith('data:'))continue;try{surEvt(JSON.parse(l.slice(5)))}catch(e){}}};
  if(NATIF&&NATIF.http){const r=await net(awsUrl('/api/autonome',ag),{method:'POST',headers:h,body:corps,delai:900000});if(!r.ok)throw new Error('Serveur AWS : erreur '+r.status);lire(r.texte);return}
  const r=await fetch(awsUrl('/api/autonome',ag),{method:'POST',headers:h,body:corps});if(!r.ok||!r.body)throw new Error('Serveur AWS : erreur '+r.status);
  const rd=r.body.getReader(),dec=new TextDecoder();let reste='';
  for(;;){const {value,done}=await rd.read();if(done)break;reste+=dec.decode(value,{stream:true});const i=reste.lastIndexOf('\n\n');if(i>=0){lire(reste.slice(0,i));reste=reste.slice(i+2)}}
  if(reste)lire(reste);
}


/* ═══ 4b. PONT VERS WEBRÉNOV ÉQUIPE (logiciel des 8 agents sur ce PC) ═══
   http://localhost:8766/pont/ · jeton wr_… créé dans WebRénov Équipe (Réglages → Relier les applications),
   rangé avec tes clés sur cet appareil, jamais dans le dépôt. Marche depuis le navigateur du même PC. */
const pontCfg=()=>Object.assign({url:'http://localhost:8766'},M.lire('pontWR',{}));
const pontJeton=()=>String((E.cles&&E.cles.webrenov)||'').trim();
const pontPret=()=>!!pontJeton();
const VERS_WR={kiera:'margaux',clipia:'margaux',atlas:'atlas',hugo:'hugo',ines:'ines',leo:'leo',nina:'nina',paul:'paul',camille:'camille'};
async function pontApi(chemin,corps){
  if(!pontPret())throw new Error('Colle d\'abord le jeton de liaison WebRénov Équipe (wr_…).');
  let r;try{r=await fetch(pontCfg().url.replace(/\/+$/,'')+'/pont/'+chemin,corps===undefined?{headers:{Authorization:'Bearer '+pontJeton()}}:{method:'POST',headers:{Authorization:'Bearer '+pontJeton(),'Content-Type':'application/json'},body:JSON.stringify(corps)})}
  catch(e){throw new Error('WebRénov Équipe ne répond pas : est-il ouvert sur cet ordinateur ? Si Chrome demande l\'« accès au réseau local », clique Autoriser.')}
  const j=await r.json().catch(()=>({}));if(!r.ok)throw new Error(j.erreur||'WebRénov Équipe : erreur '+r.status);return j;
}

/* ═══ 5. MÉMOIRE LONGUE : chaque échange est gardé, Clipia retrouve les sujets et projets passés ═══ */
const MEM_CLE='memoireLongue';
const memLire=()=>M.lire(MEM_CLE,[]);
function memAjouter(agent,question,reponse){
  const l=memLire();l.push({d:Date.now(),a:agent,q:String(question||'').slice(0,600),r:String(reponse||'').slice(0,900)});
  /* localStorage limité : au-delà de 1500 échanges, les plus anciens sont résumés en une ligne (le sujet reste) */
  while(l.length>1500){const x=l.shift();const s=M.lire('memoireSujets',[]);s.push(new Date(x.d).toLocaleDateString('fr-FR')+' · '+x.q.slice(0,90));M.ecrire('memoireSujets',s.slice(-2000))}
  try{M.ecrire(MEM_CLE,l)}catch(e){M.ecrire(MEM_CLE,l.slice(-600))}
}
const mots=t=>String(t||'').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g,'').match(/[a-z0-9]{4,}/g)||[];
function memRetrouver(texte,n=5){
  const q=new Set(mots(texte));if(!q.size)return[];
  return memLire().map(x=>{let s=0;for(const m of mots(x.q+' '+x.r))if(q.has(m))s++;return[s,x]}).filter(x=>x[0]>1).sort((a,b)=>b[0]-a[0]).slice(0,n).map(x=>x[1]);
}
function memContexte(texte){
  const l=memLire(),pas=memRetrouver(texte);let s='';
  const projets=(M.lire('projets',[])||[]).map(p=>p&&p.nom).filter(Boolean).slice(-30);
  if(projets.length)s+='\nProjets de la personne : '+projets.join(', ')+'.';
  const sujets=l.slice(-25).map(x=>x.q.slice(0,70)).filter(Boolean);
  if(sujets.length)s+='\nDerniers sujets abordés : '+sujets.join(' | ')+'.';
  if(pas.length)s+='\nSouvenirs liés à la demande actuelle :\n'+pas.map(x=>'- ['+new Date(x.d).toLocaleDateString('fr-FR')+(x.a&&x.a!=='clipia'?', avec '+x.a:'')+'] « '+x.q.slice(0,160)+' » → '+x.r.slice(0,220)).join('\n');
  return s?'\n\nMÉMOIRE (tu te souviens de tout, utilise-la naturellement) :'+s:'';
}
/* branchement sur Clipia : tout échange est archivé, et la mémoire entre dans ses consignes */
if(typeof systeme==='function'){const _sys=systeme;systeme=function(agent,prof,voix){let s=_sys.apply(this,arguments);if(!prof)try{s+=memContexte(window._entreeCourante||'')}catch(e){}return s}}
if(typeof traiter==='function'){const _tr=traiter;traiter=async function(texte){window._entreeCourante=texte;const r=await _tr.apply(this,arguments);try{memAjouter(E.agentActif||'clipia',texte,r&&r.texte)}catch(e){}return r}}
/* ═══ 6. CONVERSATION AVEC UN AGENT ═════════════════════════════════════ */
const convLire=id=>M.lire('eq.conv.'+id,[]);
const convEcrire=(id,l)=>M.ecrire('eq.conv.'+id,l.slice(-300));
const journal=id=>M.lire('eq.journal.'+id,[]);
function noterJournal(id,texte){const l=journal(id);l.push({d:Date.now(),t:String(texte).slice(0,300)});M.ecrire('eq.journal.'+id,l.slice(-200))}
const etatLocal={};/* id → 'travaille' | 'repos' | 'erreur' */
function majPoints(){$$('#equipe9 [data-pt]').forEach(p=>{p.className='pt '+(etatLocal[p.dataset.pt]||'')})}

function consignesAgent(a){
  const autres=AGENTS9.filter(x=>x.id!==a.id).map(x=>x.nom+' ('+x.role+')').join(', ');
  return `${a.perso} Tu fais partie de l'équipe Clipia X10 Ultra : ${autres}. Tu parles français, simplement, en phrases courtes, comme au téléphone. `+
   (a.id==='kiera'||a.id==='clipia'?`Quand on te confie une mission, réponds d'abord en une phrase, puis donne le plan sous forme de lignes « Nom de l'agent : tâche précise », une par agent concerné, dans l'ordre. `:`Quand on te confie une mission, dis ce que tu fais, étape par étape, et ce que tu attends des autres. `)+
   `Rien n'est envoyé (mail, publication, paiement) sans la validation de la personne.`+memContexte('');
}
async function repondreLocal(a,texte){
  const hist=convLire(a.id).slice(-12).map(m=>({role:m.moi?'user':'assistant',content:m.t}));
  const r=await llm([{role:'system',content:consignesAgent(a)+memContexte(texte)},...hist,{role:'user',content:texte}]);
  return r.texte;
}
/* répartit un plan « Nom : tâche » dans le journal de chaque agent */
function repartir(plan){
  let n=0;for(const l of String(plan).split('\n')){const m=l.match(/^\s*[-•*\d.)]*\s*\**([A-Za-zÀ-ÿ]+)\**\s*[:–-]\s*(.+)$/);if(!m)continue;
    const ag=AGENTS9.find(x=>x.nom.toLowerCase()===m[1].toLowerCase());if(!ag)continue;noterJournal(ag.id,'Mission reçue de Kiera : '+m[2]);etatLocal[ag.id]='travaille';n++;
    setTimeout(()=>{etatLocal[ag.id]='repos';majPoints()},8000+Math.random()*8000)}
  majPoints();return n;
}

let _agentOuvert=null,_appel=false;
/* ═══ PIÈCES JOINTES (10.6) : documents, photos, vidéos, sons… envoyés aux agents ═══ */
const icoPj=t=>/^image\//.test(t)?'🖼':/^video\//.test(t)?'🎬':/^audio\//.test(t)?'🎵':/pdf/.test(t)?'📕':'📄';
const taillePj=n=>n>1e6?(n/1e6).toFixed(1)+' Mo':Math.max(1,Math.round(n/1e3))+' Ko';
/* miniature légère pour l'historique (les fichiers eux-mêmes ne sont pas gardés dans l'appareil) */
function resumePj(f){return new Promise(ok=>{const r={nom:f.name,type:f.type||'',taille:f.size};
  if(!/^image\//.test(f.type))return ok(r);const u=URL.createObjectURL(f),im=new Image();
  im.onload=()=>{try{const k=Math.min(1,160/Math.max(im.width,im.height)),c=document.createElement('canvas');c.width=im.width*k;c.height=im.height*k;c.getContext('2d').drawImage(im,0,0,c.width,c.height);r.mini=c.toDataURL('image/jpeg',.6)}catch(e){}URL.revokeObjectURL(u);ok(r)};
  im.onerror=()=>{URL.revokeObjectURL(u);ok(r)};im.src=u})}
function vuePj(pj){const d=document.createElement('div');d.className='eqpj';
  d.innerHTML=pj.map(x=>x.mini?`<img src="${x.mini}" alt="${esc(x.nom)}" title="${esc(x.nom)}">`:`<span class="eqpjC">${icoPj(x.type)} ${esc(x.nom)} · ${taillePj(x.taille)}${x.url?` · <a href="${esc(x.url)}" target="_blank" rel="noopener">ouvrir</a>`:''}</span>`).join('');return d}
/* ce que l'agent reçoit : fichiers déposés sur sa machine (si reliée), contenu des textes, description du reste */
async function textePj(fichiers,ag){
  const L=[];
  for(const f of fichiers){
    let ligne=`- ${f.name} (${f.type||'fichier'}, ${taillePj(f.size)})`;
    if(awsPret(ag)){try{const fd=new FormData();fd.append('fichier',f,f.name);
      const r=await fetch(awsUrl('/api/televerser',ag),{method:'POST',headers:{authorization:'Bearer '+awsCfg(ag).code},body:fd});
      if(r.ok){const j=await r.json();ligne+=' — déposé sur ta machine : '+awsUrl(j.url||'',ag)}else ligne+=' — dépôt refusé ('+r.status+')'}catch(e){ligne+=' — dépôt impossible ('+e.message+')'}}
    if(/^text\/|json|csv|xml|markdown|html/.test(f.type)||/\.(txt|md|csv|json|html?|xml)$/i.test(f.name)){try{ligne+='\n  Contenu :\n'+(await f.text()).slice(0,6000)}catch(e){}}
    L.push(ligne)}
  return '\n\nPièces jointes :\n'+L.join('\n');
}
function pageAgent(id){
  racine().classList.add('on');
  const a=parId(id);if(!a)return;_agentOuvert=a.id;
  const C=$('#equipe9 .cont');
  C.innerHTML=`<div class="eqa" style="--c:${a.c}">
   <div class="haut"><button class="x" id="eqRet">←</button>${visage(a,74)}<div class="id"><b>${esc(a.nom)}</b><span>${esc(a.role)}</span></div>
    <div class="act"><button class="appel" id="eqAppel">📞 Appeler</button><button id="eqLive">🖥 Live</button></div></div>
   <div class="eqfil" id="eqFil"></div>
   <div class="aide" style="margin-bottom:4px">Exemples de projets : touche pour lancer, ${a.id==='kiera'||a.id==='clipia'?'je répartis le travail entre les agents':'Kiera répartit le travail'}.</div>
   <div class="eqex">${EXEMPLES.map((e,i)=>`<button data-ex="${i}">${esc(e.t)}</button>`).join('')}</div>
   <div class="eqin"><textarea id="eqZone" rows="1" placeholder="Donne une mission à ${esc(a.nom)}…"></textarea><button id="eqPj" aria-label="Joindre des fichiers (documents, photos, vidéos…)" title="Joindre des fichiers">📎</button><input type="file" id="eqPjF" multiple hidden><button id="eqMic" aria-label="Dicter : touche pour commencer, retouche pour finir">🎙</button><button class="tete" id="eqTete" aria-label="Parler en direct à ${esc(a.nom)}" style="--c:${a.c}">${visage(a,40)}</button><button class="p" id="eqEnv" aria-label="Envoyer">➤</button></div>
   <p class="aide" id="eqOu" style="margin:6px 2px 0">${pontPret()&&VERS_WR[a.id]?'<span class="eqok">● Relié à WebRénov Équipe</span> : la mission part dans le logiciel des agents. ':''}${awsPret(a.id)?'<span class="eqok">● Relié au serveur des agents sur AWS</span> : la mission part sur sa machine.':'Les agents travaillent ici avec ton cerveau. <a href="#" id="eqCfg" style="color:#42d7ff">Relier les machines AWS</a> pour qu\'ils travaillent seuls sur leur ordinateur.'}</p></div>`;
  const fil=$('#eqFil',C),zone=$('#eqZone',C);
  const bulle=(cl,t,pj)=>{const b=document.createElement('div');b.className='eqb '+cl;b.textContent=t;if(pj&&pj.length)b.appendChild(vuePj(pj));fil.appendChild(b);fil.scrollTop=fil.scrollHeight;return b};
  const histo=convLire(a.id);if(!histo.length)bulle('lui',`Bonjour, je suis ${a.nom}, ${a.role.toLowerCase()}. Quelle mission me confies-tu ?`);
  histo.forEach(m=>bulle(m.moi?'moi':'lui',m.t,m.pj));
  /* 📎 pièces jointes en attente d'envoi */
  let pjAttente=[];const pjZone=document.createElement('div');pjZone.className='eqpjA';$('.eqin',C).before(pjZone);
  const majPj=()=>{pjZone.innerHTML='';pjAttente.forEach((f,i)=>{const c=document.createElement('span');c.className='eqpjC';c.textContent=icoPj(f.type)+' '+f.name+' ✕';c.title='Retirer';c.onclick=()=>{pjAttente.splice(i,1);majPj()};pjZone.appendChild(c)})};
  $('#eqPj',C).onclick=()=>$('#eqPjF',C).click();
  $('#eqPjF',C).onchange=e=>{pjAttente=pjAttente.concat([...e.target.files]).slice(0,10);e.target.value='';majPj()};
  $('#eqRet',C).onclick=()=>{finAppel();vueEquipe()};
  $('#eqLive',C).onclick=()=>pageLive(a.id);
  const cfg=$('#eqCfg',C);if(cfg)cfg.onclick=e=>{e.preventDefault();reglagesAws()};
  const envoyer=async(texte,parVoix)=>{
    texte=String(texte||'').trim();const fichiers=pjAttente;pjAttente=[];majPj();
    if(!texte&&!fichiers.length)return;zone.value='';if(!texte)texte='Voici '+(fichiers.length>1?'des fichiers':'un fichier')+' pour toi.';
    const pj=await Promise.all(fichiers.map(resumePj));
    const l=convLire(a.id);l.push({moi:1,t:texte,pj,d:Date.now()});convEcrire(a.id,l);bulle('moi',texte,pj);
    if(fichiers.length){noterJournal(a.id,'Reçu : '+fichiers.map(f=>f.name).join(', '));
      texte+=await textePj(fichiers,a.id)}
    const att=bulle('lui','…');etatLocal[a.id]='travaille';majPoints();noterJournal(a.id,'Mission : '+texte);
    let rep='';
    try{
      if(pontPret()&&VERS_WR[a.id]){
        att.textContent='Je transmets la mission à WebRénov Équipe…';
        await pontApi('ordre',{agent:VERS_WR[a.id],texte});
        rep='Mission transmise à '+(a.id==='clipia'||a.id==='kiera'?'Margaux, cheffe de WebRénov Équipe':a.nom+' dans WebRénov Équipe')+'. Je te tiens au courant ici.';att.textContent=rep;
        setTimeout(async()=>{try{const L=await pontApi('messages/'+VERS_WR[a.id]);const d=L.filter(x=>x.de!=='moi').slice(-1)[0];if(d&&_agentOuvert===a.id){bulle('lui',d.texte);noterJournal(a.id,d.texte)}}catch(e){}},6000);
      }else if(awsPret(a.id)){
        att.textContent='Je lance la mission sur ma machine…';
        await awsMission(`[${a.nom} — ${a.role}] ${texte}`,ev=>{
          const t=ev.texte||ev.message||ev.titre||ev.synthese||ev.resume||'';if(!t)return;
          noterJournal(a.id,t);att.textContent=(ev.type==='termine'?'✓ ':'')+t;rep=t;fil.scrollTop=fil.scrollHeight},a.id);
        rep=rep||'Mission terminée.';
      }else{rep=await repondreLocal(a,texte);att.textContent=rep}
      if(a.id==='kiera'||a.id==='clipia'){const n=repartir(rep);if(n)bulle('sys',`Plan transmis à ${n} agent${n>1?'s':''} : leur journal « Voir mon travail en live » est à jour.`)}
      etatLocal[a.id]='repos';
    }catch(e){rep='Je n\'ai pas pu travailler : '+e.message;att.textContent=rep;att.classList.add('eqko');etatLocal[a.id]='erreur'}
    majPoints();const l2=convLire(a.id);l2.push({t:rep,d:Date.now()});convEcrire(a.id,l2);memAjouter(a.id,texte,rep);noterJournal(a.id,rep.slice(0,200));
    if(parVoix||_appel)await direAgent(a,rep);
    if(_appel&&_agentOuvert===a.id)ecouterAppel(a,envoyer);
  };
  $('#eqEnv',C).onclick=()=>envoyer(zone.value);
  zone.onkeydown=e=>{if(e.key==='Enter'&&!e.shiftKey){e.preventDefault();envoyer(zone.value)}};
  $$('[data-ex]',C).forEach(b=>b.onclick=()=>{const ex=EXEMPLES[+b.dataset.ex];if(a.id==='kiera'||a.id==='clipia')envoyer(ex.m);else{zone.value=ex.m;zone.focus()}});
  /* 🎙 dicter dans la fenêtre de discussion */
  brancherMicro($('#eqMic',C),zone,t=>envoyer(t,true));
  /* tête de l'agent : conversation en direct (même chose que 📞) */
  $('#eqTete',C).onclick=()=>$('#eqAppel',C).click();
  /* 📞 appel : on parle à l'agent comme au téléphone, à tour de rôle */
  $('#eqAppel',C).onclick=()=>{if(_appel){finAppel();return}_appel=true;const b=$('#eqAppel',C);b.classList.add('en');b.textContent='⏹ Raccrocher';{const h=$('#eqTete',C);if(h)h.classList.add('on')}
    try{(window.ac&&ac())}catch(e){}direAgent(a,`Allô, c'est ${a.nom}. Je t'écoute.`).then(()=>{if(_appel)ecouterAppel(a,envoyer)})};
}
function finAppel(){_appel=false;{const h=document.getElementById('eqTete');if(h)h.classList.remove('on')}try{stopParole()}catch(e){}const b=$('#eqAppel');if(b){b.classList.remove('en');b.textContent='📞 Appeler'}}
async function ecouterAppel(a,envoyer){if(!_appel)return;const t=await ecouter();if(!_appel)return;if(!t){setTimeout(()=>ecouterAppel(a,envoyer),400);return}if(/^(au revoir|raccroche|fin de l'appel)/i.test(t)){await direAgent(a,'À bientôt !');finAppel();return}envoyer(t,true)}
/* reconnaissance vocale une fois (téléphone : moteur Android ; navigateur : Web Speech) */
function ecouter(){
  return new Promise(res=>{
    const f=window.__clipiaVoix;
    if(NATIF&&f&&NATIF.ecouter){const o=f.final,oe=f.erreur;const fin=t=>{f.final=o;f.erreur=oe;E.ecoute=false;res(t||'')};f.final=fin;f.erreur=()=>fin('');try{E.ecoute=true;NATIF.ecouter()}catch(e){fin('')}return}
    const R=window.SpeechRecognition||window.webkitSpeechRecognition;if(!R){toast('La dictée vocale n\'est pas disponible dans ce navigateur.');return res('')}
    const r=new R();r.lang='fr-FR';r.interimResults=false;r.maxAlternatives=1;let t='';
    r.onresult=e=>{t=e.results[0][0].transcript};r.onerror=()=>{};r.onend=()=>res(t);try{r.start()}catch(e){res('')}
  });
}
/* l'agent parle avec la voix de Clipia (ElevenLabs, Qwen ou téléphone), son visage s'anime */
function direAgent(a,texte){
  return new Promise(res=>{
    const v=$$('#equipe9 .eqa .eqv')[0];if(v)v.classList.add('parle');
    const fin=()=>{clearInterval(iv);clearTimeout(tm);if(v)v.classList.remove('parle');res()};
    let vu=false;const iv=setInterval(()=>{if(E.parle)vu=true;else if(vu)fin()},150);
    const tm=setTimeout(fin,Math.min(60000,2500+texte.length*90));
    try{parler(texte,{force:true})}catch(e){fin()}
    setTimeout(()=>{if(!vu&&!E.parle&&!E.voixActive)fin()},2500);
  });
}

/* ═══ 7. « VOIR MON TRAVAIL EN LIVE » ═══════════════════════════════════ */
let _liveIv=null;
function pageLive(id){
  racine().classList.add('on');
  const a=parId(id);if(!a)return;clearInterval(_liveIv);
  const C=$('#equipe9 .cont');
  C.innerHTML=`<div class="tete"><button class="x" id="lvRet">←</button><h1>${esc(a.nom)} · en direct</h1></div>
   <div class="eqlive" style="--c:${a.c}"><i class="ann"></i><div class="moni"><img id="lvImg" alt="" style="display:none"><div class="vide" id="lvVide">${awsPret(a.id)?'Connexion à la machine de '+esc(a.nom)+'…':'Pour voir l\'écran de '+esc(a.nom)+', relie le serveur des agents sur AWS (bouton ci-dessous). En attendant, voici son journal de travail ici.'}</div></div><div class="pied"></div></div>
   <h3 style="margin:10px 0 6px">Ce que fait ${esc(a.nom)}</h3><div class="eqjr" id="lvJ"></div>
   <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px"><button class="x" id="lvParler">💬 Lui parler</button>${awsPret(a.id)?'':'<button class="x" id="lvCfg">☁️ Relier les machines AWS</button>'}</div>`;
  $('#lvRet',C).onclick=()=>{clearInterval(_liveIv);vueEquipe()};$('#lvParler',C).onclick=()=>{clearInterval(_liveIv);pageAgent(a.id)};
  const cfg=$('#lvCfg',C);if(cfg)cfg.onclick=()=>{clearInterval(_liveIv);reglagesAws()};
  const J=$('#lvJ',C),img=$('#lvImg',C),vide=$('#lvVide',C);
  const ligne=(d,t)=>`<div><time>${new Date(d).toLocaleTimeString('fr-FR',{hour:'2-digit',minute:'2-digit'})}</time>${esc(t)}</div>`;
  const maj=async()=>{
    if(!C.isConnected||!$('#lvJ'))return clearInterval(_liveIv);
    let evts=journal(a.id).map(x=>({d:x.d,t:x.t}));
    if(awsPret(a.id)){
      try{const s=await awsJson('/api/agents/activite',a.id);const ev=(s.evenements||[]).filter(e=>awsPropre(a.id)||a.id==='clipia'||a.id==='kiera'||String(e.texte||e.titre||'').toLowerCase().includes(a.nom.toLowerCase())).slice(-60);
        evts=evts.concat(ev.map(e=>({d:Date.parse(e.t)||Date.now(),t:(e.agent?'['+e.agent+'] ':'')+(e.texte||e.titre||e.type)})));
        const ag=(s.agents||[]).find(x=>x.statut==='travaille');etatLocal[a.id]=ag?'travaille':'repos';
        img.src=awsUrl('/api/ordi/apercu.png',a.id)+'?k='+encodeURIComponent(awsCfg(a.id).code)+'&t='+Date.now();
      }catch(e){vide.textContent='Machine injoignable : '+e.message}
    }
    evts.sort((x,y)=>x.d-y.d);J.innerHTML=evts.length?evts.slice(-80).map(x=>ligne(x.d,x.t)).join(''):'<span class="aide">Pas encore de travail : confie-lui une mission.</span>';J.scrollTop=J.scrollHeight;
  };
  img.onload=()=>{img.style.display='block';vide.style.display='none'};img.onerror=()=>{img.style.display='none';vide.style.display='flex';if(awsPret(a.id))vide.textContent='La machine répond, mais son écran n\'est pas encore partagé (Chromium à installer sur le serveur). Le journal ci-dessous est en direct.'};
  maj();_liveIv=setInterval(maj,3000);
}

/* ═══ 8. RÉGLAGE : MACHINES DES AGENTS SUR AWS ══════════════════════════ */
function reglagesAws(){
  racine().classList.add('on');
  const c=awsCfg(),C=$('#equipe9 .cont');
  C.innerHTML=`<div class="tete"><button class="x" id="awRet">←</button><h1>☁️ Machines des agents sur AWS</h1></div>
   <p class="aide">Tes 9 agents peuvent travailler seuls sur le serveur Clipia que tu as installé sur AWS (EC2, région Paris). Colle son adresse (https://…) et son code d'accès à 16 chiffres (journal système de l'instance EC2). Le code reste sur cet appareil.</p>
   <div class="eqchamp"><label>Adresse du serveur</label><input id="awU" placeholder="https://…sslip.io" value="${esc(c.url)}" autocomplete="off"></div>
   <div class="eqchamp"><label>Code d'accès</label><input id="awC" type="password" placeholder="16 chiffres" value="${esc(c.code)}" autocomplete="off"></div>
   <div style="display:flex;gap:8px"><button class="x" id="awT">Tester et enregistrer</button>${c.url?'<button class="x" id="awS">Délier</button>':''}</div><p class="aide" id="awR"></p>
   <h3 style="margin:16px 0 4px">Une machine par agent (facultatif)</h3>
   <p class="aide">Si chaque agent a sa propre machine, mets ici son adresse et son code. Un agent sans adresse utilise le serveur commun ci-dessus.</p>
   ${AGENTS9.map(x=>{const m=M.lire('agentsAws.'+x.id,{});return `<details class="awA" style="border:1px solid #2b3a7a;border-radius:12px;padding:6px 10px;margin:6px 0"><summary style="cursor:pointer"><b style="color:${x.c}">${esc(x.nom)}</b> <span class="aide" data-aws-et="${x.id}">${m.url?'● sa machine : '+esc(m.url):'serveur commun'}</span></summary>
     <div class="eqchamp"><label>Adresse de la machine de ${esc(x.nom)}</label><input data-aws-u="${x.id}" placeholder="https://…sslip.io" value="${esc(m.url||'')}" autocomplete="off"></div>
     <div class="eqchamp"><label>Code d'accès</label><input data-aws-c="${x.id}" type="password" placeholder="16 chiffres" value="${esc(m.code||'')}" autocomplete="off"></div>
     <div style="display:flex;gap:8px"><button class="x" data-aws-t="${x.id}">Tester et enregistrer</button>${m.url?`<button class="x" data-aws-s="${x.id}">Retirer</button>`:''}</div><p class="aide" data-aws-r="${x.id}"></p></details>`}).join('')}`;
  $$('[data-aws-t]',C).forEach(b=>b.onclick=async()=>{const id=b.dataset.awsT,u=$(`[data-aws-u="${id}"]`,C).value.trim(),k=$(`[data-aws-c="${id}"]`,C).value.trim(),R=$(`[data-aws-r="${id}"]`,C);
    if(!/^https:\/\//.test(u)){R.innerHTML='<span class="eqko">L\'adresse doit commencer par https://</span>';return}
    M.ecrire('agentsAws.'+id,{url:u,code:k});$(`[data-aws-et="${id}"]`,C).textContent='● sa machine : '+u;R.textContent='Je teste…';
    try{await awsJson('/api/agents/activite',id);R.innerHTML='<span class="eqok">✓ Machine reliée.</span>'}catch(e){R.innerHTML='<span class="eqko">'+esc(e.message)+'</span> (enregistrée quand même)'}});
  $$('[data-aws-s]',C).forEach(b=>b.onclick=()=>{M.ecrire('agentsAws.'+b.dataset.awsS,{});reglagesAws()});
  $('#awRet',C).onclick=vueEquipe;
  const s=$('#awS',C);if(s)s.onclick=()=>{M.ecrire('agentsAws',{});vueEquipe()};
  $('#awT',C).onclick=async()=>{const u=$('#awU',C).value.trim(),k=$('#awC',C).value.trim(),R=$('#awR',C);
    if(!/^https:\/\//.test(u)){R.innerHTML='<span class="eqko">L\'adresse doit commencer par https://</span>';return}
    M.ecrire('agentsAws',{url:u,code:k});R.textContent='Je teste…';
    try{const s=await awsJson('/api/agents/activite');R.innerHTML=`<span class="eqok">✓ Serveur relié : ${(s.agents||[]).length} agent(s) vus.</span>`}
    catch(e){R.innerHTML='<span class="eqko">'+esc(e.message)+'</span> (enregistré quand même : tu pourras réessayer)'}};
}


/* ═══ 9b. WEBRÉNOV ÉQUIPE DEPUIS CLIPIA : état, projets, prospection ═══ */
async function vueWebrenov(){
  racine().classList.add('on');
  const C=$('#equipe9 .cont'),c=pontCfg();
  C.innerHTML=`<div class="tete"><button class="x" id="wrRet">←</button><h1>🔗 WebRénov Équipe</h1></div>
   <p class="aide">Lance WebRénov Équipe sur ton ordinateur, puis colle ici le jeton créé dans WebRénov Équipe → Réglages → Relier les applications. Ouvre Clipia dans le navigateur du même ordinateur (le téléphone ne peut pas joindre ton PC sans tunnel).</p>
   <div class="eqchamp"><label>Adresse</label><input id="wrU" value="${esc(c.url)}"></div>
   <div class="eqchamp"><label>Jeton de liaison</label><input id="wrJ" type="password" placeholder="wr_…" value="${esc(pontJeton())}" autocomplete="off"></div>
   <div style="display:flex;gap:8px;flex-wrap:wrap"><button class="x" id="wrT">Relier</button></div><p class="aide" id="wrR"></p><div id="wrE"></div>`;
  $('#wrRet',C).onclick=vueEquipe;
  const R=$('#wrR',C),Z=$('#wrE',C);
  const afficher=async()=>{
    try{const e=await pontApi('etat'),pr=e.prospection||{},et=pr.etats||{};
      R.innerHTML=`<span class="eqok">✓ Relié à WebRénov Équipe ${esc(e.version||'')}</span>`;
      Z.innerHTML=`<h3>L'équipe</h3><p>${(e.agents||[]).map(x=>esc(x.nom)).join(', ')}</p>
       <p>${(e.projets||[]).length} projet(s) · ${pr.total|0} fiche(s) de prospection · ${(et['mail prêt']|0)} mail(s) prêt(s) · ${(et['envoyé']|0)} envoyé(s)</p>
       <h3>Nouveau projet</h3><div class="eqchamp"><input id="wrP" placeholder="Nom de l'entreprise ou du projet"></div><div class="eqchamp"><input id="wrS" placeholder="Secteur (facultatif)"></div>
       <div style="display:flex;gap:8px;flex-wrap:wrap"><button class="x" id="wrC">Créer le projet avec les agents</button><button class="x" id="wrI">Importer les maquettes Flize</button><button class="x" id="wrM">✉️ Composer un mail de prospection</button></div><p class="aide" id="wrR2"></p>`;
      const R2=$('#wrR2',Z);
      $('#wrC',Z).onclick=async()=>{try{const r=await pontApi('projet',{nom:$('#wrP',Z).value.trim(),secteur:$('#wrS',Z).value.trim(),notes:'Créé depuis Clipia X10 Ultra',avec_agents:true});R2.innerHTML='<span class="eqok">Projet n° '+esc(String(r.id))+' créé.</span>';memAjouter('kiera','Nouveau projet WebRénov : '+$('#wrP',Z).value,'Projet créé')}catch(x){R2.innerHTML='<span class="eqko">'+esc(x.message)+'</span>'}};
      $('#wrI',Z).onclick=async()=>{try{const r=await pontApi('prospection/importer',{campagne:'flize'});R2.innerHTML=`<span class="eqok">${r.nouveaux|0} maquette(s) importée(s) (${r.total|0} dans la campagne).</span>`}catch(x){R2.innerHTML='<span class="eqko">'+esc(x.message)+'</span>'}};
      $('#wrM',Z).onclick=()=>composerMail();
    }catch(x){R.innerHTML='<span class="eqko">'+esc(x.message)+'</span>'}
  };
  $('#wrT',C).onclick=()=>{M.ecrire('pontWR',{url:$('#wrU',C).value.trim()||'http://localhost:8766'});E.cles.webrenov=$('#wrJ',C).value.trim();sauver();afficher()};
  if(pontPret())afficher();
}

/* ═══ 9c. MAIL DE PROSPECTION COMPLET (aperçu, lien du nouveau site, audit, prix) — rien ne part sans toi ═══ */
const PRIX_SITE='299,90 €',PRIX_MAINT='59,90 € par mois';
function mailHtml(d){
  const defauts=d.audit.split('\n').map(x=>x.replace(/^[-•*\s]+/,'').trim()).filter(Boolean);
  return `<div style="font-family:Arial,sans-serif;max-width:620px;margin:auto;color:#1b1f3a">
  <p>Bonjour${d.contact?' '+esc(d.contact):''},</p>
  <p>J'ai étudié le site de <b>${esc(d.entreprise||'votre entreprise')}</b>${d.site?' (<a href="'+esc(d.site)+'">'+esc(d.site)+'</a>)':''} et je vous ai préparé une nouvelle version, plus moderne, rapide et adaptée au téléphone.</p>
  ${d.apercu?`<p style="text-align:center"><a href="${esc(d.nouveau||d.apercu)}"><img src="${esc(d.apercu)}" alt="Aperçu du nouveau site" style="max-width:100%;border-radius:10px;border:1px solid #ccd"></a></p>`:''}
  ${d.nouveau?`<p style="text-align:center"><a href="${esc(d.nouveau)}" style="display:inline-block;background:#7c5cff;color:#fff;padding:12px 20px;border-radius:999px;text-decoration:none;font-weight:bold">Voir votre nouveau site</a></p>`:''}
  ${defauts.length?`<h3 style="color:#7c5cff">L'audit de votre site actuel</h3><ol>${defauts.map(x=>'<li>'+esc(x)+'</li>').join('')}</ol><p>Tous ces défauts sont corrigés dans la nouvelle version.</p>`:''}
  <h3 style="color:#7c5cff">L'offre</h3><ul><li>Création du nouveau site, prêt à mettre en ligne : <b>${PRIX_SITE}</b></li><li>Maintenance et mises à jour : <b>${PRIX_MAINT}</b>, sans engagement</li></ul>
  <p>Je reste disponible pour en parler quand vous voulez.</p>
  <p>Bien cordialement,<br>${(d.signature||'').split('\n').map(esc).join('<br>')}</p></div>`;
}
function mailTexte(d){
  const defauts=d.audit.split('\n').map(x=>x.replace(/^[-•*\s]+/,'').trim()).filter(Boolean);
  return `Bonjour${d.contact?' '+d.contact:''},\n\nJ'ai étudié le site de ${d.entreprise||'votre entreprise'}${d.site?' ('+d.site+')':''} et je vous ai préparé une nouvelle version, plus moderne, rapide et adaptée au téléphone.\n${d.nouveau?'\nVoir votre nouveau site : '+d.nouveau+'\n':''}${defauts.length?'\nL\'audit de votre site actuel :\n'+defauts.map((x,i)=>(i+1)+'. '+x).join('\n')+'\nTous ces défauts sont corrigés dans la nouvelle version.\n':''}\nL'offre :\n- Création du nouveau site, prêt à mettre en ligne : ${PRIX_SITE}\n- Maintenance et mises à jour : ${PRIX_MAINT}, sans engagement\n\nJe reste disponible pour en parler quand vous voulez.\n\nBien cordialement,\n${d.signature||''}`;
}
function composerMail(pre={}){
  racine().classList.add('on');
  const C=$('#equipe9 .cont'),b=M.lire('mailBrouillon',{}),d=Object.assign({entreprise:'',contact:'',email:'',site:'',nouveau:'',apercu:'',audit:'',signature:'M. Clin Fabrice\nFlize 08160\n07 51 88 06 50'},b,pre);
  const champ=(k,l,ph,t='text')=>`<div class="eqchamp"><label>${l}</label><input data-m="${k}" type="${t}" placeholder="${ph}" value="${esc(d[k]||'')}"></div>`;
  C.innerHTML=`<div class="tete"><button class="x" id="mcRet">←</button><h1>✉️ Mail de prospection</h1></div>
   <p class="aide">Préparé pour Kiera et l'équipe : aperçu, lien vers le nouveau site, audit complet et l'offre (site ${PRIX_SITE}, maintenance ${PRIX_MAINT}). Rien n'est envoyé sans ta validation.</p>
   ${champ('entreprise','Entreprise','Garage Martin')}${champ('contact','Nom du contact (facultatif)','M. Martin')}${champ('email','Son adresse mail','contact@garage-martin.fr','email')}
   ${champ('site','Site actuel','https://…','url')}${champ('nouveau','Lien du nouveau site (maquette)','https://…','url')}${champ('apercu','Image d\'aperçu (lien)','https://…/apercu.png','url')}
   <div class="eqchamp"><label>Audit : un défaut par ligne</label><textarea data-m="audit" rows="6" style="width:100%;border-radius:12px;border:1px solid #2b3a7a;background:#0b0f2e;color:#eef0ff;padding:10px;font:inherit">${esc(d.audit)}</textarea></div>
   <div style="display:flex;gap:8px;flex-wrap:wrap"><button class="x" id="mcAudit">🔍 Audit par Inès</button><button class="x" id="mcVoir">👁 Aperçu</button><button class="x" id="mcCopie">📋 Copier</button><button class="x" id="mcOuvrir">📧 Ouvrir dans ma messagerie</button>${pontPret()?'<button class="x" id="mcPaul">📨 Confier à Paul (WebRénov)</button>':''}</div>
   <div class="eqchamp"><label>Signature</label><textarea data-m="signature" rows="3" style="width:100%;border-radius:12px;border:1px solid #2b3a7a;background:#0b0f2e;color:#eef0ff;padding:10px;font:inherit">${esc(d.signature)}</textarea></div>
   <p class="aide" id="mcR"></p><div id="mcApercu" style="background:#fff;border-radius:14px;padding:14px;margin-top:8px;display:none"></div>`;
  const lire=()=>{const x={};$$('[data-m]',C).forEach(i=>x[i.dataset.m]=i.value.trim());M.ecrire('mailBrouillon',x);return x};
  const R=$('#mcR',C),AP=$('#mcApercu',C);
  $('#mcRet',C).onclick=vueEquipe;
  $('#mcVoir',C).onclick=()=>{AP.innerHTML=mailHtml(lire());AP.style.display='block';AP.scrollIntoView({behavior:'smooth'})};
  $('#mcCopie',C).onclick=async()=>{const x=lire();try{await navigator.clipboard.write([new ClipboardItem({'text/html':new Blob([mailHtml(x)],{type:'text/html'}),'text/plain':new Blob([mailTexte(x)],{type:'text/plain'})})]);R.innerHTML='<span class="eqok">Copié avec la mise en forme : colle-le dans ta messagerie.</span>'}catch(e){try{await navigator.clipboard.writeText(mailTexte(x));R.innerHTML='<span class="eqok">Texte copié.</span>'}catch(e2){R.textContent='Copie impossible ici.'}}};
  $('#mcOuvrir',C).onclick=()=>{const x=lire();location.href='mailto:'+encodeURIComponent(x.email)+'?subject='+encodeURIComponent('Votre nouveau site, '+(x.entreprise||''))+'&body='+encodeURIComponent(mailTexte(x))};
  $('#mcAudit',C).onclick=async()=>{const x=lire();if(!x.site){R.innerHTML='<span class="eqko">Indique d\'abord le site actuel.</span>';return}R.textContent='Inès prépare l\'audit…';
    try{const r=await llm([{role:'system',content:parId('ines').perso+' Réponds uniquement par une liste de 6 à 10 défauts concrets, un par ligne, sans numéro, du plus grave au moins grave. Si tu ne peux pas voir le site, liste les points à vérifier en priorité pour ce type de site, en le disant au début.'},{role:'user',content:'Site à auditer : '+x.site+(x.entreprise?' ('+x.entreprise+')':'')}]);
      $('[data-m="audit"]',C).value=r.texte.trim();lire();R.innerHTML='<span class="eqok">Audit ajouté : relis-le avant d\'envoyer.</span>';noterJournal('ines','Audit préparé : '+x.site)}catch(e){R.innerHTML='<span class="eqko">'+esc(e.message)+'</span>'}};
  const pl=$('#mcPaul',C);if(pl)pl.onclick=async()=>{const x=lire();try{await pontApi('ordre',{agent:'paul',texte:'Prépare ce mail de prospection pour '+(x.entreprise||'')+' <'+x.email+'>, sans l\'envoyer avant ma validation :\n\n'+mailTexte(x)});R.innerHTML='<span class="eqok">Confié à Paul dans WebRénov Équipe (en attente de ta validation).</span>';noterJournal('paul','Mail préparé pour '+(x.entreprise||x.email))}catch(e){R.innerHTML='<span class="eqko">'+esc(e.message)+'</span>'}};
}

/* ═══ 9. ÉCRAN DE L'ÉQUIPE ══════════════════════════════════════════════ */
let _envEq=null;
function racine(){
  let R=$('#equipe9');if(R)return R;
  R=document.createElement('div');R.id='equipe9';R.innerHTML='<canvas class="env"></canvas><div class="cont"></div>';document.body.appendChild(R);
  _envEq=environnement($('canvas.env',R),{visible:()=>R.classList.contains('on'),cy:.22});
  return R;
}
function vueEquipe(){
  const R=racine();R.classList.add('on');clearInterval(_liveIv);_agentOuvert=null;
  const C=$('.cont',R);
  C.innerHTML=`<div class="tete"><h1>👥 Mon équipe de 9 agents</h1><button class="x" id="eqMail" title="Mail de prospection">✉️</button><button class="x" id="eqWr" title="WebRénov Équipe">🔗</button><button class="x" id="eqAws" title="Machines AWS">☁️</button><button class="x" id="eqX">✕</button></div>
   <p class="aide">Touche un agent pour lui parler, l'appeler ou lui confier une mission. Clipia supervise, Kiera répartit le travail. ${awsPret()?'<span class="eqok">● Machines AWS reliées</span> ':''}${pontPret()?'<span class="eqok">● WebRénov Équipe relié</span>':''}</p>
   <div class="eqg">${AGENTS9.map(a=>`<div class="eqc ${a.id==='clipia'?'chef':''}" data-ag="${a.id}">${visage(a,a.id==='clipia'?120:92)}<b class="n">${esc(a.nom)}</b><small>${esc(a.role)}</small>${ecranLive(a)}</div>`).join('')}</div>`;
  $('#eqX',C).onclick=()=>{R.classList.remove('on');finAppel()};
  $('#eqAws',C).onclick=reglagesAws;$('#eqWr',C).onclick=vueWebrenov;$('#eqMail',C).onclick=()=>composerMail();
  $$('[data-live]',C).forEach(b=>b.onclick=e=>{e.stopPropagation();pageLive(b.dataset.live)});
  $$('[data-ag]',C).forEach(c=>c.onclick=()=>pageAgent(c.dataset.ag));
  majPoints();
}
/* accès : tiroir, onglet Agents, et commande vocale « ouvre mon équipe » */
if(window.OUTILS_PLUS&&!OUTILS_PLUS.some(o=>o.id==='equipe9'))OUTILS_PLUS.splice(0,0,{id:'equipe9',ico:'👥',nom:'Mon équipe de 9 agents',ouvrir:vueEquipe});
try{if(window.PLUS&&PLUS.majTiroir)PLUS.majTiroir()}catch(e){}
function bandeauAgents(){
  const p=document.getElementById('pAgents');if(!p||p.querySelector('#eqBandeau'))return;
  const d=document.createElement('div');d.id='eqBandeau';d.style.cssText='margin-bottom:14px;padding:12px;border-radius:16px;border:1px solid #42d7ff66;background:#0b0f2ecc;cursor:pointer;display:flex;align-items:center;gap:12px';
  d.innerHTML=`<div style="display:flex">${AGENTS9.slice(0,5).map((a,i)=>`<div style="margin-left:${i?-14:0}px">${visage(a,48)}</div>`).join('')}</div><div style="flex:1"><b>👥 Mon équipe de 9 agents</b><br><span class="aide">Clipia, Kiera, Atlas, Hugo, Inès, Léo, Nina, Paul, Camille : parle-leur, appelle-les, vois-les travailler.</span></div>`;
  d.onclick=vueEquipe;p.prepend(d);
}
setInterval(bandeauAgents,1200);

/* ═══ 10. INSTALLATION : BOÎTE MAIL OBLIGATOIRE + AUTORISATIONS ═════════ */
const FOURNISSEURS_MAIL=[['gmail','Gmail (Google)'],['outlook','Outlook / Hotmail (Microsoft)'],['yahoo','Yahoo Mail'],['icloud','iCloud Mail'],['orange','Orange'],['free','Free'],['sfr','SFR'],['laposte','La Poste'],['ovh','OVH'],['proton','Proton Mail (avec Bridge)'],['ionos','IONOS'],['gandi','Gandi'],['autre','Autre (SMTP)']];
const mailCfg=()=>Object.assign({fournisseur:'',adresse:'',ok:false},M.lire('boiteMail',{}));
const AUTOS=[['souris','🖱 Souris','Les agents peuvent déplacer la souris et cliquer.'],['clavier','⌨️ Clavier','Les agents peuvent taper du texte et des raccourcis.'],['ordinateur','🖥 Ordinateur','Les agents peuvent voir l\'écran et piloter l\'ordinateur.'],['logiciels','🚀 Ouvrir les logiciels','Les agents peuvent ouvrir et utiliser tes logiciels.'],['tous','👥 Tous les agents','Les 9 agents ont la permission de travailler avec tes logiciels (sinon : Atlas seul).']];
const autosLire=()=>Object.assign({souris:false,clavier:false,ordinateur:false,logiciels:false,tous:false},M.lire('autorisations',{}));
/* les autorisations deviennent un mode de contrôle du Clipia AI Hub (si l'ordinateur est relié) */
async function appliquerAutorisations(){
  const a=autosLire(),mode=(a.souris&&a.clavier&&a.ordinateur&&a.logiciels)?'total':(a.logiciels||a.ordinateur)?'createur':'prudent';
  if(!(window.PLUS&&PLUS.hubApi))return mode;
  const ids=a.tous?AGENTS9.map(x=>x.id):['clipia','atlas'];
  for(const id of ids){try{await PLUS.hubApi('/api/controle/modes',{method:'POST',corps:{agent:id,mode}})}catch(e){break}}
  return mode;
}
function blocMail(d,onValide){
  const c=mailCfg();
  d.innerHTML=`<p class="doux">Tes agents (Paul surtout) écrivent et envoient tes mails de prospection et de suivi. Le mot de passe d'application est <b>facultatif</b> : sans lui, Clipia prépare le mail et ton appli mail l'envoie.</p>
   <div class="champ"><label>Ta messagerie</label><select id="mlF">${FOURNISSEURS_MAIL.map(([k,l])=>`<option value="${k}" ${c.fournisseur===k?'selected':''}>${l}</option>`).join('')}</select></div>
   <div id="mlG" style="display:none"><button class="btn p" id="mlGo" type="button">Se connecter avec Google</button><p class="aide">Facultatif : autorise Gmail (lecture et envoi). Sinon, ton appli mail envoie. Rien ne part sans ta validation.</p></div>
   <div class="champ"><label>Ton adresse mail</label><input id="mlA" type="email" placeholder="toi@exemple.fr" value="${esc(c.adresse)}" autocomplete="email"></div>
   <div class="champ" id="mlPw"><label>Mot de passe d'application (facultatif)</label><input id="mlK" type="password" placeholder="mot de passe d'application" autocomplete="off"><span class="aide">Rangé dans ton 🔐 Coffre-fort. Les messageries demandent un « mot de passe d'application » (Outlook, Yahoo, iCloud…), pas ton mot de passe habituel.</span></div>
   <p class="aide" id="mlR">${c.ok?'<span class="ok">✓ Boîte mail reliée : '+esc(c.adresse)+'</span>':''}</p>`;
  const F=$('#mlF',d),G=$('#mlG',d),A=$('#mlA',d),K=$('#mlK',d),R=$('#mlR',d),PW=$('#mlPw',d);
  const majF=()=>{const g=F.value==='gmail';G.style.display=g?'block':'none';PW.style.display=g?'none':'block'};majF();F.onchange=majF;
  const valider=()=>{const f=F.value,ad=A.value.trim();
    /* 10.6 : plus de blocage. Une adresse valable suffit ; sans mot de passe ni connexion Google, l'envoi passe par l'appli mail du téléphone. */
    const ok=/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(ad);
    if(ok){if(f!=='gmail'&&K.value.trim()){try{E.cles['mail_'+f]=K.value.trim();sauver()}catch(e){}}const cle=f!=='gmail'&&(!!K.value.trim()||!!M.lire('boiteMail',{}).cle);
      M.ecrire('boiteMail',{fournisseur:f,adresse:ad,ok:true,cle,envoi:cle||(f==='gmail'&&M.lire('goog.tok',null))?'direct':'appli'});R.innerHTML='<span class="ok">✓ Boîte mail reliée : '+esc(ad)+'</span>'}
    else R.innerHTML=ad?'<span class="aide">Vérifie l\'adresse (exemple : toi@gmail.com).</span>':'';
    onValide&&onValide(ok);return ok};
  A.onchange=valider;A.oninput=()=>{if(/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(A.value.trim()))valider()};K.onchange=valider;
  $('#mlGo',d).onclick=async()=>{try{if(window.Google&&Google.connecter)await Google.connecter();else toast('Connexion Google : ouvre Réglages → Google.')}catch(e){toast(esc(e.message))}setTimeout(()=>{const t=M.lire('goog.tok',{});if(t.email&&!A.value)A.value=t.email;valider()},1500)};
  return valider;
}
function blocAutos(d){
  const a=autosLire();
  d.innerHTML=`<p class="doux">Choisis ce que tes agents ont le droit de faire sur ton ordinateur. Tu pourras tout changer plus tard, et il y a toujours un arrêt d'urgence. Les gestes dangereux (supprimer, terminal) te sont toujours demandés.</p>
   ${AUTOS.map(([k,t,s])=>`<div class="carte-m ${a[k]?'on':''}" data-au="${k}" role="checkbox" aria-checked="${a[k]}" style="cursor:pointer"><span class="r"></span><div><b>${t} : <span data-aut="${k}">${a[k]?'autorisé':'non autorisé'}</span></b><span>${s}</span></div></div>`).join('')}
   <p class="aide" id="auR"></p>`;
  $$('[data-au]',d).forEach(c=>c.onclick=async()=>{const x=autosLire();x[c.dataset.au]=!x[c.dataset.au];M.ecrire('autorisations',x);c.classList.toggle('on',x[c.dataset.au]);c.setAttribute('aria-checked',x[c.dataset.au]);$(`[data-aut="${c.dataset.au}"]`,d).textContent=x[c.dataset.au]?'autorisé':'non autorisé';
    const m=await appliquerAutorisations();const R=$('#auR',d);if(R)R.textContent='Mode de contrôle : '+({prudent:'prudent',createur:'créateur',total:'contrôle total'}[m])+(window.PLUS&&PLUS.hubApi?'':' (appliqué dès que ton ordinateur sera relié)')});
}
/* étapes ajoutées dans l'installation, juste avant « Tout est prêt » (10.6 : rien n'est bloquant) */
const ETAPES_INST=[
  {k:'compte',t:'🚀 Connecte-toi',dit:'Connecte-toi avec Google, Facebook ou X, et on lance l\'installation.'},
  {k:'voix',t:'🗣 Ma voix',dit:'Choisis ma voix. Elles sont toutes libres et gratuites.'},
  {k:'montage',t:'🎬 Montage vidéo',dit:'Coche tes logiciels de montage vidéo.'},
  {k:'reseaux',t:'📲 Tes réseaux',dit:'Relie Facebook, TikTok et Instagram pour publier tes vidéos.'},
  {k:'autos',t:'🛡 Autorisations',dit:'Choisis ce que tes agents peuvent faire sur ton ordinateur.'}];
if(typeof assistant==='function'){
  const _as=assistant;
  assistant=function(n){
    const A=document.getElementById('assist');
    const etape=M.lire('etapeInst',0);
    if(n===6&&etape<ETAPES_INST.length&&!window._eqDansAssist){
      window._eqDansAssist=true;const E_=ETAPES_INST[etape],k=E_.k;
      A.classList.add('on');
      const tot=6+ETAPES_INST.length;
      A.innerHTML=`<div class="prog">${Array.from({length:tot+1},(_,i)=>`<i class="${i<=6+etape?'f':''}"></i>`).join('')}</div><h1>${E_.t}</h1><div class="corps" id="eqEtape"></div><div class="pied"><button class="btn" id="aRet">Retour</button>${k==='compte'?'<button class="btn" id="aPasse">Passer</button>':''}<button class="btn p" id="aSuiv">Suivant</button></div>`;
      const corps=$('#eqEtape',A),suiv=$('#aSuiv',A);
      const aller=d=>{const x=Math.max(0,etape+d);M.ecrire('etapeInst',x);window._eqDansAssist=false;if(d<0&&etape===0)return _as(5);if(x>=ETAPES_INST.length){if(window.PLUS&&PLUS.installerMontage)PLUS.installerMontage();return _as(6)}assistant(6)};
      suiv.onclick=()=>aller(1);$('#aRet',A).onclick=()=>aller(-1);const ps=$('#aPasse',A);if(ps)ps.onclick=()=>aller(1);
      const P=window.PLUS||{};
      if(k==='compte'&&P.blocCompte)P.blocCompte(corps,()=>aller(1));
      else if(k==='voix'&&P.blocVoix)P.blocVoix(corps);
      else if(k==='montage'&&P.blocMontage)P.blocMontage(corps);
      else if(k==='reseaux'&&P.blocReseaux)P.blocReseaux(corps);
      else if(k==='autos')blocAutos(corps);
      else return aller(1);
      try{if(typeof parler==='function'&&E.voixActive)parler(E_.dit)}catch(e){}
      return;
    }
    if(n<6&&!window._eqDansAssist)M.ecrire('etapeInst',0);
    return _as.apply(this,arguments);
  };
}
/* Réglages : mêmes blocs, à tout moment */
setInterval(()=>{const p=document.getElementById('pReglages');if(!p||!p.childElementCount||p.querySelector('#eqRegl'))return;
  const d=document.createElement('div');d.id='eqRegl';d.innerHTML='<h3>📧 Boîte mail des agents</h3><div id="eqRM"></div><h3>🛡 Autorisations des agents</h3><div id="eqRA"></div><h3>☁️ Machines des agents (AWS)</h3><button class="btn" id="eqRAws">Relier le serveur des agents sur AWS</button>';
  p.appendChild(d);blocMail($('#eqRM',d));blocAutos($('#eqRA',d));$('#eqRAws',d).onclick=()=>{vueEquipe();reglagesAws()}},1500);


/* ═══ 🎙 DICTÉE DANS TOUTES LES BARRES + TÊTE DE CLIPIA (13 déc.) ═══════════
   Toucher 🎙 : on dicte (le texte s'écrit dans la barre). Retoucher 🎙 : fin de la
   phrase, le message part. Tête de Clipia à côté : conversation en direct.      */
let _dic=null;
function dictee(surTexte){
  const ctl={actif:true,acc:'',part:'',fin:null};
  const tout=()=>(ctl.acc+' '+ctl.part).replace(/\s+/g,' ').trim();
  const fini=new Promise(r=>ctl.fin=r);
  try{if(E.conversation&&window.basculeConv)window.basculeConv()}catch(e){}
  try{stopParole()}catch(e){}
  const f=window.__clipiaVoix;
  if(NATIF&&f&&NATIF.ecouter){
    const sv={final:f.final,erreur:f.erreur,partiel:f.partiel,debut:f.debut};
    const rendre=()=>{Object.assign(f,sv);E.ecoute=false};
    f.debut=()=>{E.ecoute=true};
    f.partiel=t=>{ctl.part=t||'';surTexte(tout())};
    f.final=t=>{ctl.acc=(ctl.acc+' '+(t||'')).trim();ctl.part='';surTexte(tout());if(ctl.actif){setTimeout(()=>{if(ctl.actif)try{NATIF.ecouter()}catch(e){}},150)}else{rendre();ctl.fin(tout())}};
    f.erreur=c=>{if(c==='not-allowed'||c==='indisponible'){ctl.actif=false;rendre();toast(c==='not-allowed'?'Micro refusé : autorise-le dans les réglages Android.':'Installe « Services vocaux Google » pour dicter.');ctl.fin(tout());return}
      if(ctl.actif)setTimeout(()=>{if(ctl.actif)try{NATIF.ecouter()}catch(e){}},250);else{rendre();ctl.fin(tout())}};
    ctl.stop=()=>{ctl.actif=false;try{NATIF.stopEcoute()}catch(e){}setTimeout(()=>{if(f.final!==sv.final){rendre();ctl.fin(tout())}},1500);return fini};
    try{E.ecoute=true;NATIF.ecouter()}catch(e){ctl.actif=false;rendre();ctl.fin('')}
    return ctl;
  }
  const R=window.SpeechRecognition||window.webkitSpeechRecognition;
  if(!R){toast('La dictée vocale n\'est pas disponible dans ce navigateur : utilise Chrome ou l\'application.');return null}
  let r=null;
  const lancer=()=>{r=new R();r.lang='fr-FR';r.continuous=true;r.interimResults=true;
    r.onresult=ev=>{let p='';for(let i=ev.resultIndex;i<ev.results.length;i++){const t=ev.results[i][0].transcript;if(ev.results[i].isFinal)ctl.acc=(ctl.acc+' '+t).trim();else p+=t}ctl.part=p;surTexte(tout())};
    r.onerror=ev=>{if(ev.error==='not-allowed'||ev.error==='service-not-allowed'){ctl.actif=false;toast('Le micro est bloqué : autorise-le puis réessaie.')}};
    r.onend=()=>{if(ctl.actif){try{lancer()}catch(e){}}else{E.ecoute=false;ctl.fin(tout())}};
    try{r.start();E.ecoute=true}catch(e){}};
  lancer();
  ctl.stop=()=>{ctl.actif=false;try{r&&r.stop()}catch(e){ctl.fin(tout())}setTimeout(()=>ctl.fin(tout()),2000);return fini};
  return ctl;
}
/* relie un bouton 🎙 à une zone de texte ; envoyer(texte) à la fin */
function brancherMicro(btn,zone,envoyer){
  btn.onclick=async()=>{
    if(_dic&&_dic.btn===btn){const d=_dic;_dic=null;btn.classList.remove('rec');aideDic(false);const t=(await d.ctl.stop()||zone.value).trim();if(t){zone.value=t;envoyer(t)}return}
    if(_dic){try{_dic.btn.classList.remove('rec');await _dic.ctl.stop()}catch(e){}_dic=null}
    const debut=zone.value.trim();
    const ctl=dictee(t=>{zone.value=(debut?debut+' ':'')+t;zone.dispatchEvent(new Event('input'))});
    if(!ctl)return;_dic={btn,ctl};btn.classList.add('rec');aideDic(true);
  };
}
function aideDic(on){let d=document.getElementById('dicAide');if(!on){if(d)d.remove();return}
  if(!d){d=document.createElement('div');d.id='dicAide';d.className='dicAide';document.body.appendChild(d)}d.textContent='🎙 Je t\'écoute… retouche le micro à la fin de ta phrase.'}
/* barre principale de Clipia : 🎙 + tête de Clipia, à côté de ➤ */
function equiperBarrePrincipale(){
  const s=document.getElementById('saisie'),z=document.getElementById('zone'),env=document.getElementById('bEnvoi');
  if(!s||!z||!env||document.getElementById('bDicte'))return;
  const mic=document.createElement('button');mic.id='bDicte';mic.className='dicMic';mic.type='button';mic.textContent='🎙';mic.setAttribute('aria-label','Dicter : touche pour commencer, retouche pour finir');
  const tete=document.createElement('button');tete.id='bTeteClipia';tete.className='dicTete';tete.type='button';tete.setAttribute('aria-label','Parler à Clipia en direct');
  tete.innerHTML='<img src="intro/face.jpg" alt="Clipia" style="object-position:50% 42%">';
  s.insertBefore(mic,env);s.insertBefore(tete,env);
  brancherMicro(mic,z,t=>{window.demander?window.demander(t):demander(t)});
  tete.onclick=()=>{if(_dic){mic.click();return}try{(window.ac&&ac())}catch(e){}window.basculeConv?window.basculeConv():basculeConv()};
  setInterval(()=>{tete.classList.toggle('on',!!(E.conversation||(E.ecoute&&!_dic)||E.parle))},300);
}
equiperBarrePrincipale();

window.PLUS=Object.assign(window.PLUS||{},{blocMail,reglagesAws,vueWebrenov,composerMail,vueEquipe,pageAgent,pageLive,equipe:AGENTS9,dictee,brancherMicro,memoire:{ajouter:memAjouter,retrouver:memRetrouver,contexte:memContexte}});
})();
