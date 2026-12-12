'use strict';
/* Clipia X10 — extensions : barre de gauche + avatars animés, anneaux, barre de dialogue,
   moteur Auto, réflexion visible, voix plus humaine, mot de réveil, accueil (Google + météo).
   Se charge APRÈS toutes les autres scripts et ne modifie que par enveloppes. */
(()=>{
const R=(a,b)=>a+Math.random()*(b-a);
const css=document.createElement('style');css.textContent=`
#v-parler #idees{display:none!important}#v-parler .espace{pointer-events:none}#v-parler .idee{pointer-events:none}#v-parler .sous{pointer-events:none}#v-parler .sous>*{pointer-events:auto}
#anneaux{position:fixed;inset:0;z-index:1;pointer-events:none;width:100%;height:100%}
#tiroirPoignee{position:fixed;left:0;top:calc(var(--haut) + 74px);z-index:14;width:30px;height:60px;border-radius:0 16px 16px 0;border:1px solid var(--bord);border-left:0;background:#10143acc;color:#fff;font-size:18px;display:grid;place-items:center;cursor:pointer;backdrop-filter:blur(6px)}
#tiroirVoile{position:fixed;inset:0;z-index:24;background:#04061299;display:none}#tiroirVoile.on{display:block}
#tiroir{position:fixed;left:0;top:0;bottom:0;width:min(82vw,330px);z-index:25;background:var(--bg2);border-right:1px solid var(--bord);transform:translateX(-102%);transition:transform .25s;padding:calc(var(--haut) + 10px) 12px calc(var(--bas) + 14px);overflow-y:auto;overscroll-behavior:contain}
#tiroir.on{transform:none}
#tiroir h4{margin:16px 6px 8px;font-size:11.5px;letter-spacing:1px;text-transform:uppercase;color:var(--doux)}
.tag{display:flex;align-items:center;gap:12px;padding:8px 10px;border-radius:16px;border:1px solid transparent;cursor:pointer}
.tag:active,.tag.actif{background:#7c5cff22;border-color:var(--violet)}
.tag canvas{width:52px;height:52px;flex:0 0 auto}
.tag b{display:block;font-size:15px}.tag span{font-size:11.5px;color:var(--doux);display:block;line-height:1.25}
.tout{display:flex;align-items:center;gap:12px;padding:11px 10px;border-radius:14px;cursor:pointer;font-size:15px}.tout:active{background:#7c5cff22}.tout i{font-style:normal;font-size:22px;width:52px;text-align:center}
#barreDia{display:flex;gap:6px;align-items:center;margin-bottom:8px}
#barreDia select{flex:1;min-width:0;padding:9px 10px;font-size:13.5px;border-radius:12px}
#barreDia .rond{width:40px;height:40px;font-size:17px}
#barreDia .rond.rec{background:#c0233a;border-color:#ff6b80;animation:respire 1s infinite}
#atoi{display:none;text-align:center;padding:2px 0 0;pointer-events:none}
#atoi b{display:block;font-size:22px;color:#fff;text-shadow:0 0 18px #7c5cff;font-weight:700}
#atoi small{display:block;font-size:13px;color:var(--cyan);margin-top:2px}
details.refl{margin:6px auto 8px;max-width:520px;text-align:left;font-size:13px;color:var(--doux);border:1px dashed var(--bord);border-radius:12px;padding:6px 10px;background:#0b0e2a99}
details.refl summary{cursor:pointer;color:var(--cyan)}details.refl div{margin:4px 0}
#wRecherche{display:flex;gap:8px;margin:0 0 12px}#wRecherche input{flex:1;border-radius:99px;padding:11px 16px}
#wRecherche button{border-radius:99px;border:0;background:var(--grad);color:#fff;padding:0 18px;font-size:18px}
#wMeteo{display:flex;align-items:center;gap:14px;padding:12px 14px;border:1px solid var(--bord);border-radius:18px;background:linear-gradient(135deg,#151a47,#0f1336);margin-bottom:14px}
#wMeteo .g{font-size:42px;line-height:1}#wMeteo b{font-size:26px}#wMeteo small{color:var(--doux);display:block;font-size:12px}
#wMeteo .j{margin-left:auto;text-align:right;font-size:12px;color:var(--doux)}
`;document.head.appendChild(css);

/* ═══ ANNEAUX DE SATURNE + BULLES ═══════════════════════════════════════════ */
const an=document.createElement('canvas');an.id='anneaux';document.body.insertBefore(an,document.body.firstChild.nextSibling);
const ax=an.getContext('2d');
const ANN=[0,1].map(i=>({dir:Math.random()<.5?-1:1,vit:R(.18,.42),incl:i?R(.22,.38):R(.3,.5),rot:i?R(-.5,-.15):R(.1,.45),rayon:i?1.95:1.6,ph:R(0,6.28),
  bulles:Array.from({length:5+i*2},(_,k)=>({a:k*(6.283/(5+i*2))+R(-.3,.3),r:R(7,13),g:['🎵','💡','✨','🎨','💬','🎬','⚡','🔎'][Math.floor(R(0,8))]}))}));
function anneaux(t){
  const dpr=Math.min(devicePixelRatio||1,2);if(an.width!==innerWidth*dpr||an.height!==innerHeight*dpr){an.width=innerWidth*dpr;an.height=innerHeight*dpr}
  ax.setTransform(dpr,0,0,dpr,0,0);ax.clearRect(0,0,innerWidth,innerHeight);
  if(S3.base){const [r,g,b]=coul.map(Math.round);
    ANN.forEach((n,i)=>{
      const R0=S3.base*n.rayon;ax.save();ax.translate(S3.X,S3.Y);ax.rotate(n.rot);ax.scale(1,n.incl);
      ax.strokeStyle=`rgba(${r},${g},${b},${i?.34:.5})`;ax.lineWidth=(i?1.4:2.2)/n.incl*.55;ax.beginPath();ax.arc(0,0,R0,0,6.283);ax.stroke();ax.restore();
      n.bulles.forEach(bu=>{
        const a=bu.a+n.dir*n.vit*t/1000+n.ph;const ex=Math.cos(a)*R0,ey=Math.sin(a)*R0*n.incl;
        const c=Math.cos(n.rot),s=Math.sin(n.rot);const x=S3.X+ex*c-ey*s,y=S3.Y+ex*s+ey*c;const dev=Math.sin(a)>0;
        const rr=bu.r*(dev?1.15:.8)*Math.min(1.3,S3.base/110+.3);
        ax.globalAlpha=dev?.95:.45;const gr=ax.createRadialGradient(x-rr*.3,y-rr*.3,rr*.1,x,y,rr);gr.addColorStop(0,'rgba(255,255,255,.85)');gr.addColorStop(.5,`rgba(${r},${g},${b},.45)`);gr.addColorStop(1,`rgba(${r},${g},${b},.15)`);
        ax.fillStyle=gr;ax.beginPath();ax.arc(x,y,rr,0,6.283);ax.fill();ax.strokeStyle=`rgba(255,255,255,.55)`;ax.lineWidth=1;ax.stroke();
        ax.font=Math.round(rr*1.05)+'px system-ui';ax.textAlign='center';ax.textBaseline='middle';ax.fillText(bu.g,x,y+1);ax.globalAlpha=1;
      });
    });
  }
  requestAnimationFrame(anneaux);
}
requestAnimationFrame(anneaux);

/* toucher la sphère depuis l'accueil → parler */
{let d=null;cv.addEventListener('pointerdown',e=>{d={x:e.clientX,y:e.clientY,t:Date.now()}});
cv.addEventListener('pointerup',e=>{if(!d)return;const p=d;d=null;
  if(Math.hypot(e.clientX-p.x,e.clientY-p.y)>10||Date.now()-p.t>500)return;
  if(!$('#v-accueil').classList.contains('on'))return;
  if(Math.hypot(e.clientX-S3.X,e.clientY-S3.Y)<S3.base*1.25){changerVue('parler');setTimeout(()=>{if(!E.conversation)basculeConv()},250)}})}

/* ═══ AVATARS ANIMÉS (boule Clipia + yeux, clignements, rotation sur eux-mêmes) ═══ */
const LOOKS={
  codeur:{y:'#42d7ff',a:'lunettes'},illustrateur:{y:'#ff6ba8',a:'beret'},compositeur:{y:'#ffd34d',a:'casque'},realisateur:{y:'#ff9a5c',a:'casquette'},
  chef:{y:'#43e6a8',a:'haut'},psychologue:{y:'#c9a0ff',a:'rondes'},coach:{y:'#ff5a5a',a:'bandeau'},conteur:{y:'#ffcf5a',a:'magicien'},
  professeur:{y:'#6aa8ff',a:'diplome'},conseil:{y:'#5fe0d0',a:'melon'}};
const ACCS=['lunettes','beret','casque','casquette','haut','rondes','bandeau','magicien','diplome','melon'];
const hash=s=>{let h=0;for(const c of s)h=(h*31+c.charCodeAt(0))>>>0;return h};
const look=id=>LOOKS[id]||{y:`hsl(${hash(id)%360} 90% 65%)`,a:ACCS[hash(id)%ACCS.length]};
const PA=Array.from({length:170},(_,i)=>{const g=Math.PI*(3-Math.sqrt(5)),y=1-2*(i+.5)/170,r=Math.sqrt(1-y*y),t=g*i;return[Math.cos(t)*r,y,Math.sin(t)*r]});
const AV=[];
function creerAvatar(cvs,id,sansYeux){AV.push({cv:cvs,id,l:look(id),sans:!!sansYeux,t0:performance.now()+R(0,3000),blink:R(1500,4000),bt:-1,spin:R(2500,6000),st:-1,A:0})}
function dessinerAvatar(o,now){
  const c=o.cv,x=c.getContext('2d'),S=c.width,Rr=S*.34,cx0=S/2,cy0=S*.56;x.clearRect(0,0,S,S);
  const t=now-o.t0;
  /* rotation : balancement doux + tour complet de temps en temps */
  if(o.st<0&&t>o.spin){o.st=now;o.spin=t+R(5000,9000)}
  let A=Math.sin(t/900)*.35;
  if(o.st>=0){const p=(now-o.st)/1300;if(p>=1){o.st=-1}else{const e=p<.5?2*p*p:1-Math.pow(-2*p+2,2)/2;A=e*Math.PI*2}}
  /* clignement */
  let lid=1;if(o.bt<0&&t>o.blink){o.bt=now;o.blink=t+R(1800,5200)}
  if(o.bt>=0){const p=(now-o.bt)/170;if(p>=1)o.bt=-1;else lid=Math.max(.06,Math.abs(1-2*p))}
  const ca=Math.cos(A),sa=Math.sin(A);
  const gr=x.createRadialGradient(cx0,cy0,Rr*.2,cx0,cy0,Rr*1.7);gr.addColorStop(0,'rgba(150,130,255,.28)');gr.addColorStop(1,'rgba(150,130,255,0)');x.fillStyle=gr;x.fillRect(0,0,S,S);
  const pts=PA.map(p=>[p[0]*ca+p[2]*sa,p[1],-p[0]*sa+p[2]*ca]).sort((a,b)=>a[2]-b[2]);
  for(const p of pts){const l=(p[2]+1)/2;x.fillStyle=`rgba(${150+l*70|0},${130+l*60|0},255,${.25+l*.75})`;x.beginPath();x.arc(cx0+p[0]*Rr,cy0+p[1]*Rr,(.8+l*1.2)*S/70,0,6.283);x.fill()}
  if(o.sans)return;
  /* yeux (en 3D : visibles seulement quand la boule est de face) */
  const ys=[-.34,.34].map(ex=>{const ez=Math.sqrt(1-ex*ex-.02);const px=ex*ca+ez*sa,pz=-ex*sa+ez*ca;return{px,pz}});
  const ey=cy0-Rr*.1;
  ys.forEach((e,i)=>{if(e.pz<.12)return;const w=Rr*.2*e.pz,h=Rr*.24*lid*Math.min(1,e.pz+.2),X=cx0+e.px*Rr;
    x.fillStyle='#fff';x.beginPath();x.ellipse(X,ey,w,h,0,0,6.283);x.fill();
    if(lid>.3){const dx=Math.sin(t/1300+i)*w*.25;x.fillStyle=o.l.y;x.beginPath();x.ellipse(X+dx,ey,w*.62,h*.72,0,0,6.283);x.fill();x.fillStyle='#10143a';x.beginPath();x.ellipse(X+dx,ey,w*.3,h*.38,0,0,6.283);x.fill()}});
  /* accessoire */
  const vis=Math.max(.0,ys[0].pz>0?1:0);const k=Math.abs(ca)*.7+.3;
  x.lineWidth=S/40;x.strokeStyle='#eee';x.fillStyle=o.l.y;
  const top=cy0-Rr*.92,cw=Rr*.9*k;
  const ell=(X,Y,a,b,f,s)=>{x.beginPath();x.ellipse(X,Y,Math.max(1,a),b,0,0,6.283);if(f)x.fill();if(s)x.stroke()};
  switch(o.l.a){
    case'lunettes':case'rondes':if(ys[0].pz>.12){x.strokeStyle='#fff';ys.forEach(e=>{const X=cx0+e.px*Rr;ell(X,ey,Rr*.27*e.pz,o.l.a==='rondes'?Rr*.27:Rr*.2,0,1)});x.beginPath();x.moveTo(cx0+ys[0].px*Rr+Rr*.27*ys[0].pz,ey);x.lineTo(cx0+ys[1].px*Rr-Rr*.27*ys[1].pz,ey);x.stroke()}break;
    case'beret':x.fillStyle='#d6304f';ell(cx0+Rr*.1*ca,top+Rr*.1,cw*.95,Rr*.2,1,0);ell(cx0+Rr*.1*ca,top-Rr*.1,Rr*.08,Rr*.08,1,0);break;
    case'casque':x.strokeStyle='#ffd34d';x.lineWidth=S/22;x.beginPath();x.arc(cx0,cy0,Rr*1.06,Math.PI*1.08,Math.PI*1.92);x.stroke();x.fillStyle='#ffd34d';[-1,1].forEach(s=>ell(cx0+s*Rr*1.04*Math.abs(ca)*(1)+0,cy0-Rr*.1,Rr*.12*k,Rr*.28,1,0));break;
    case'casquette':x.fillStyle='#e8742a';x.beginPath();x.ellipse(cx0,top+Rr*.22,cw*.95,Rr*.3,0,Math.PI,6.283);x.fill();if(ca>0){x.fillRect(cx0-cw*.2,top+Rr*.2,cw*1.35,Rr*.08)}break;
    case'haut':x.fillStyle='#1b1b2e';x.fillRect(cx0-cw*.5,top-Rr*.5,cw,Rr*.55);ell(cx0,top+Rr*.05,cw*1.1,Rr*.13,1,0);x.fillStyle=o.l.y;x.fillRect(cx0-cw*.5,top-Rr*.08,cw,Rr*.1);break;
    case'bandeau':x.fillStyle=o.l.y;x.fillRect(cx0-Rr*.9*k,cy0-Rr*.58,Rr*1.8*k,Rr*.14);break;
    case'magicien':x.fillStyle='#5a3dc8';x.beginPath();x.moveTo(cx0-cw,top+Rr*.18);x.lineTo(cx0+cw,top+Rr*.18);x.lineTo(cx0+Rr*.18*ca,top-Rr*.8);x.closePath();x.fill();x.fillStyle='#ffd34d';x.fillRect(cx0-cw,top+Rr*.1,cw*2,Rr*.08);break;
    case'diplome':x.fillStyle='#14182e';x.beginPath();x.moveTo(cx0-cw*1.2,top+Rr*.1);x.lineTo(cx0,top-Rr*.18);x.lineTo(cx0+cw*1.2,top+Rr*.1);x.lineTo(cx0,top+Rr*.28);x.closePath();x.fill();x.strokeStyle=o.l.y;x.beginPath();x.moveTo(cx0+cw,top+Rr*.1);x.lineTo(cx0+cw,top+Rr*.45);x.stroke();break;
    case'melon':x.fillStyle='#262b52';x.beginPath();x.ellipse(cx0,top+Rr*.2,cw*.62,Rr*.38,0,Math.PI,6.283);x.fill();ell(cx0,top+Rr*.2,cw*1.1,Rr*.1,1,0);break;
  }
}
function boucleAvatars(now){
  if($('#tiroir').classList.contains('on'))AV.forEach(o=>{if(o.cv.isConnected)dessinerAvatar(o,now)});
  requestAnimationFrame(boucleAvatars);
}
requestAnimationFrame(boucleAvatars);

/* ═══ TIROIR DE GAUCHE ══════════════════════════════════════════════════════ */
const tiroir=document.createElement('div');tiroir.id='tiroir';
const voile2=document.createElement('div');voile2.id='tiroirVoile';
const poignee=document.createElement('button');poignee.id='tiroirPoignee';poignee.textContent='☰';poignee.setAttribute('aria-label','Agents et outils');
document.body.append(voile2,tiroir,poignee);
window.OUTILS_PLUS=window.OUTILS_PLUS||[];
function majTiroir(){
  AV.length=0;
  tiroir.innerHTML=`<h4>Agents</h4>
  <div class="tag ${E.agentActif?'':'actif'}" data-ag=""><canvas width="104" height="104" data-id="clipia"></canvas><div><b>Clipia</b><span>La boule, sans yeux : elle dirige tout.</span></div><button class="rond" data-pc="clipia" aria-label="Voir son poste" style="width:38px;height:38px;font-size:16px;margin-left:auto">🖥</button></div>`+
  E.agents.map(a=>`<div class="tag ${E.agentActif===a.id?'actif':''}" data-ag="${esc(a.id)}"><canvas width="104" height="104" data-id="${esc(a.id)}"></canvas><div><b>${esc(a.nom)}</b><span>${esc(a.role)}</span></div><button class="rond" data-pc="${esc(a.id)}" aria-label="Voir son poste" style="width:38px;height:38px;font-size:16px;margin-left:auto;flex:0 0 auto">🖥</button></div>`).join('')+
  `<div class="tout" data-act="nouvel"><i>＋</i>Nouvel agent</div><h4>Outils</h4>`+
  OUTILS_PLUS.map(o=>`<div class="tout" data-o="${esc(o.id)}"><i>${o.ico}</i>${esc(o.nom)}</div>`).join('');
  $$('#tiroir canvas').forEach(c=>creerAvatar(c,c.dataset.id,c.dataset.id==='clipia'));
}
function ouvrirTiroir(o){if(o){majTiroir();AV.forEach(a=>{a.t0=performance.now()-R(0,2500)})}tiroir.classList.toggle('on',o);voile2.classList.toggle('on',o)}
poignee.onclick=()=>ouvrirTiroir(true);voile2.onclick=()=>ouvrirTiroir(false);
{let sx=null;addEventListener('touchstart',e=>{const t=e.touches[0];sx=t.clientX<22?{x:t.clientX,y:t.clientY}:null},{passive:true});
 addEventListener('touchmove',e=>{if(!sx)return;const t=e.touches[0];if(t.clientX-sx.x>50&&Math.abs(t.clientY-sx.y)<40){sx=null;ouvrirTiroir(true)}},{passive:true})}
tiroir.onclick=e=>{
  const pc=e.target.closest('[data-pc]');if(pc){e.stopPropagation();ouvrirTiroir(false);window.PLUS.voirPoste&&window.PLUS.voirPoste(pc.dataset.pc);return}
  const ag=e.target.closest('[data-ag]');
  if(ag){E.agentActif=ag.dataset.ag;sauver();majMoteur();ouvrirTiroir(false);changerVue('parler');toast('Agent actif : <b>'+esc(ag.dataset.ag?(E.agents.find(a=>a.id===ag.dataset.ag)||{}).nom:'Clipia')+'</b>');return}
  const t=e.target.closest('[data-o]');if(t){ouvrirTiroir(false);const o=OUTILS_PLUS.find(x=>x.id===t.dataset.o);if(o)o.ouvrir();return}
  if(e.target.closest('[data-act="nouvel"]')){ouvrirTiroir(false);formAgent(null)}
};
window.PLUS={ouvrirTiroir,majTiroir,dessinerAvatar,look};

/* ═══ BARRE DE DIALOGUE PERMANENTE ══════════════════════════════════════════ */
E.auto=M.lire('auto',true);
{const saisie=$('#saisie');saisie.classList.add('on');
 const barre=document.createElement('div');barre.id='barreDia';
 barre.innerHTML=`<select id="selMoteur" aria-label="Moteur"></select><button class="rond" id="bFichier" aria-label="Importer un fichier">📎</button><button class="rond" id="bRec" aria-label="Enregistrer l'écran">⏺</button><button class="rond" id="bWake" aria-label="Mot de réveil">👂</button><input type="file" id="fichierIn" hidden accept="image/*,.txt,.md,.csv,.json,.html,.js,.css,.py">`;
 saisie.parentNode.insertBefore(barre,saisie);
 const sel=$('#selMoteur');
 const remplir=()=>{sel.innerHTML='<option value="auto">✨ Auto (le meilleur moteur)</option>'+Object.keys(MOTEURS).map(k=>`<option value="${k}">${esc(MOTEURS[k].court)}${k!=='libre'&&k!=='pc'&&!aCle(k)?' (clé manquante)':''}</option>`).join('');sel.value=E.auto?'auto':E.moteur};
 remplir();sel.onchange=()=>{if(sel.value==='auto'){E.auto=true}else{E.auto=false;E.moteur=sel.value}M.ecrire('auto',E.auto);sauver();majMoteur()};
 $('#bClavier').onclick=()=>{zone.focus()};
 addEventListener('clipia-moteurs',remplir);window.PLUS.remplirMoteurs=remplir;
 $('#bFichier').onclick=()=>$('#fichierIn').click();
 $('#fichierIn').onchange=async e=>{const f=e.target.files[0];e.target.value='';if(f)importerFichier(f)};
 $('#bWake').onclick=()=>{veille.on=!veille.on;M.ecrire('veille',veille.on);majWake();toast(veille.on?'👂 Dis « Clipia » : elle t\'écoute dans cet écran.':'Mot de réveil désactivé.')};
}
async function importerFichier(f){
  if(/^image\//.test(f.type)){
    if(!aCle('gemini'))return afficher({sys:'Pour que Clipia voie une image, ajoute une clé Gemini (gratuite) dans Réglages. Les fichiers texte, eux, fonctionnent sans clé.'});
    afficher({moi:'📎 '+f.name,etape:'Clipia regarde l\'image…'});E.occupe=true;
    try{const b64=await blobB64(f);const q=zone.value.trim()||'Décris précisément cette image et dis ce qui est utile à savoir.';
      const r=await net('https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key='+encodeURIComponent(E.cles.gemini),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({contents:[{parts:[{text:q+' Réponds en français.'},{inline_data:{mime_type:f.type,data:b64}}]}]})});
      if(!r.ok)throw new Error('Gemini a répondu '+r.status);const t=((JSON.parse(r.texte).candidates||[])[0]||{}).content;const rep=t&&t.parts?t.parts.map(p=>p.text||'').join(''):'Je n\'ai rien pu lire sur cette image.';
      E.messages.push({role:'user',contenu:'[image '+f.name+'] '+q},{role:'assistant',contenu:rep,cr:[]});sauver();zone.value='';await afficher({moi:'📎 '+f.name,elle:rep});if(E.voixActive)parler(rep)}
    catch(er){afficher({sys:'Image non lue : '+er.message})}finally{E.occupe=false}
    return}
  const txt=await f.text();zone.value=(zone.value.trim()||'Voici le fichier « '+f.name+' ». Analyse-le.')+'\n\n--- '+f.name+' ---\n'+txt.slice(0,12000);ajuste();toast('Fichier ajouté au message. Appuie sur ➤.');
}

/* ═══ MOTEUR AUTO ═══════════════════════════════════════════════════════════ */
let _derniere='',_noteAuto='';
const _traiter=traiter;
window.traiter=async function(texte,etape,voix){
  _derniere=texte;let plus=texte;
  const u=(texte.match(/https?:\/\/[^\s)]+/)||[])[0];
  if(u){try{pousser('Je lis la page '+u);const r=await net('https://r.jina.ai/'+u,{delai:25000});if(r.ok&&r.texte)plus=texte+'\n\n[Contenu de la page '+u+']\n'+r.texte.slice(0,9000)}catch(e){pousser('Page illisible ('+e.message+')')}}
  return _traiter(plus,etape,voix)};
