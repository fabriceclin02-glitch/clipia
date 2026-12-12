'use strict';
/* Clipia X10 — Connecteurs MCP (Model Context Protocol).
   - Écran « 🔌 Connecteurs MCP » : serveurs prêts à brancher (ElevenLabs, AnythingMCP…) + ajout libre.
   - Connexion par OAuth (fenêtre de connexion du service) ou par clé ; jetons et clés rangés au Coffre-fort.
   - Outils de chaque serveur : activer / désactiver, « demander avant » (toujours pour un outil qui écrit).
   - Attribution par agent, choix par projet (avec réglage par défaut des nouveaux projets).
   - Outil « mcp » pour les agents.
   Transport : via Clipia AI Hub (relais /api/mcp/post), sinon appel direct (souvent bloqué par le navigateur).
   Couleurs : uniquement les variables de Clipia X10. */

/* ═══ 1. SERVEURS PRÊTS À BRANCHER ═════════════════════════════════════════
   Pour en ajouter un : une ligne de plus ici (id, nom, url, auth 'oauth' | 'cle' | 'aucune'). */
const MCP_CATALOGUE=[
  {id:'elevenlabs',nom:'ElevenLabs',ico:'🗣',url:'https://api.elevenlabs.io/v1/mcp',auth:'oauth',
   desc:'Voix, effets sonores, musique et agents vocaux ElevenLabs avec ton compte. Service externe : payant au-delà de la formule gratuite.',
   lien:'https://elevenlabs.io/docs/eleven-api/resources/mcp-server'},
  {id:'anythingmcp',nom:'AnythingMCP',ico:'🧩',url:'https://cloud.anythingmcp.com/mcp',auth:'oauth',
   desc:'Passerelle vers tes applications (Telegram, Shopify, WooCommerce, Gmail, Etsy…) configurées dans ton espace AnythingMCP. À la connexion, tu choisis ce que Clipia peut atteindre.',
   lien:'https://claude.com/marketplace/connectors/anythingmcp'},
];
const MCP_VERSION_ANCIENNE='2025-11-25',MCP_VERSION_MODERNE='2026-07-28';
const MCP_CLIENT_ID='https://fabriceclin02-glitch.github.io/clipia/app-plus/mcp-client.json';
const MCP_RETOUR='https://fabriceclin02-glitch.github.io/clipia/app-plus/mcp-retour.html';

const mcpCfg=()=>{
  const c=Object.assign({serveurs:[]},M.lire('mcp',{}));
  MCP_CATALOGUE.forEach(k=>{if(!c.serveurs.some(s=>s.id===k.id))c.serveurs.push({id:k.id,nom:k.nom,url:k.url,auth:k.auth,actif:false,catalogue:true,outils:[],off:[],demander:{},agents:'tous'})});
  return c;
};
const mcpSauver=c=>M.ecrire('mcp',c);
const mcpServeur=id=>mcpCfg().serveurs.find(s=>s.id===id);
const mcpMaj=(id,f)=>{const c=mcpCfg();const s=c.serveurs.find(x=>x.id===id);if(s){f(s);mcpSauver(c)}return s};
const coffreMcp=()=>window.PLUS&&PLUS.coffre;

/* ═══ 2. TRANSPORT HTTP ═════════════════════════════════════════════════════ */
async function mcpHttp(url,{methode='POST',entetes={},corps=null,delai=120000}={}){
  if(window.PLUS&&PLUS.hubApi&&(()=>{try{const h=M.lire('hub',{});return h.url&&h.jeton}catch(e){return false}})()){
    const {j}=await PLUS.hubApi('/api/mcp/post',{method:'POST',corps:{url,methode,entetes,corps,delai:Math.round(delai/1000)},delai:delai+10000});
    if(j.erreur&&!j.statut)throw new Error(j.erreur);
    const h={};Object.entries(j.entetes||{}).forEach(([k,v])=>h[k.toLowerCase()]=v);
    return{statut:j.statut,entetes:h,corps:j.corps||'',via:'hub'};
  }
  const ctl=new AbortController(),t=setTimeout(()=>ctl.abort(),delai);
  try{
    const r=await fetch(url,{method:methode,headers:entetes,body:corps==null?null:(typeof corps==='string'?corps:JSON.stringify(corps)),signal:ctl.signal});
    const h={};r.headers.forEach((v,k)=>h[k.toLowerCase()]=v);
    return{statut:r.status,entetes:h,corps:await r.text(),via:'direct'};
  }catch(e){throw new Error(e.name==='AbortError'?'Le serveur MCP ne répond pas (délai dépassé).':'Le navigateur bloque l\'appel direct à ce serveur MCP. Lance Clipia AI Hub sur ton ordinateur (menu → 💠 Clipia AI Hub) : il fait le relais.')}
  finally{clearTimeout(t)}
}
/* réponse JSON-RPC : JSON simple ou flux SSE (on garde le message qui porte l'id attendu) */
function mcpLire(rep,id){
  const ct=(rep.entetes['content-type']||'').toLowerCase();
  if(ct.includes('text/event-stream')){
    let trouve=null;
    rep.corps.split(/\r?\n\r?\n/).forEach(bloc=>{const data=bloc.split(/\r?\n/).filter(l=>l.startsWith('data:')).map(l=>l.slice(5).replace(/^ /,'')).join('\n');
      if(!data)return;try{const m=JSON.parse(data);if(m.id===id&&(m.result!==undefined||m.error))trouve=m}catch(e){}});
    return trouve;
  }
  try{return JSON.parse(rep.corps)}catch(e){return null}
}

