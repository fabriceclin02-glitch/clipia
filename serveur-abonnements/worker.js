/**
 * CLIPIA X10 Ultra — serveur d'abonnements (Cloudflare Worker, offre gratuite : 100 000 requêtes/jour).
 * Rôle : après un paiement Stripe, donner au client son CODE d'abonnement signé (CLIPA-…), et lui
 * redonner chaque mois le code du mois suivant tant que l'abonnement Stripe est actif.
 * Pas de base de données : tout est relu chez Stripe à chaque demande.
 *
 *   GET  /merci?session_id=cs_…      page de retour Stripe (success_url) : affiche le code et peut l'envoyer par e-mail
 *   POST /renouveler {email, code}   l'appli redemande le code du mois (preuve : l'ancien code signé, même expiré)
 *   GET  /                           page d'état (« serveur en marche »)
 *
 * Secrets Cloudflare (Settings → Variables and Secrets → type « Secret ») — JAMAIS dans le code ni sur GitHub :
 *   STRIPE_SECRET_KEY      clé secrète Stripe (sk_live_… ; ou une clé restreinte rk_ avec lecture Checkout Sessions, Customers, Subscriptions, Products)
 *   CLIPIA_ABO_CLE_PRIVEE  champ « cle » du fichier Clipia-ABONNEMENTS-CLE-PRIVEE.json
 *   RESEND_KEY             (facultatif) clé API Resend pour envoyer le code par e-mail
 * Variables simples : APP (adresse de l'appli web, ex. https://fabriceclin02-glitch.github.io/clipia/app-plus/), MAIL_DE (« Clipia <abonnement@ton-domaine.fr> »).
 * Côté Stripe : chaque produit porte la metadata plan=depart|pro|ultra (et app=clipia-x10) ; chaque Payment Link
 * a comme page de confirmation : https://<ton-worker>.workers.dev/merci?session_id={CHECKOUT_SESSION_ID}
 */
const ALPHA = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
const JOUR0 = Date.UTC(2026, 0, 1), JOUR = 86400000;
const PLANS = { depart: 1, pro: 2, ultra: 3 };
const PAR_MONTANT = { 500: 'depart', 1900: 'pro', 4900: 'ultra' };
const b32 = (buf) => { let bits = 0, v = 0, o = ''; for (const b of buf) { v = ((v << 8) | b) & 0xffff; bits += 8; while (bits >= 5) { o += ALPHA[(v >>> (bits - 5)) & 31]; bits -= 5; } } if (bits) o += ALPHA[(v << (5 - bits)) & 31]; return o; };
const deB32 = (s) => { let bits = 0, v = 0; const o = []; for (const ch of s) { const i = ALPHA.indexOf(ch); if (i < 0) continue; v = ((v << 5) | i) & 0xffff; bits += 5; if (bits >= 8) { o.push((v >>> (bits - 8)) & 255); bits -= 8; } } return new Uint8Array(o); };
const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'content-type', 'access-control-allow-methods': 'GET,POST,OPTIONS' };
const json = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { 'content-type': 'application/json; charset=utf-8', ...CORS } });
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const b64 = (s) => Uint8Array.from(atob(s), c => c.charCodeAt(0));

async function empreinte(email) { const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(String(email).trim().toLowerCase())); return new Uint8Array(d).slice(0, 4); }
async function clePrivee(env) { return crypto.subtle.importKey('pkcs8', b64(env.CLIPIA_ABO_CLE_PRIVEE), { name: 'Ed25519' }, false, ['sign']); }
async function clePublique(env) {
  // la clé publique se déduit de la clé privée PKCS#8 (les 32 derniers octets sont la graine) : on passe par un export JWK
  const k = await crypto.subtle.importKey('pkcs8', b64(env.CLIPIA_ABO_CLE_PRIVEE), { name: 'Ed25519' }, true, ['sign']);
  const jwk = await crypto.subtle.exportKey('jwk', k);
  return crypto.subtle.importKey('jwk', { kty: 'OKP', crv: 'Ed25519', x: jwk.x }, { name: 'Ed25519' }, false, ['verify']);
}