const _mp=moteursPrets;
function choisirAuto(){
  const t=(_derniere||'').toLowerCase();
  if(E.pc.url&&/\b(pc|ordinateur|mon pc)\b/.test(t))return['pc','tu demandes de piloter ton PC'];
  let o,raison;
  if(/code|site|appli|script|html|bug|programm|jeu\b/.test(t)){o=['zai','gemini','groq','openrouter','ollama'];raison='tâche de code'}
  else if(t.length>400||/analys|résum|compar|document|pdf|image|photo|vidéo/.test(t)){o=['gemini','openrouter','groq','zai','ollama'];raison='texte long ou analyse'}
  else{o=['groq','gemini','openrouter','zai','ollama'];raison='conversation rapide'}
  const id=o.find(aCle);return id?[id,raison]:['libre','aucune clé enregistrée : moteur libre (limité)'];
}
window.moteursPrets=function(){
  if(!E.auto)return _mp();
  const [id,raison]=choisirAuto();const s=E.moteur;E.moteur=id;let l;try{l=_mp()}finally{E.moteur=s}
  const n='Auto → '+MOTEURS[l[0]].court+' ('+raison+')';if(n!==_noteAuto){_noteAuto=n;pousser(n)}return l};

/* ═══ RÉFLEXION VISIBLE ═════════════════════════════════════════════════════ */
let etapes=[],dernierMoi='';
function pousser(s){if(s&&etapes[etapes.length-1]!==s)etapes.push(s)}
const _aff=afficher;
window.afficher=async function(o={}){
  if(o.etape){if(o.moi!==dernierMoi){etapes=[];dernierMoi=o.moi;_noteAuto=''}pousser(o.etape)}
  await _aff(o);
  if(etapes.length&&(o.etape||o.elle)&&(o.moi===dernierMoi)){
    const d=document.createElement('details');d.className='refl';if(o.etape)d.open=true;
    d.innerHTML='<summary>💭 Réflexion ('+etapes.length+' étape'+(etapes.length>1?'s':'')+')</summary>'+etapes.map((e,i)=>'<div>'+(i+1)+'. '+esc(e)+'</div>').join('');
    const moi=sous.querySelector('.moi');if(moi)moi.after(d);else sous.prepend(d)}
};