/* ═══ 3. CLIENT MCP ════════════════════════════════════════════════════════
   Essaie la version « 2025 » (initialize + session) ; si le serveur ne parle que la version
   « 2026-07-28 » (sans session), bascule. */
const MCP_ETAT={};let mcpN=0;
class ErreurAuth extends Error{constructor(m,www){super(m);this.www=www}}
function b64ascii(t){const u=new TextEncoder().encode(t);let s='';u.forEach(c=>s+=String.fromCharCode(c));return btoa(s)}
const enteteSur=v=>/^[\x21-\x7e]([\x20-\x7e]*[\x21-\x7e])?$/.test(v)&&!/^=\?base64\?.*\?=$/.test(v)?v:'=?base64?'+b64ascii(v)+'?=';

async function mcpAuthEntetes(s){
  if(s.auth==='aucune')return{};
  const cf=coffreMcp();
  if(!cf||!cf.ouvert())throw new ErreurAuth('Ouvre d\'abord le Coffre-fort (menu → 🔐 Coffre-fort) : la clé de « '+s.nom+' » y est rangée.');
  const brut=s.coffre&&cf.lire(s.coffre);
  if(!brut)throw new ErreurAuth('« '+s.nom+' » n\'est pas encore connecté.');
  if(s.auth==='cle'){const nom=s.entete||'Authorization';return{[nom]:(nom.toLowerCase()==='authorization'?(s.prefixe??'Bearer ')+brut:brut)}}
  let t;try{t=JSON.parse(brut)}catch(e){throw new ErreurAuth('Jeton illisible : reconnecte « '+s.nom+' ».')}
  if(t.expires_at&&Date.now()>t.expires_at-60000&&t.refresh_token)t=await oauthRafraichir(s,t);
  return{Authorization:'Bearer '+t.access_token};
}

async function mcpEnvoyer(s,methode,params,{notif=false,essai=0}={}){
  const et=MCP_ETAT[s.id]||(MCP_ETAT[s.id]={});
  const id=notif?undefined:++mcpN;
  const moderne=et.mode==='moderne';
  const p=Object.assign({},params||{});
  if(moderne&&!notif)p._meta=Object.assign({},p._meta,{'io.modelcontextprotocol/protocolVersion':MCP_VERSION_MODERNE,'io.modelcontextprotocol/clientInfo':{name:'Clipia X10',version:'10.2'},'io.modelcontextprotocol/clientCapabilities':{}});
  const msg={jsonrpc:'2.0',method:methode};if(!notif)msg.id=id;if(Object.keys(p).length)msg.params=p;
  const h=Object.assign({'Content-Type':'application/json','Accept':'application/json, text/event-stream','Mcp-Method':methode,
    'MCP-Protocol-Version':moderne?MCP_VERSION_MODERNE:(et.version||MCP_VERSION_ANCIENNE)},await mcpAuthEntetes(s));
  if(p.name&&(methode==='tools/call'||methode==='prompts/get'))h['Mcp-Name']=enteteSur(String(p.name));
  if(!moderne&&et.session)h['Mcp-Session-Id']=et.session;
  const rep=await mcpHttp(s.url,{entetes:h,corps:msg});
  if(rep.statut===401||rep.statut===403&&/invalid_token|insufficient_scope/.test(rep.entetes['www-authenticate']||'')){
    if(s.auth==='oauth'&&essai===0){const t=oauthJeton(s);if(t&&t.refresh_token){try{await oauthRafraichir(s,t);return mcpEnvoyer(s,methode,params,{notif,essai:1})}catch(e){}}}
    throw new ErreurAuth('« '+s.nom+' » demande une connexion (401).',rep.entetes['www-authenticate']||'');
  }
  if(rep.statut===404&&et.session&&!moderne&&essai===0){delete et.session;delete et.pret;await mcpInit(s);return mcpEnvoyer(s,methode,params,{notif,essai:1})}
  if(notif)return null;
  const m=mcpLire(rep,id);
  if(!m)throw new Error('Réponse illisible du serveur MCP (HTTP '+rep.statut+') : '+String(rep.corps).replace(/\s+/g,' ').slice(0,160));
  if(m.error){const e=new Error(m.error.message||('Erreur MCP '+m.error.code));e.code=m.error.code;e.data=m.error.data;e.statut=rep.statut;throw e}
  if(rep.entetes['mcp-session-id'])et.session=rep.entetes['mcp-session-id'];
  return m.result;
}