export async function fabriquerCode(env, plan, email, finMs, debutMs = Date.now()) {
  const msg = new Uint8Array(16);
  const j0 = Math.floor((debutMs - JOUR0) / JOUR), j1 = Math.max(j0, Math.floor((finMs - 1 - JOUR0) / JOUR));
  msg[0] = 0x41; msg[1] = PLANS[plan]; crypto.getRandomValues(msg.subarray(2, 6)); msg.set(await empreinte(email), 6);
  msg[10] = j0 >> 8; msg[11] = j0 & 255; msg[12] = j1 >> 8; msg[13] = j1 & 255;
  const sig = new Uint8Array(await crypto.subtle.sign('Ed25519', await clePrivee(env), msg));
  const tout = new Uint8Array(80); tout.set(msg); tout.set(sig, 16);
  return 'CLIPA-' + b32(tout).match(/.{1,5}/g).join('-');
}
async function lireCode(env, code, email) {
  const b = deB32(String(code || '').toUpperCase().replace(/^CLIPA[-\s]?/, '').replace(/[^0-9A-Z]/g, ''));
  if (b.length < 80) return null;
  const msg = b.slice(0, 16), sig = b.slice(16, 80);
  if (msg[0] !== 0x41 || !(await crypto.subtle.verify('Ed25519', await clePublique(env), sig, msg))) return null;
  const e = await empreinte(email); if (e.some((x, i) => x !== msg[6 + i])) return null;
  return { plan: Object.keys(PLANS).find(k => PLANS[k] === msg[1]) };
}

async function stripe(env, chemin) {
  const r = await fetch('https://api.stripe.com/v1/' + chemin, { headers: { authorization: 'Bearer ' + env.STRIPE_SECRET_KEY } });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error('Stripe ' + r.status + ' : ' + ((j.error && j.error.message) || ''));
  return j;
}
/* formule d'un abonnement : metadata plan du produit, sinon du prix, sinon le montant */
function planDe(sub) {
  for (const it of (sub.items && sub.items.data) || []) {
    const pr = it.price || {}, prod = typeof pr.product === 'object' ? pr.product : {};
    const p = (prod.metadata && prod.metadata.plan) || (pr.metadata && pr.metadata.plan) || PAR_MONTANT[pr.unit_amount];
    if (PLANS[p]) return p;
  }
  return null;
}
/* fin de la période payée (API récentes : sur l'élément d'abonnement ; anciennes : sur l'abonnement) */
const finPeriode = (sub) => 1000 * (sub.current_period_end || Math.max(0, ...((sub.items && sub.items.data) || []).map(i => i.current_period_end || 0)));
const actif = (sub) => ['active', 'trialing'].includes(sub.status);

async function envoyerMail(env, a, code, plan) {
  if (!env.RESEND_KEY || !env.MAIL_DE) return false;
  const texte = `Bonjour,\n\nMerci pour ton abonnement Clipia X10 Ultra (formule ${plan}).\n\nTon code (à coller dans Clipia → Mon abonnement, avec cette adresse e-mail) :\n\n${code}\n\nChaque mois, l'appli te propose « Récupérer mon code du mois ».\nRésiliation à tout moment depuis l'appli.\n\nM. Clin Fabrice — Clipia`;
  const r = await fetch('https://api.resend.com/emails', { method: 'POST', headers: { authorization: 'Bearer ' + env.RESEND_KEY, 'content-type': 'application/json' }, body: JSON.stringify({ from: env.MAIL_DE, to: [a], subject: 'Ton code Clipia X10 Ultra', text: texte }) });
  return r.ok;
}