/* ═══ VOIX PLUS HUMAINE ═════════════════════════════════════════════════════ */
const STYLE_ORAL='STYLE ORAL : tu parles comme une personne, pas comme un robot. Phrases courtes, rythme naturel, petites interjections placées avec goût (« ah », « oh », « hmm », « voilà », « bon »), un peu d\'humour quand ça s\'y prête, et un rire écrit (« ha ha ») quand c\'est drôle. Tu réagis à ce que la personne ressent avant de répondre. Jamais de ton administratif.';
const _sys=systeme;window.systeme=(a,p,v)=>{const s=_sys(a,p,v);return p>0?s:s+'\n'+STYLE_ORAL};
const humaniser=t=>String(t).replace(/\b(mdr|lol|ptdr|haha+)\b/gi,'ha, ha, ha').replace(/\(rires?\)/gi,'ha ha').replace(/…|\.\.\./g,', ').replace(/\s*[—–]\s*/g,', ').replace(/\s*!\s*/g,' ! ').replace(/\b(Ah|Oh|Hmm|Voilà|Bon)\b\s*,?\s*/g,'$1, ');
const _parler=parler;
parler=(t,vx)=>{vx=Object.assign({},vx||{});const excl=/!/.test(t),q=/\?\s*$/.test(String(t).trim());
  vx.hauteur=(vx.hauteur||1)*(1+(excl?.04:q?.03:R(-.015,.025)));vx.vitesse=(vx.vitesse||E.vitesse||1)*(excl?1.05:1);return _parler(humaniser(t),vx)};

