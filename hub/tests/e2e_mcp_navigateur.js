// Test de l'écran Connecteurs MCP dans Chrome (Playwright) : node hub/tests/e2e_mcp_navigateur.js <racine du dépôt>
// Prérequis : faux serveur MCP (python hub/tests/faux_mcp.py 8790) et hub sur 8765 (jeton dans /tmp/jeton).
// Le site GitHub Pages est simulé à partir des fichiers locaux (même origine que Clipia en ligne).
const {chromium}=require('/opt/node-tools/node_modules/playwright');
const fs=require('fs'),path=require('path');
const RACINE=process.argv[2],J=fs.readFileSync('/tmp/jeton','utf8').trim(),F='http://127.0.0.1:8790';
const res=[];const note=(n,ok,d='')=>{res.push({n,ok:!!ok});console.log((ok?'OK   ':'ÉCHEC')+' '+n+' '+String(d).slice(0,200))};
(async()=>{
 const b=await chromium.launch({executablePath:'/usr/bin/google-chrome'});
 const ctx=await b.newContext({serviceWorkers:'block',viewport:{width:430,height:900}});
 const types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.png':'image/png','.webmanifest':'application/manifest+json','.svg':'image/svg+xml'};
 await ctx.route('https://fabriceclin02-glitch.github.io/clipia/**',r=>{const u=new URL(r.request().url());let f=path.join(RACINE,decodeURIComponent(u.pathname.replace('/clipia/','')));if(f.endsWith('/'))f+='index.html';
   if(!fs.existsSync(f))return r.fulfill({status:404,body:'absent'});r.fulfill({status:200,body:fs.readFileSync(f),headers:{'content-type':types[path.extname(f)]||'application/octet-stream'}})});
 await ctx.route(/^https:\/\/(?!fabriceclin02).*/,r=>r.abort());
 try{await ctx.grantPermissions(['local-network-access'],{origin:'https://fabriceclin02-glitch.github.io'})}catch(e){console.log('perm',e.message)}
 const p=await ctx.newPage();const errs=[];p.on('pageerror',e=>errs.push(e.message));
 let reponseDialogue=true;p.on('dialog',d=>{d.type()==='prompt'?d.accept('cle-secrete-123'):(reponseDialogue?d.accept():d.dismiss())});
 await p.goto('https://fabriceclin02-glitch.github.io/clipia/app-plus/#hub='+encodeURIComponent('http://127.0.0.1:8765|'+J));
 await p.waitForTimeout(4000);
 note('menu contient Connecteurs MCP',await p.evaluate(()=>OUTILS_PLUS.some(x=>x.id==='mcp')));
 note('ElevenLabs et AnythingMCP pré-remplis',await p.evaluate(()=>{const l=PLUS.mcpListe().map(x=>x.id);return l.includes('elevenlabs')&&l.includes('anythingmcp')}));
 await p.evaluate(()=>PLUS.coffre.ouvrir('motdepasse-test'));
 await p.evaluate(()=>PLUS.vueMcp());await p.waitForSelector('#mcAj');
 const ajouter=async(n,u,a)=>{await p.fill('#mcN',n);await p.fill('#mcU',u);await p.selectOption('#mcA',a);await p.click('#mcAj');await p.waitForTimeout(300)};
 await ajouter('Test 2025',F+'/mcp','aucune');await ajouter('Test 2026',F+'/mcp-moderne','aucune');await ajouter('Test OAuth',F+'/mcp-oauth','oauth');
 const ids=await p.evaluate(()=>Object.fromEntries(PLUS.mcp.cfg().serveurs.map(s=>[s.nom,s.id])));
 for(const n of ['Test 2025','Test 2026','Test OAuth']){
   await p.click(`[data-co="${ids[n]}"]`);
   await p.waitForFunction(id=>{const s=PLUS.mcp.cfg().serveurs.find(x=>x.id===id);const m=document.querySelector(`[data-msg="${id}"]`);return (s&&s.actif)||(m&&/✗/.test(m.textContent))},ids[n],{timeout:30000}).catch(()=>{});
   const s=await p.evaluate(id=>PLUS.mcp.cfg().serveurs.find(x=>x.id===id),ids[n]);
   const msg=await p.evaluate(id=>{const m=document.querySelector(`[data-msg="${id}"]`);return m?m.textContent:''},ids[n]);
   note(n+' connecté, 2 outils lus',s.actif&&s.outils.length===2,msg||JSON.stringify(s.outils.map(o=>o.name+(o.lecture?':lecture':':ecrit'))));
 }
 note('jeton OAuth rangé au Coffre-fort (pas en clair dans les réglages)',await p.evaluate(id=>{const s=PLUS.mcp.cfg().serveurs.find(x=>x.id===id);const t=JSON.parse(PLUS.coffre.lire(s.coffre)||'{}');return /^at-/.test(t.access_token||'')&&!JSON.stringify(localStorage).includes(t.access_token)},ids['Test OAuth']));
 const agent=async(srv,outil,corps)=>p.evaluate(([srv,outil,corps])=>OUTILS_SYS.mcp({at:{serveur:srv,outil},corps},{agent:null}),[srv,outil,corps]);
 note('agent : addition (lecture, sans question) 2025',(await agent(ids['Test 2025'],'addition','{"a":2,"b":3}'))==='5');
 note('agent : addition 2026 (sans session)',(await agent(ids['Test 2026'],'addition','{"a":40,"b":2}'))==='42');
 note('agent : addition via OAuth',(await agent(ids['Test OAuth'],'addition','{"a":1,"b":1}'))==='2');
 reponseDialogue=false;let r=await agent(ids['Test 2025'],'noter','{"texte":"bonjour"}');note('outil qui écrit : refus respecté',/Refusé/.test(r),r);
 reponseDialogue=true;r=await agent(ids['Test 2025'],'noter','{"texte":"bonjour"}');note('outil qui écrit : accepté puis exécuté',/Note enregistrée/.test(r),r);
 await p.evaluate(id=>{const c=PLUS.mcp.cfg();c.serveurs.find(x=>x.id===id).off=['addition'];M.ecrire('mcp',c)},ids['Test 2026']);
 r=await agent(ids['Test 2026'],'addition','{"a":1,"b":1}');note('outil désactivé refusé',/non permis/.test(r),r);
 await p.evaluate(([a,b])=>{M.ecrire('projets',[{id:'pX',nom:'Projet X',note:'',creations:[],agent:'',mcp:[a]}]);M.ecrire('projetActif','pX')},[ids['Test 2025'],ids['Test OAuth']]);
 r=await agent(ids['Test OAuth'],'addition','{"a":1,"b":1}');note('projet : connecteur non choisi refusé',/non permis/.test(r),r);
 r=await agent(ids['Test 2025'],'addition','{"a":1,"b":1}');note('projet : connecteur choisi accepté',r==='2',r);
 await p.evaluate(id=>{const c=PLUS.mcp.cfg();c.serveurs.find(x=>x.id===id).agents=['codeur'];M.ecrire('mcp',c)},ids['Test 2025']);
 r=await agent(ids['Test 2025'],'addition','{"a":1,"b":1}');note('agent non autorisé refusé',/non permis/.test(r),r);
 note('documentation de l\'outil pour les agents',await p.evaluate(()=>/outil nom="mcp"/.test(DOC_OUTILS.mcp)));
 await p.evaluate(()=>{M.ecrire('projetActif','');PLUS.vueMcp()});await p.waitForTimeout(500);await p.screenshot({path:'/tmp/mcptest/mcp.png',fullPage:false});
 await p.evaluate(id=>PLUS.vueMcp&&document.querySelector(`[data-ou="${id}"]`)&&document.querySelector(`[data-ou="${id}"]`).click(),ids['Test OAuth']);await p.waitForTimeout(500);await p.screenshot({path:'/tmp/mcptest/outils.png'});
 note('aucune erreur de page',!errs.length,errs.join(' | '));
 await b.close();
 const ko=res.filter(x=>!x.ok).length;console.log(`${res.length-ko}/${res.length} réussis`);process.exit(ko?1:0);
})();
