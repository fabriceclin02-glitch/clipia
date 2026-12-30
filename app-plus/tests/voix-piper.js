/* Test réel des voix neuronales Piper de Clipia X10 Ultra (lancé par .github/workflows/voix-piper.yml).
   Ouvre l'app dans Chromium, télécharge chaque voix française, la fait parler et vérifie le son produit.
   Affiche aussi la licence de chaque voix (fiche MODEL_CARD officielle). */
const {chromium}=require('playwright');
const fs=require('fs');
(async()=>{
  const b=await chromium.launch();const p=await b.newPage();
  const err=[];p.on('pageerror',e=>err.push(e.message));
  await p.addInitScript(()=>{localStorage.setItem('clipia.introLancement','false')});
  await p.goto('http://localhost:8765/app-plus/index.html');await p.waitForTimeout(3000);
  const res={};let echec=0;
  const voix=await p.evaluate(()=>PLUS.VOIX_LIBRES.filter(v=>/^piper:/.test(v.id)).map(v=>v.id.slice(6)));
  for(const v of voix){
    const r=await p.evaluate(async v=>{const t0=performance.now();try{
      const s=await PLUS.sessionPiper(v);const t1=performance.now();
      const blob=await s.predict('Bonjour, je suis Clipia, ton assistante. On crée quelque chose ensemble ?');
      const buf=new Uint8Array(await blob.arrayBuffer());
      return{ok:blob.size>20000&&String.fromCharCode(...buf.slice(0,4))==='RIFF',octets:blob.size,type:blob.type,chargement_s:+((t1-t0)/1000).toFixed(1),synthese_s:+((performance.now()-t1)/1000).toFixed(1)}}
      catch(e){return{ok:false,erreur:String(e&&e.message||e)}}},v);
    let carte='';try{const dir=v.replace(/^fr_FR-/,'').split('-');const u=`https://huggingface.co/diffusionstudio/piper-voices/resolve/main/fr/fr_FR/${dir[0]}/${dir[1]}/MODEL_CARD`;
      carte=await (await fetch(u)).text()}catch(e){carte='(fiche introuvable)'}
    const lic=(carte.match(/licen[cs]e[^\n]*\n?[^\n]*/i)||[''])[0].replace(/\s+/g,' ').trim();
    res[v]=Object.assign(r,{licence:lic||carte.slice(0,200)});
    console.log((r.ok?'✅':'❌'),v,JSON.stringify(res[v]));if(!r.ok)echec++;
  }
  /* la voix choisie passe bien par parler() */
  const parle=await p.evaluate(async()=>{await PLUS.sessionPiper('fr_FR-siwis-medium');PLUS.choisirVoix('piper:fr_FR-siwis-medium');E.voixActive=true;let vu=false;const o=window.Audio;window.Audio=function(u){const a=new o(u);vu=true;return a};
    parler('Test de la voix Siwis.');await new Promise(r=>setTimeout(r,8000));window.Audio=o;return vu});
  console.log(parle?'✅':'❌','parler() utilise la voix Piper choisie');if(!parle)echec++;
  console.log('erreurs JS :',err.length,err.slice(0,5));
  fs.writeFileSync('res-voix.json',JSON.stringify({res,parle,erreurs:err},null,1));
  await b.close();process.exit(echec?1:0);
})();