/* ═══ « À TOI » / « JE T'ÉCOUTE » + MOT DE RÉVEIL ═══════════════════════════ */
const atoi=document.createElement('div');atoi.id='atoi';atoi.innerHTML='<b>à toi</b><small>je t\'écoute…</small>';
$('#sous').after(atoi);
let dejaDit=false;
const _bc=basculeConv;
window.basculeConv=function(){const avant=E.conversation;_bc();
  if(!avant&&E.conversation){if(!dejaDit){dejaDit=true;setTimeout(()=>{if(E.conversation&&!E.parle&&!E.occupe){arreterEcoute();parler('Je t\'écoute.')}},350)}}
  if(avant&&!E.conversation)dejaDit=false};
$('#bMicro').onclick=()=>window.basculeConv();
const veille={on:M.lire('veille',true),flag:false};
const majWake=()=>{$('#bWake').style.opacity=veille.on?1:.45;$('#bWake').style.boxShadow=veille.on?'0 0 12px #43e6a8':'none'};majWake();
const _dem=demander;
window.demander=function(texte,opts){
  if(veille.flag){veille.flag=false;const t=String(texte||'');const m=t.match(/cl[iy]p[iy]?a|clip[iy]a|clipie|clipea/i);
    if(!m){afficher({});return}                       /* bruit ambiant : on ignore */
    const reste=t.replace(m[0],'').replace(/^[\s,.!?:;-]+/,'').trim();
    if(!reste){if(!E.conversation){window.basculeConv()}return}
    return _dem(reste,opts)}
  return _dem(texte,opts)};