async function mcpInit(s){
  const et=MCP_ETAT[s.id]||(MCP_ETAT[s.id]={});
  if(et.pret)return et;
  try{
    const r=await mcpEnvoyer(s,'initialize',{protocolVersion:MCP_VERSION_ANCIENNE,capabilities:{},clientInfo:{name:'Clipia X10',version:'10.2'}});
    et.version=r.protocolVersion||MCP_VERSION_ANCIENNE;et.info=r.serverInfo||{};et.mode='ancienne';
    await mcpEnvoyer(s,'notifications/initialized',null,{notif:true});
  }catch(e){
    if(e instanceof ErreurAuth)throw e;
    const sup=e.data&&(e.data.supported||[]);
    if(sup&&sup.includes(MCP_VERSION_MODERNE)||/protocol version/i.test(e.message)){et.mode='moderne';et.info={}}
    else throw e;
  }
  et.pret=true;return et;
}
async function mcpOutils(s){
  await mcpInit(s);let tout=[],curseur;
  for(let i=0;i<20;i++){const r=await mcpEnvoyer(s,'tools/list',curseur?{cursor:curseur}:{});tout=tout.concat(r.tools||[]);curseur=r.nextCursor;if(!curseur)break}
  return tout.map(t=>({name:t.name,title:t.title||(t.annotations&&t.annotations.title)||'',description:t.description||'',inputSchema:t.inputSchema||{},
    lecture:!!(t.annotations&&t.annotations.readOnlyHint===true),destructif:!!(t.annotations&&t.annotations.destructiveHint)}));
}
function mcpEntetesParam(outil,args){
  /* x-mcp-header (révision 2026-07-28) : recopier les paramètres marqués dans des en-têtes */
  const h={};const parcours=(sch,val)=>{if(!sch||!sch.properties||!val)return;for(const [k,d] of Object.entries(sch.properties)){if(d&&d['x-mcp-header']&&val[k]!=null&&typeof val[k]!=='object')h['Mcp-Param-'+d['x-mcp-header']]=enteteSur(String(val[k]));if(d&&d.type==='object')parcours(d,val[k])}};
  parcours(outil&&outil.inputSchema,args);return h;
}
async function mcpAppeler(s,nom,args){
  await mcpInit(s);
  const r=await mcpEnvoyer(s,'tools/call',{name:nom,arguments:args||{}});
  const txt=(r.content||[]).map(c=>c.type==='text'?c.text:c.type==='image'?'[image '+(c.mimeType||'')+']':c.type==='audio'?'[audio '+(c.mimeType||'')+']':c.type==='resource_link'?'[lien '+(c.uri||'')+']':c.type==='resource'?'[ressource '+((c.resource||{}).uri||'')+']':JSON.stringify(c)).join('\n');
  return{texte:txt||(r.structuredContent?JSON.stringify(r.structuredContent):''),erreur:!!r.isError,brut:r};
}

/* ═══ 4. OAUTH 2.1 (PKCE) ══════════════════════════════════════════════════
   Découverte : en-tête WWW-Authenticate → métadonnées de la ressource → serveur d'autorisation.
   Client : document de métadonnées hébergé (CIMD) si le serveur l'accepte, sinon inscription dynamique.
   Connexion dans une fenêtre du service ; retour par app-plus/mcp-retour.html. */