function page(titre, corps) {
  return new Response(`<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(titre)}</title>
<style>body{margin:0;background:#07061a;color:#ecebff;font:16px/1.55 system-ui,sans-serif;padding:24px}main{max-width:560px;margin:0 auto}h1{background:linear-gradient(135deg,#7dd3fc,#8b5cf6,#d946ef);-webkit-background-clip:text;color:transparent}
textarea{width:100%;box-sizing:border-box;background:#120f33;color:#fff;border:1px solid #2a2560;border-radius:12px;padding:12px;font:13px monospace}button,a.b{display:block;text-align:center;width:100%;box-sizing:border-box;margin:10px 0;padding:13px;border:0;border-radius:14px;background:linear-gradient(135deg,#3b82f6,#8b5cf6,#d946ef);color:#fff;font-weight:700;font-size:16px;text-decoration:none}small{color:#a19ccc}</style></head><body><main>${corps}</main></body></html>`, { headers: { 'content-type': 'text/html; charset=utf-8' } });
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
    try {
      if (url.pathname === '/merci') {
        const id = url.searchParams.get('session_id') || '';
        if (!/^cs_(test|live)_[A-Za-z0-9]+$/.test(id)) return page('Clipia', '<h1>Lien incomplet</h1><p>Ouvre ce lien depuis la page de paiement Stripe.</p>');
        const s = await stripe(env, `checkout/sessions/${id}?expand[]=subscription.items.data.price.product`);
        if (s.status !== 'complete' || !['paid', 'no_payment_required'].includes(s.payment_status) || !s.subscription) return page('Clipia', '<h1>Paiement non terminé</h1><p>Le paiement n\'est pas (encore) validé. Réessaie dans une minute.</p>');
        const sub = s.subscription, plan = planDe(sub), email = (s.customer_details && s.customer_details.email) || s.customer_email;
        if (!plan || !email) return page('Clipia', '<h1>Formule introuvable</h1><p>Écris à l\'éditeur : il t\'envoie ton code à la main.</p>');
        const code = await fabriquerCode(env, plan, email, finPeriode(sub));
        const envoye = await envoyerMail(env, email, code, plan).catch(() => false);
        const app = (env.APP || '').replace(/\/?$/, '/');
        return page('Ton code Clipia', `<h1>Merci ! 🎉</h1><p>Ton abonnement <b>${esc(plan)}</b> est actif. Voici ton code, lié à <b>${esc(email)}</b> :</p>
<textarea id="c" rows="5" readonly>${esc(code)}</textarea><button onclick="navigator.clipboard.writeText(document.getElementById('c').value).then(()=>this.textContent='✓ Copié')">Copier le code</button>
${app !== '/' ? `<a class="b" href="${esc(app)}?abo">Ouvrir Clipia</a>` : ''}<p><small>Dans Clipia : Mon abonnement → « J'ai déjà payé » → ton e-mail + ce code. ${envoye ? 'Il t\'a aussi été envoyé par e-mail.' : 'Garde-le précieusement.'} Chaque mois, l'appli propose « Récupérer mon code du mois ».</small></p>`);
      }
      if (url.pathname === '/renouveler' && req.method === 'POST') {
        const b = await req.json().catch(() => ({}));
        const email = String(b.email || '').trim().toLowerCase();
        if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return json({ erreur: 'E-mail invalide.' }, 400);
        if (!(await lireCode(env, b.code, email))) return json({ erreur: 'Ton ancien code ne correspond pas à cet e-mail.' }, 403);
        const clients = await stripe(env, 'customers?limit=10&email=' + encodeURIComponent(email));
        for (const c of clients.data || []) {
          const subs = await stripe(env, `subscriptions?customer=${c.id}&status=all&limit=10&expand[]=data.items.data.price.product`);
          const sub = (subs.data || []).filter(actif).sort((a, z) => finPeriode(z) - finPeriode(a))[0];
          if (sub && planDe(sub)) return json({ code: await fabriquerCode(env, planDe(sub), email, finPeriode(sub)), plan: planDe(sub), fin: finPeriode(sub) });
        }
        return json({ erreur: 'Aucun abonnement actif trouvé pour cet e-mail.' }, 404);
      }
      if (url.pathname === '/') return json({ service: 'Clipia X10 Ultra — abonnements', ok: true });
      return json({ erreur: 'Introuvable' }, 404);
    } catch (e) {
      return url.pathname === '/merci' ? page('Clipia', '<h1>Oups</h1><p>Le serveur n\'a pas pu joindre Stripe. Réessaie dans un instant.</p>') : json({ erreur: 'Serveur : ' + e.message }, 502);
    }
  }
};