const _va=window.__clipiaVoix;
zone.addEventListener('input',()=>{veille.flag=false});
setInterval(()=>{
  const surParler=$('#v-parler').classList.contains('on');
  atoi.style.display=(surParler&&E.ecoute)?'block':'none';
  if(E.auto&&$('#moteurAff')&&!/^✨/.test($('#moteurAff').textContent))$('#moteurAff').textContent='✨ Auto · '+$('#moteurAff').textContent;
  if(veille.on&&surParler&&!E.conversation&&!E.occupe&&!E.ecoute&&!E.parle&&(NATIF||Reco)&&!document.hidden&&!recoOn){veille.flag=true;demarrerEcoute()}
},1800);
$('#bMuet').onclick=()=>{E.voixActive=!E.voixActive;sauver();majMuet();if(!E.voixActive)stopParole()};

/* ═══ ACCUEIL : barre Google + météo ════════════════════════════════════════ */
const WMO=c=>c===0?['☀️','Dégagé']:c<=2?['🌤','Peu nuageux']:c===3?['☁️','Couvert']:c<=48?['🌫','Brouillard']:c<=57?['🌦','Bruine']:c<=67?['🌧','Pluie']:c<=77?['🌨','Neige']:c<=82?['🌦','Averses']:c<=86?['🌨','Averses de neige']:['⛈','Orage'];
async function meteo(){
  const c=M.lire('meteoCache',null);if(c&&Date.now()-c.t<30*60e3)return c;
  let lat=49.70,lon=4.77,ville=M.lire('ville','Flize');
  try{const p=await new Promise((ok,ko)=>navigator.geolocation?navigator.geolocation.getCurrentPosition(ok,ko,{timeout:3500,maximumAge:3600e3}):ko());lat=p.coords.latitude;lon=p.coords.longitude;ville='ici'}catch(e){}
  const r=await net(`https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,weather_code,wind_speed_10m&daily=temperature_2m_max,temperature_2m_min,weather_code&timezone=auto&forecast_days=3`,{delai:12000});
  if(!r.ok)throw new Error('météo '+r.status);const j=JSON.parse(r.texte);const o={t:Date.now(),ville,cur:j.current,d:j.daily};M.ecrire('meteoCache',o);return o}