const b64url=u=>{let s='';new Uint8Array(u).forEach(c=>s+=String.fromCharCode(c));return btoa(s).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'')};
const aleatoire=n=>b64url(crypto.getRandomValues(new Uint8Array(n)));
async function mcpGetJson(url){const r=await mcpHttp(url,{methode:'GET',entetes:{Accept:'application/json'},delai:30000});if(r.statut!==200)return null;try{return JSON.parse(r.corps)}catch(e){return null}}
function oauthJeton(s){const cf=coffreMcp();if(!cf||!cf.ouvert()||!s.coffre)return null;try{return JSON.parse(cf.lire(s.coffre))}catch(e){return null}}
async function oauthDecouvrir(s,www){
  const u=new URL(s.url);let rm=null;
  const m=/resource_metadata="([^"]+)"/.exec(www||'');
  const essais=(m?[m[1]]:[]).concat([u.origin+'/.well-known/oauth-protected-resource'+u.pathname.replace(/\/$/,''),u.origin+'/.well-known/oauth-protected-resource']);
  for(const e of essais){rm=await mcpGetJson(e);if(rm)break}
  const as=(rm&&rm.authorization_servers&&rm.authorization_servers[0])||u.origin;
  const a=new URL(as);const chemin=a.pathname.replace(/\/$/,'');
  const cands=chemin&&chemin!=='/'?[a.origin+'/.well-known/oauth-authorization-server'+chemin,a.origin+'/.well-known/openid-configuration'+chemin,as.replace(/\/$/,'')+'/.well-known/openid-configuration']:[a.origin+'/.well-known/oauth-authorization-server',a.origin+'/.well-known/openid-configuration'];
  let meta=null;for(const c of cands){meta=await mcpGetJson(c);if(meta&&meta.authorization_endpoint)break}
  if(!meta||!meta.authorization_endpoint)throw new Error('Impossible de trouver la page de connexion de « '+s.nom+' ».');
  const portee=(/scope="([^"]+)"/.exec(www||'')||[])[1]||(rm&&rm.scopes_supported?rm.scopes_supported.join(' '):'');
  return{meta,ressource:(rm&&rm.resource)||s.url,portee};
}
async function oauthClient(s,meta){
  if(meta.client_id_metadata_document_supported)return MCP_CLIENT_ID;
  const deja=(M.lire('mcpClients',{}))[meta.issuer||meta.authorization_endpoint];if(deja)return deja;
  if(!meta.registration_endpoint)throw new Error('« '+s.nom+' » ne permet pas à Clipia de s\'inscrire automatiquement.');
  const r=await mcpHttp(meta.registration_endpoint,{entetes:{'Content-Type':'application/json',Accept:'application/json'},corps:{client_name:'Clipia X10',client_uri:'https://fabriceclin02-glitch.github.io/clipia/',redirect_uris:[MCP_RETOUR],grant_types:['authorization_code','refresh_token'],response_types:['code'],token_endpoint_auth_method:'none'}});
  let j=null;try{j=JSON.parse(r.corps)}catch(e){}
  if(!j||!j.client_id)throw new Error('Inscription refusée par « '+s.nom+' » (HTTP '+r.statut+').');
  const l=M.lire('mcpClients',{});l[meta.issuer||meta.authorization_endpoint]=j.client_id;M.ecrire('mcpClients',l);return j.client_id;
}
async function oauthJetonPost(url,champs){
  const corps=Object.entries(champs).filter(([,v])=>v!=null&&v!=='').map(([k,v])=>encodeURIComponent(k)+'='+encodeURIComponent(v)).join('&');
  const r=await mcpHttp(url,{entetes:{'Content-Type':'application/x-www-form-urlencoded',Accept:'application/json'},corps,delai:30000});
  let j=null;try{j=JSON.parse(r.corps)}catch(e){}
  if(!j||!j.access_token)throw new Error('Jeton refusé (HTTP '+r.statut+')'+(j&&j.error?' : '+j.error:''));
  return j;
}
async function oauthRanger(s,j,base){
  const t=Object.assign({},base,{access_token:j.access_token,refresh_token:j.refresh_token||base.refresh_token,expires_at:j.expires_in?Date.now()+j.expires_in*1000:null});
  const id=await coffreMcp().ecrire({id:s.coffre,type:'MCP',nom:'MCP '+s.nom,cle:JSON.stringify(t)});
  mcpMaj(s.id,x=>{x.coffre=id});s.coffre=id;return t;
}
async function oauthRafraichir(s,t){
  const j=await oauthJetonPost(t.token_endpoint,{grant_type:'refresh_token',refresh_token:t.refresh_token,client_id:t.client_id,resource:t.resource});
  return oauthRanger(s,j,t);
}
function attendreRetour(etat,delai=600000){
  return new Promise((ok,ko)=>{
    let fini=false;const fin=(f,v)=>{if(fini)return;fini=true;clearInterval(iv);clearTimeout(to);try{bc&&bc.close()}catch(e){}f(v)};
    const lire=()=>{try{const r=JSON.parse(localStorage.getItem('clipia-mcp-retour')||'null');if(r&&r.state===etat){localStorage.removeItem('clipia-mcp-retour');fin(r.error?ko:ok,r.error?new Error('Connexion refusée : '+r.error):r)}}catch(e){}};
    let bc=null;try{bc=new BroadcastChannel('clipia-mcp');bc.onmessage=e=>{if(e.data&&e.data.state===etat)lire()}}catch(e){}
    const iv=setInterval(lire,800),to=setTimeout(()=>fin(ko,new Error('Connexion abandonnée (10 minutes).')),delai);
  });
}
async function oauthConnecter(s,www){
  const cf=coffreMcp();if(!cf||!cf.ouvert())throw new Error('Ouvre d\'abord le Coffre-fort : le jeton de connexion y sera rangé.');
  if(location.origin!=='https://fabriceclin02-glitch.github.io')throw new Error('La connexion par compte se fait depuis Clipia en ligne (https://fabriceclin02-glitch.github.io/clipia/x10/), pas depuis cette version.');
  const {meta,ressource,portee}=await oauthDecouvrir(s,www);
  const client_id=await oauthClient(s,meta);
  const verif=aleatoire(48),defi=b64url(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(verif))),etat=aleatoire(18);
  const q=new URLSearchParams({response_type:'code',client_id,redirect_uri:MCP_RETOUR,code_challenge:defi,code_challenge_method:'S256',state:etat,resource:ressource});
  if(portee)q.set('scope',portee);
  const f=window.open(meta.authorization_endpoint+(meta.authorization_endpoint.includes('?')?'&':'?')+q,'clipia-mcp','width=520,height=720');
  if(!f)throw new Error('La fenêtre de connexion a été bloquée : autorise les fenêtres pour Clipia.');
  const r=await attendreRetour(etat);
  const j=await oauthJetonPost(meta.token_endpoint,{grant_type:'authorization_code',code:r.code,redirect_uri:MCP_RETOUR,client_id,code_verifier:verif,resource:ressource});
  await oauthRanger(s,j,{client_id,token_endpoint:meta.token_endpoint,resource:ressource});
  delete MCP_ETAT[s.id];
}