const _acc=VUES.accueil;
VUES.accueil=async function(){
  await _acc();const p=$('#accPanneau');if(!p||p.querySelector('#wRecherche'))return;
  const w=document.createElement('div');
  w.innerHTML=`<form id="wRecherche"><input type="text" id="wQ" placeholder="Rechercher sur Google…" enterkeyhint="search" autocomplete="off"><button aria-label="Rechercher">🔍</button></form><div id="wMeteo"><div class="g">⏳</div><div><b>…</b><small>Météo en cours de chargement</small></div></div>`;
  p.prepend(w);
  $('#wRecherche').onsubmit=e=>{e.preventDefault();const q=$('#wQ').value.trim();if(!q)return;ouvrirLien('https://www.google.com/search?q='+encodeURIComponent(q))};
  meteo().then(m=>{const [ic,tx]=WMO(m.cur.weather_code);const j=m.d;
    $('#wMeteo').innerHTML=`<div class="g">${ic}</div><div><b>${Math.round(m.cur.temperature_2m)}°</b><small>${tx} · ${m.ville} · vent ${Math.round(m.cur.wind_speed_10m)} km/h</small></div><div class="j">${[1,2].map(i=>{const d=new Date(j.time[i]);return d.toLocaleDateString('fr-FR',{weekday:'short'})+' '+WMO(j.weather_code[i])[0]+' '+Math.round(j.temperature_2m_min[i])+'/'+Math.round(j.temperature_2m_max[i])+'°'}).join('<br>')}</div>`})
   .catch(e=>{$('#wMeteo').innerHTML=`<div class="g">🌡</div><div><b>Météo</b><small>Indisponible (${esc(e.message)})</small></div>`});
};