/* ═══ 5. QUI PEUT UTILISER QUOI ════════════════════════════════════════════ */
const projetActif=()=>{const id=M.lire('projetActif','');return id?(M.lire('projets',[]).find(p=>p.id===id)||null):null};
function mcpPermis(agentId){
  const pa=projetActif();const dansProjet=pa?(pa.mcp||M.lire('mcpDefautProjet',null)||null):null;
  return mcpCfg().serveurs.filter(s=>s.actif&&s.outils&&s.outils.length)
    .filter(s=>s.agents==='tous'||(Array.isArray(s.agents)&&s.agents.includes(agentId||'clipia')))
    .filter(s=>!dansProjet||dansProjet.includes(s.id));
}
const outilsActifs=s=>(s.outils||[]).filter(o=>!(s.off||[]).includes(o.name));
const doitDemander=(s,o)=>!o.lecture||(s.demander||{})[o.name]===true;

/* ═══ 6. ÉCRANS ════════════════════════════════════════════════════════════ */
{
  const st=document.createElement('style');
  st.textContent=`.mcps{background:var(--carte);border:1px solid var(--bord);border-radius:16px;padding:12px 14px;margin:0 0 12px}
.mcps .tete{display:flex;align-items:center;gap:10px}.mcps .tete b{font-size:16px}.mcps .ico{font-size:24px}
.mcpo{display:flex;align-items:flex-start;gap:8px;padding:7px 0;border-bottom:1px solid var(--bord)}.mcpo:last-child{border:0}
.mcpo input[type=checkbox]{width:20px;height:20px;flex:none;margin-top:2px}.mcpe{font-size:12px;padding:1px 7px;border-radius:99px;border:1px solid var(--bord);color:var(--doux)}
.mcpe.w{border-color:var(--alerte);color:var(--alerte)}.mcpe.r{border-color:var(--ok);color:var(--ok)}`;
  document.head.appendChild(st);
}
function etatTexte(s){
  if(!s.actif)return '<span class="aide">non connecté</span>';
  return '<span class="ok">✓ connecté</span> · '+outilsActifs(s).length+' outil(s) actif(s) sur '+(s.outils||[]).length;
}
function vueMcp(){
  const c=mcpCfg(),cf=coffreMcp(),hub=(()=>{const h=M.lire('hub',{});return !!(h.url&&h.jeton)})();
  const pa=projetActif();
  libre(`<div id="mcpBandeau"></div><h2>🔌 Connecteurs MCP</h2>
  <p class="aide">Un connecteur MCP branche Clipia et tes agents sur un service (voix, applis, données…). Tu choisis quels outils sont permis, pour quels agents et pour quels projets. Clés et jetons sont rangés au 🔐 Coffre-fort. Un outil qui modifie quelque chose demande toujours ton accord.</p>
  ${hub?'':`<div class="mcps"><span class="ko">Clipia AI Hub n'est pas connecté.</span> <span class="aide">La plupart des serveurs MCP refusent les appels venant directement d'une page web : sur ordinateur, lance le hub, il fait le relais. Sur le téléphone (APK), les connecteurs MCP ne sont pas encore disponibles.</span><div class="hubr"><button class="btn" id="mcH">💠 Clipia AI Hub</button></div></div>`}
  ${cf&&!cf.ouvert()?`<div class="mcps"><span class="aide">🔐 Le Coffre-fort est verrouillé : ouvre-le pour connecter ou utiliser un connecteur.</span><div class="champ" style="margin-top:8px"><input type="password" id="mcP" placeholder="Mot de passe du Coffre-fort" autocomplete="off"></div><div class="hubr"><button class="btn p" id="mcO">Ouvrir le coffre</button></div></div>`:''}
  <div class="mcps"><b>Projet en cours :</b> ${pa?esc(pa.nom):'aucun (tous les connecteurs actifs servent)'} <span class="aide">— choisis les connecteurs de chaque projet dans 📁 Projets.</span></div>
  ${c.serveurs.map(s=>{const k=MCP_CATALOGUE.find(x=>x.id===s.id)||{};return `<div class="mcps"><div class="tete"><span class="ico">${k.ico||'🔌'}</span><div style="flex:1"><b>${esc(s.nom)}</b><br><span class="aide">${esc(s.url)}</span></div></div>
    ${k.desc?`<p class="aide" style="margin:6px 0">${esc(k.desc)}</p>`:''}<div>${etatTexte(s)} · <span class="aide">connexion : ${{oauth:'compte (OAuth)',cle:'clé',aucune:'libre'}[s.auth]||s.auth}</span></div>
    <div class="hubr"><button class="btn ${s.actif?'':'p'}" data-co="${esc(s.id)}">${s.actif?'↻ Reconnecter / actualiser':'Se connecter'}</button>${s.actif?`<button class="btn" data-ou="${esc(s.id)}">⚙️ Outils et agents</button><button class="btn" data-de="${esc(s.id)}">Déconnecter</button>`:''}${s.catalogue?'':`<button class="btn" style="flex:0 0 52px" data-su="${esc(s.id)}" title="Retirer">✕</button>`}${k.lien?`<a class="btn" style="flex:0 0 52px" href="${esc(k.lien)}" target="_blank" rel="noopener" title="Documentation">ℹ️</a>`:''}</div>
    <p class="aide" data-msg="${esc(s.id)}"></p></div>`}).join('')}
  <h3>Ajouter un serveur MCP</h3><div class="mcps">
   <div class="champ"><label>Nom</label><input type="text" id="mcN" placeholder="ex. Mon serveur"></div>
   <div class="champ"><label>Adresse (https://…)</label><input type="url" id="mcU" placeholder="https://exemple.com/mcp"></div>
   <div class="champ"><label>Connexion</label><select id="mcA"><option value="oauth">Compte du service (OAuth)</option><option value="cle">Clé API</option><option value="aucune">Aucune</option></select></div>
   <div class="champ" id="mcEB" style="display:none"><label>En-tête de la clé</label><input type="text" id="mcE" value="Authorization"><span class="aide">« Authorization » envoie « Bearer &lt;clé&gt; ». Sinon la clé est envoyée telle quelle (ex. X-API-Key).</span></div>
   <div class="hubr"><button class="btn p" id="mcAj">Ajouter</button></div></div>`,r=>{
    const h=$('#mcH',r);if(h)h.onclick=()=>PLUS.vueHub&&PLUS.vueHub();
    const o=$('#mcO',r);if(o)o.onclick=async()=>{if(await cf.ouvrir($('#mcP',r).value))vueMcp();else toast('<span class="ko">Mot de passe incorrect.</span>')};
    $('#mcA',r).onchange=()=>{$('#mcEB',r).style.display=$('#mcA',r).value==='cle'?'':'none'};
    $('#mcAj',r).onclick=()=>{const n=$('#mcN',r).value.trim(),u=$('#mcU',r).value.trim();if(!n||!/^https:\/\/|^http:\/\/(127\.0\.0\.1|localhost)/.test(u))return toast('Nom et adresse https:// nécessaires.');
      const c=mcpCfg();c.serveurs.push({id:'s'+Date.now().toString(36),nom:n,url:u,auth:$('#mcA',r).value,entete:$('#mcE',r).value.trim()||'Authorization',actif:false,outils:[],off:[],demander:{},agents:'tous'});mcpSauver(c);vueMcp()};
    r.querySelectorAll('[data-co]').forEach(b=>b.onclick=()=>connecter(b.dataset.co,r));
    r.querySelectorAll('[data-ou]').forEach(b=>b.onclick=()=>vueMcpOutils(b.dataset.ou));
    r.querySelectorAll('[data-de]').forEach(b=>b.onclick=async()=>{if(!confirm('Déconnecter ce service ? Ses outils ne seront plus utilisés.'))return;const s=mcpServeur(b.dataset.de);try{if(s.coffre&&cf&&cf.ouvert())await cf.retirer(s.coffre)}catch(e){}mcpMaj(s.id,x=>{x.actif=false;delete x.coffre});delete MCP_ETAT[s.id];vueMcp()});
    r.querySelectorAll('[data-su]').forEach(b=>b.onclick=()=>{if(!confirm('Retirer ce serveur de la liste ?'))return;const c=mcpCfg();c.serveurs=c.serveurs.filter(x=>x.id!==b.dataset.su);mcpSauver(c);vueMcp()});
  });
}
async function connecter(id,r){
  const s=mcpServeur(id),msg=r.querySelector(`[data-msg="${id}"]`),dire=t=>{if(msg)msg.innerHTML=t};
  try{
    const cf=coffreMcp();
    if(s.auth==='cle'&&(!s.coffre||!cf.lire(s.coffre))){
      if(!cf||!cf.ouvert())throw new Error('Ouvre d\'abord le Coffre-fort (au-dessus).');
      const k=prompt('Clé API de « '+s.nom+' » (elle sera rangée au Coffre-fort) :');if(!k)return;
      const cid=await cf.ecrire({type:'MCP',nom:'MCP '+s.nom,cle:k.trim()});mcpMaj(id,x=>{x.coffre=cid});s.coffre=cid;
    }
    delete MCP_ETAT[id];dire('Connexion…');
    let outils;
    try{outils=await mcpOutils(s)}
    catch(e){
      if(!(e instanceof ErreurAuth)||s.auth!=='oauth')throw e;
      if(!cf||!cf.ouvert())throw new Error('Ouvre d\'abord le Coffre-fort (au-dessus) : le jeton de connexion y sera rangé.');
      dire('Une fenêtre de connexion de '+esc(s.nom)+' s\'ouvre : connecte-toi puis reviens ici.');
      await oauthConnecter(mcpServeur(id),e.www);outils=await mcpOutils(mcpServeur(id));
    }
    mcpMaj(id,x=>{x.actif=true;x.outils=outils;x.info=(MCP_ETAT[id]||{}).info||{};x.maj=Date.now()});
    toast('🔌 '+esc(s.nom)+' connecté : '+outils.length+' outil(s).',2500);vueMcp();
  }catch(e){dire('<span class="ko">✗ '+esc(e.message)+'</span>')}
}
function vueMcpOutils(id){
  const s=mcpServeur(id);if(!s)return vueMcp();
  const ags=[{id:'clipia',nom:'Clipia'}].concat(E.agents.map(a=>({id:a.id,nom:a.nom})));
  libre(`<h2>🔌 ${esc(s.nom)} : outils et agents</h2>
  <p class="aide">Coche les outils permis. <span class="mcpe w">écrit</span> = il modifie quelque chose : Clipia te demande toujours avant. <span class="mcpe r">lecture</span> = il lit seulement ; tu peux quand même exiger ton accord.</p>
  <div class="mcps">${(s.outils||[]).map(o=>`<div class="mcpo"><input type="checkbox" data-on="${esc(o.name)}" ${(s.off||[]).includes(o.name)?'':'checked'}><div style="flex:1"><b>${esc(o.title||o.name)}</b> <span class="mcpe ${o.lecture?'r':'w'}">${o.lecture?'lecture':'écrit'}</span><br><span class="aide">${esc(o.description).slice(0,220)}</span>
    ${o.lecture?`<label class="aide" style="display:block;margin-top:4px"><input type="checkbox" data-dem="${esc(o.name)}" ${(s.demander||{})[o.name]?'checked':''} style="width:16px;height:16px;vertical-align:middle"> demander avant</label>`:''}</div></div>`).join('')||'<span class="aide">Aucun outil.</span>'}</div>
  <h3>Agents qui peuvent s'en servir</h3><div class="mcps"><label class="mcpo"><input type="checkbox" id="mcTous" ${s.agents==='tous'?'checked':''}><b>Tous les agents</b></label>
  <div id="mcAg" style="${s.agents==='tous'?'display:none':''}">${ags.map(a=>`<label class="mcpo"><input type="checkbox" data-ag="${esc(a.id)}" ${Array.isArray(s.agents)&&s.agents.includes(a.id)?'checked':''}>${esc(a.nom)}</label>`).join('')}</div></div>
  <h3>Essayer un outil</h3><div class="mcps"><div class="champ"><select id="mcT">${outilsActifs(s).map(o=>`<option>${esc(o.name)}</option>`).join('')}</select></div>
  <div class="champ"><label>Paramètres (JSON)</label><textarea id="mcJ" rows="3">{}</textarea></div><div class="hubr"><button class="btn p" id="mcGo">▶ Lancer</button></div><pre class="aide" id="mcR" style="white-space:pre-wrap"></pre></div>
  <div class="hubr"><button class="btn" id="mcRet">← Connecteurs MCP</button></div>`,r=>{
    const majS=f=>{mcpMaj(id,f)};
    r.querySelectorAll('[data-on]').forEach(b=>b.onchange=()=>majS(x=>{x.off=(x.off||[]).filter(n=>n!==b.dataset.on);if(!b.checked)x.off.push(b.dataset.on)}));
    r.querySelectorAll('[data-dem]').forEach(b=>b.onchange=()=>majS(x=>{x.demander=x.demander||{};x.demander[b.dataset.dem]=b.checked}));
    $('#mcTous',r).onchange=()=>{const t=$('#mcTous',r).checked;$('#mcAg',r).style.display=t?'none':'';majS(x=>{x.agents=t?'tous':[...r.querySelectorAll('[data-ag]:checked')].map(c=>c.dataset.ag)})};
    r.querySelectorAll('[data-ag]').forEach(b=>b.onchange=()=>majS(x=>{x.agents=[...r.querySelectorAll('[data-ag]:checked')].map(c=>c.dataset.ag)}));
    const sel=$('#mcT',r),ex=()=>{const o=(s.outils||[]).find(x=>x.name===sel.value);const p={};Object.keys((o&&o.inputSchema&&o.inputSchema.properties)||{}).forEach(k=>p[k]='');$('#mcJ',r).value=JSON.stringify(p,null,1)};
    if(sel){sel.onchange=ex;ex()}
    $('#mcGo',r).onclick=async()=>{const R=$('#mcR',r);let a;try{a=JSON.parse($('#mcJ',r).value||'{}')}catch(e){return R.textContent='JSON invalide.'}
      const o=(s.outils||[]).find(x=>x.name===sel.value);if(o&&doitDemander(s,o)&&!confirm('Lancer « '+o.name+' » sur '+s.nom+' ?\n'+JSON.stringify(a).slice(0,400)))return;
      R.textContent='…';try{const x=await mcpAppeler(mcpServeur(id),sel.value,a);R.innerHTML=(x.erreur?'<span class="ko">':'<span>')+esc(x.texte)+'</span>'}catch(e){R.innerHTML='<span class="ko">'+esc(e.message)+'</span>'}};
    $('#mcRet',r).onclick=vueMcp;
  });
}
/* bloc « Connecteurs MCP » dans la fiche d'un projet (appelé par plus-outils.js) */
function mcpBlocProjet(p,zone,sauverProjets){
  if(!zone)return;const ser=mcpCfg().serveurs.filter(s=>s.actif);
  const choisis=p.mcp||M.lire('mcpDefautProjet',null)||ser.map(s=>s.id);
  zone.innerHTML=`<h3>🔌 Connecteurs MCP de ce projet</h3>${ser.length?`<div class="mcps">${ser.map(s=>`<label class="mcpo"><input type="checkbox" data-pm="${esc(s.id)}" ${choisis.includes(s.id)?'checked':''}><b>${esc(s.nom)}</b></label>`).join('')}
    <label class="aide" style="display:block;margin-top:6px"><input type="checkbox" id="pmDef" style="width:16px;height:16px;vertical-align:middle"> utiliser ce choix par défaut pour les nouveaux projets</label></div>`:'<p class="aide">Aucun connecteur connecté (menu → 🔌 Connecteurs MCP).</p>'}`;
  const lire=()=>[...zone.querySelectorAll('[data-pm]:checked')].map(c=>c.dataset.pm);
  zone.querySelectorAll('[data-pm]').forEach(c=>c.onchange=()=>{p.mcp=lire();sauverProjets();if(zone.querySelector('#pmDef').checked)M.ecrire('mcpDefautProjet',p.mcp)});
  const d=zone.querySelector('#pmDef');if(d)d.onchange=()=>{if(d.checked){M.ecrire('mcpDefautProjet',lire());toast('Choix par défaut enregistré.',1500)}};
}

/* ═══ 7. OUTIL DES AGENTS « mcp » ══════════════════════════════════════════ */
{
  if(!TOUS_OUTILS.includes('mcp'))TOUS_OUTILS.push('mcp');
  LIBELLE_OUTIL.mcp='Connecteurs MCP (ElevenLabs, AnythingMCP…)';
  Object.defineProperty(DOC_OUTILS,'mcp',{configurable:true,enumerable:true,get(){
    const l=mcpPermis(null).map(s=>s.id+' : '+outilsActifs(s).map(o=>o.name+(o.description?' ('+o.description.replace(/\s+/g,' ').slice(0,80)+')':'')).join(' ; ')).join(' | ');
    return '<outil nom="mcp" serveur="identifiant" outil="nom_de_l_outil">{paramètres en JSON}</outil> — appelle un outil d\'un connecteur MCP de la personne.'+(l?' Disponibles : '+l+'.':' Aucun connecteur connecté pour l\'instant : propose à la personne d\'en connecter un (menu → 🔌 Connecteurs MCP).')+' Les outils qui modifient quelque chose attendent son accord.';
  }});
  OUTILS_SYS.mcp=async(a,ctx)=>{
    const at=a.at||{},agent=(ctx.agent&&ctx.agent.id)||'clipia',et=ctx.etape||(()=>{});
    const s=mcpPermis(agent).find(x=>x.id===(at.serveur||'').trim());
    if(!s)return 'Connecteur « '+(at.serveur||'?')+' » absent, non connecté, ou non permis pour cet agent / ce projet. Disponibles : '+(mcpPermis(agent).map(x=>x.id).join(', ')||'aucun')+'.';
    const o=outilsActifs(s).find(x=>x.name===(at.outil||'').trim());
    if(!o)return 'Outil « '+(at.outil||'?')+' » non permis sur '+s.nom+'. Permis : '+outilsActifs(s).map(x=>x.name).join(', ')+'.';
    let args={};const c=(a.corps||'').trim();if(c){try{args=JSON.parse(c)}catch(e){return 'Paramètres : JSON invalide.'}}
    if(doitDemander(s,o)){et('J\'attends ton accord…');if(!confirm('🔌 '+(ctx.agent?ctx.agent.nom:'Clipia')+' veut utiliser « '+(o.title||o.name)+' » sur '+s.nom+(o.lecture?'':' (modifie quelque chose)')+'.\n\n'+JSON.stringify(args,null,1).slice(0,600)+'\n\nAccepter ?'))return 'Refusé par la personne. N\'insiste pas, propose autre chose.'}
    et('Connecteur '+s.nom+' : '+o.name+'…');
    try{const r=await mcpAppeler(s,o.name,args);journalMcp(agent,s,o,r.erreur?'echec':'fait');return (r.erreur?'ÉCHEC : ':'')+r.texte.slice(0,6000)}
    catch(e){journalMcp(agent,s,o,'echec');return 'ÉCHEC : '+e.message}
  };
  (()=>{if(M.lire('outilMcp1'))return;let maj=false;E.agents.forEach(a=>{if(Array.isArray(a.outils)&&!a.outils.includes('mcp')){a.outils.push('mcp');maj=true}});M.ecrire('outilMcp1',true);if(maj)sauver()})();
}
function journalMcp(agent,s,o,etat){const j=M.lire('mcpJournal',[]);j.unshift({d:new Date().toISOString(),agent,serveur:s.id,outil:o.name,etat});M.ecrire('mcpJournal',j.slice(0,200))}

/* ═══ 8. MENUS ═════════════════════════════════════════════════════════════ */
if(window.OUTILS_PLUS){
  if(!OUTILS_PLUS.some(x=>x.id==='mcp'))OUTILS_PLUS.splice(2,0,{id:'mcp',ico:'🔌',nom:'Connecteurs MCP',ouvrir:vueMcp});
  if(window.PLUS&&PLUS.majTiroir)try{PLUS.majTiroir()}catch(e){}
}
/* liste simple pour d'autres écrans (présentation animée) : nom, icône, état */
const mcpListe=()=>mcpCfg().serveurs.map(s=>{const k=MCP_CATALOGUE.find(x=>x.id===s.id)||{};return{id:s.id,nom:s.nom,ico:k.ico||'🔌',desc:k.desc||'',connecte:!!s.actif,outils:outilsActifs(s).length}});
window.PLUS=Object.assign(window.PLUS||{},{vueMcp,mcpBlocProjet,mcpListe,mcp:{cfg:mcpCfg,outils:mcpOutils,appeler:mcpAppeler,permis:mcpPermis,catalogue:MCP_CATALOGUE}});
document.dispatchEvent(new CustomEvent('clipia-mcp-pret'));