/* ═══ RÉGLAGES : refaire l'installation ═════════════════════════════════════ */
const _mr=majReglages;
window.majReglages=function(){_mr();const p=$('#pReglages');if(!p||p.querySelector('#rInstall'))return;
  const b=document.createElement('button');b.className='btn';b.id='rInstall';b.style.marginTop='14px';b.textContent='🔁 Refaire l\'installation';
  b.onclick=()=>assistant(0);p.appendChild(b)};

/* agent « Conseil » par défaut */
if(!E.agents.find(a=>a.id==='conseil')){E.agents.push({id:'conseil',nom:'Conseil',role:'Prospecte et propose chaque jour une idée de projet ou de business, puis la construit avec toi.',instructions:'Tu es un conseiller en projets et en business. Tu proposes UNE idée concrète, réaliste et peu coûteuse, adaptée à la personne (compétences numériques, Etsy, sites, applications, contenus), avec les trois premières étapes. Ensuite tu la construis avec elle pas à pas.',outils:['memoire','code'],sousAgents:[],voix:{nom:'',vitesse:1.02,hauteur:1,style:'enjouée et motivante'}});sauver()}

if($('#v-accueil').classList.contains('on'))VUES.accueil();
window.PLUS.humaniser=humaniser;window.PLUS.choisirAuto=choisirAuto;window.PLUS.veille=veille;
})();
