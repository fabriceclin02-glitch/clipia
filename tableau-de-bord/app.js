/* Tableau de bord Clipia : résultats, audits, coffre-fort chiffré (Stripe, e-mails, GitHub). Aucune clé ne quitte l'appareil,
   sauf vers le service concerné au moment où on l'utilise. Aucune dépendance. */
"use strict";
(() => {
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const el = (tag, props = {}, ...enfants) => { const e = document.createElement(tag); for (const [k, v] of Object.entries(props)) { if (k === "class") e.className = v; else if (k === "text") e.textContent = v; else if (k.startsWith("data-")) e.setAttribute(k, v); else e[k] = v; } e.append(...enfants.filter(x => x != null)); return e; };
const dire = (sel, t, bon) => { const p = $(sel); if (!p) return; p.textContent = t; p.className = "msg " + (bon ? "ok" : "non"); };
const date = d => d ? new Date(d).toLocaleString("fr-FR", { dateStyle: "medium", timeStyle: "short" }) : "—";
const euros = (centimes, dev = "eur") => (centimes / 100).toLocaleString("fr-FR", { style: "currency", currency: dev.toUpperCase() });
const NOTE = {}; const noter = (zone, id, t, bon) => { NOTE[zone + id] = [t, bon]; };
const note = (zone, id, msg) => { const n = NOTE[zone + id]; if (n) { msg.textContent = n[0]; msg.className = "msg " + (n[1] ? "ok" : "non"); delete NOTE[zone + id]; } };
const masque = c => c ? c.slice(0, 8) + "…" + c.slice(-4) : "";

/* ---------- Coffre-fort : AES-GCM, clé dérivée de la phrase secrète (PBKDF2-SHA256) ---------- */
const COFFRE = "tdb-coffre-v1", TOURS = 310000;
const b64 = a => btoa(String.fromCharCode(...new Uint8Array(a)));
const deb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
const C = { cle: null, donnees: null, minuterie: 0 };
async function deriver(phrase, sel) {
  const base = await crypto.subtle.importKey("raw", new TextEncoder().encode(phrase), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey({ name: "PBKDF2", salt: sel, iterations: TOURS, hash: "SHA-256" }, base, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
}
async function chiffrer(cle, sel, objet) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, cle, new TextEncoder().encode(JSON.stringify(objet)));
  return { v: 1, tours: TOURS, sel: b64(sel), iv: b64(iv), data: b64(data) };
}
async function dechiffrer(phrase, paquet) {
  const cle = await deriver(phrase, deb64(paquet.sel));
  const clair = await crypto.subtle.decrypt({ name: "AES-GCM", iv: deb64(paquet.iv) }, cle, deb64(paquet.data));
  return { cle, sel: deb64(paquet.sel), donnees: JSON.parse(new TextDecoder().decode(clair)) };
}
const paquet = () => { try { return JSON.parse(localStorage.getItem(COFFRE)); } catch { return null; } };
const ouvert = () => !!C.donnees;
async function sauver() { localStorage.setItem(COFFRE, JSON.stringify(await chiffrer(C.cle, C.sel, C.donnees))); }
function verrouiller() { C.cle = C.donnees = C.sel = null; majCoffre(); }
function activite() { clearTimeout(C.minuterie); if (ouvert()) C.minuterie = setTimeout(verrouiller, 15 * 60 * 1000); }
["click", "keydown"].forEach(t => addEventListener(t, activite, { passive: true }));
const plateforme = id => { C.donnees.plateformes ??= {}; return (C.donnees.plateformes[id] ??= {}); };

function majCoffre() {
  const p = $("#etatCoffre"); p.textContent = ouvert() ? "🔓 Coffre ouvert" : paquet() ? "🔒 Coffre fermé" : "Coffre à créer"; p.classList.toggle("ouvert", ouvert());
  const z = $("#zoneCoffre"); z.replaceChildren();
  if (ouvert()) {
    z.append(el("h2", { text: "Coffre ouvert" }), el("p", { class: "doux", text: "Il se referme seul après 15 minutes sans activité." }),
      el("div", { class: "ligne-b" }, el("button", { class: "b", text: "Fermer le coffre", onclick: verrouiller })));
  } else {
    const existe = !!paquet();
    const phrase = el("input", { type: "password", id: "phrase", autocomplete: existe ? "current-password" : "new-password", placeholder: existe ? "votre phrase secrète" : "au moins 12 caractères" });
    const confirmer = existe ? null : el("input", { type: "password", id: "phrase2", autocomplete: "new-password", placeholder: "la même" });
    const form = el("form", { onsubmit: async e => { e.preventDefault(); await ouvrirOuCreer(phrase.value, confirmer && confirmer.value); } },
      el("div", { class: "champs" }, el("label", {}, existe ? "Phrase secrète" : "Choisissez une phrase secrète", phrase), confirmer && el("label", {}, "Confirmez la phrase", confirmer)),
      el("div", { class: "ligne-b" }, el("button", { class: "b plein", type: "submit", text: existe ? "Ouvrir le coffre" : "Créer le coffre" })), el("p", { id: "msgCoffre", class: "msg" }));
    z.append(el("h2", { text: existe ? "Ouvrir le coffre" : "Créer le coffre" }), form);
  }
  $("#jetonGithub").placeholder = ouvert() && C.donnees.github ? "enregistré : " + masque(C.donnees.github) : "github_pat_…";
  $("#verrouPaiements").hidden = $("#verrouEmails").hidden = ouvert();
  dessinerPaiements(); dessinerEmails(); if (!$("#equipe").hidden) dessinerEquipe(); else $("#verrouEquipe").hidden = ouvert();
}
async function ouvrirOuCreer(phrase, confirmation) {
  try {
    const p = paquet();
    if (p) { Object.assign(C, await dechiffrer(phrase, p)); }
    else {
      if (phrase.length < 12) return dire("#msgCoffre", "Au moins 12 caractères.", false);
      if (phrase !== confirmation) return dire("#msgCoffre", "Les deux phrases ne sont pas identiques.", false);
      C.sel = crypto.getRandomValues(new Uint8Array(16)); C.cle = await deriver(phrase, C.sel); C.donnees = { github: "", plateformes: {} }; await sauver();
    }
    activite(); majCoffre(); chargerTout(false);
  } catch { dire("#msgCoffre", "Phrase secrète incorrecte.", false); }
}

/* ---------- Données publiques : applications, GitHub ---------- */
let APPS = [];
const CACHE = new Map();
async function gh(chemin) {
  if (CACHE.has(chemin)) return CACHE.get(chemin);
  const h = { Accept: "application/vnd.github+json" };
  if (ouvert() && C.donnees.github) h.Authorization = "Bearer " + C.donnees.github;
  const pr = fetch("https://api.github.com/" + chemin, { headers: h }).then(async r => {
    if (r.status === 403 || r.status === 429) throw new Error("limite GitHub atteinte (ajoutez un jeton au coffre)");
    if (!r.ok) throw new Error("GitHub " + r.status);
    return r.json();
  });
  CACHE.set(chemin, pr); pr.catch(() => CACHE.delete(chemin));
  return pr;
}
async function enLigne(url) {
  const t0 = performance.now();
  try {
    const memeSite = new URL(url).origin === location.origin;
    const r = await fetch(url, memeSite ? { cache: "no-store" } : { mode: "no-cors", cache: "no-store" });
    return { ok: memeSite ? r.ok : true, code: memeSite ? r.status : null, ms: Math.round(performance.now() - t0), r: memeSite ? r : null };
  } catch { return { ok: false, code: null, ms: null, r: null }; }
}

/* ---------- Stripe (clé restreinte, lecture seule) ---------- */
async function stripe(cle, chemin) {
  const r = await fetch("https://api.stripe.com/v1/" + chemin, { headers: { Authorization: "Bearer " + cle } });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error((j.error && j.error.message) || "Stripe " + r.status);
  return j;
}
async function resumeStripe(cle, app) {
  const depuis = Math.floor(Date.now() / 1000) - 30 * 86400;
  const [ch, tous] = await Promise.all([stripe(cle, `charges?limit=100&created[gte]=${depuis}`), stripe(cle, "subscriptions?status=active&limit=100&expand[]=data.items.data.price.product")]);
  // une application qui partage le compte Stripe : seuls ses produits comptent (metadata app=<id> ou nom qui commence par stripe_produit)
  const sienne = i => { const pr = (i.price || {}).product; if (!app || !app.stripe_produit || !pr || typeof pr !== "object") return true; return (pr.metadata || {}).app === app.id || String(pr.name || "").startsWith(app.stripe_produit); };
  const ab = { data: tous.data.filter(a => a.items.data.some(sienne)), has_more: tous.has_more };
  const parPlan = {};
  for (const a of ab.data) for (const i of a.items.data.filter(sienne)) { const pr = (i.price || {}).product, k = (pr && typeof pr === "object" && ((pr.metadata || {}).plan || pr.name)) || "autre"; parPlan[k] = (parPlan[k] || 0) + 1; }
  const reussis = ch.data.filter(c => c.paid && c.status === "succeeded");
  const devise = (reussis[0] && reussis[0].currency) || "eur";
  const total = reussis.reduce((s, c) => s + c.amount - (c.amount_refunded || 0), 0);
  const mois = { day: 30, week: 52 / 12, month: 1, year: 1 / 12 };
  const mrr = ab.data.reduce((s, a) => s + a.items.data.reduce((t, i) => { const p = i.price || {}; const r = p.recurring || {}; return t + (p.unit_amount || 0) * (i.quantity || 1) * (mois[r.interval] || 1) / (r.interval_count || 1); }, 0), 0);
  return { total, nb: reussis.length, plus: ch.has_more, abonnes: ab.data.length, abPlus: ab.has_more, mrr: Math.round(mrr), devise, parPlan, filtre: !!(app && app.stripe_produit) };
}

/* ---------- Vue d'ensemble ---------- */
const ligne = (classe, texte) => el("li", { class: classe, text: texte });
async function carte(app) {
  const n = $("#modeleCarte").content.firstElementChild.cloneNode(true);
  const img = n.querySelector("img"); if (app.logo) img.src = app.logo; else img.replaceWith(el("div", { class: "tete-vide", text: "" }));
  n.querySelector("h2").textContent = app.nom; n.querySelector("small").textContent = app.genre;
  const site = n.querySelector("[data-site]"); if (app.site) site.href = app.site; else site.remove();
  n.querySelector("[data-depot]").href = "https://github.com/" + app.depot + (app.dossier ? "/tree/main/" + app.dossier : "");
  n.querySelector("[data-audit]").onclick = () => { montrer("audits"); auditer(app); };
  const ul = n.querySelector(".resultats");
  $("#cartes").append(n);
  const taches = [];
  if (app.site) taches.push(enLigne(app.site).then(s => ul.append(ligne(s.ok ? "ok" : "non", s.ok ? `Site en ligne${s.code ? " (" + s.code + ")" : ""}${s.ms != null ? " · " + s.ms + " ms" : ""}` : "Site injoignable"))));
  taches.push(gh(`repos/${app.depot}/commits?per_page=1${app.dossier ? "&path=" + encodeURIComponent(app.dossier) : ""}`).then(c => {
    if (c[0]) ul.append(ligne("", `Dernière modification : ${date(c[0].commit.committer.date)} · ${c[0].commit.message.split("\n")[0].slice(0, 70)}`));
  }).catch(e => ul.append(ligne("att", "Modifications : " + e.message))));
  taches.push(gh(`repos/${app.depot}/actions/runs?per_page=1&branch=main`).then(r => {
    const x = r.workflow_runs && r.workflow_runs[0]; if (!x) return;
    const etat = x.status !== "completed" ? ["att", "en cours"] : x.conclusion === "success" ? ["ok", "réussie"] : ["non", x.conclusion];
    ul.append(ligne(etat[0], `Compilation GitHub « ${x.name} » : ${etat[1]} (${date(x.updated_at)})`));
  }).catch(() => {}));
  if (app.versions) taches.push(gh(`repos/${app.depot}/releases?per_page=50`).then(rs => {
    const re = new RegExp(app.versions), siens = rs.filter(r => re.test(r.tag_name) && !r.draft);
    if (!siens.length) return ul.append(ligne("att", "Aucune version publiée"));
    const dl = siens.reduce((s, r) => s + r.assets.reduce((t, a) => t + a.download_count, 0), 0);
    ul.append(ligne("ok", `Dernière version ${siens[0].tag_name} (${date(siens[0].published_at)}) · ${siens[0].assets.length} fichiers · ${dl} téléchargements au total`));
  }).catch(() => {}));
  taches.push(gh(`repos/${app.depot}/pulls?state=open&per_page=50`).then(p => {
    if (p.length) ul.append(ligne("att", `${p.length} demande(s) de modification en attente sur le dépôt ${app.depot.split("/")[1]}`));
  }).catch(() => {}));
  const s = ouvert() && plateforme(app.id).stripe;
  if (s && s.cle) taches.push(resumeStripe(s.cle, app).then(r => ul.append(ligne("ok", `Stripe : ${euros(r.total, r.devise)} sur 30 jours${r.filtre ? " (tout le compte)" : ""} (${r.nb}${r.plus ? "+" : ""} paiements) · ${r.abonnes}${r.abPlus ? "+" : ""} abonnés${Object.keys(r.parPlan).length ? " (" + Object.entries(r.parPlan).map(([k, n]) => k + " : " + n).join(", ") + ")" : ""} · ${euros(r.mrr, r.devise)} / mois`))).catch(e => ul.append(ligne("non", "Stripe : " + e.message))));
  const dernier = (historique()[app.id] || [])[0];
  if (dernier) ul.append(ligne(dernier.score >= 80 ? "ok" : dernier.score >= 50 ? "att" : "non", `Dernier audit : ${dernier.score} / 100 (${date(dernier.date)})`));
  await Promise.allSettled(taches);
}
async function chargerTout(vider = true) {
  if (vider) CACHE.clear();
  $("#cartes").replaceChildren();
  await Promise.allSettled(APPS.map(carte));
}

/* ---------- Audits ---------- */
const AUDITS = "tdb-audits-v1";
const historique = () => { try { return JSON.parse(localStorage.getItem(AUDITS)) || {}; } catch { return {}; } };
const SECRETS = [["clé secrète Stripe", /sk_live_[0-9a-zA-Z]{16,}/], ["clé restreinte Stripe", /rk_live_[0-9a-zA-Z]{16,}/], ["clé AWS", /AKIA[0-9A-Z]{16}/],
  ["jeton GitHub", /gh[pousr]_[0-9A-Za-z]{30,}|github_pat_[0-9A-Za-z_]{40,}/], ["clé Google", /AIza[0-9A-Za-z_\-]{35}/], ["clé SendGrid", /SG\.[0-9A-Za-z_\-]{20,}\.[0-9A-Za-z_\-]{20,}/],
  ["clé Brevo", /xkeysib-[0-9a-f]{40,}/], ["clé OpenAI", /sk-(proj-)?[0-9A-Za-z_\-]{32,}/], ["clé Anthropic", /sk-ant-[0-9A-Za-z_\-]{30,}/], ["clé ElevenLabs", /sk_[0-9a-f]{48}/],
  ["clé privée", /-----BEGIN (RSA |EC |OPENSSH |)PRIVATE KEY-----/], ["mot de passe d'application Gmail", /mot_de_passe_application\s*=\s*[a-z]{16}\b/i]];
const TEXTE = /\.(js|mjs|cjs|ts|py|json|html?|ini|env|ya?ml|toml|cfg|conf|txt|md|sh|bat|ps1|kt|java|gradle|properties|xml)$/i;
async function auditer(app) {
  const zone = auditZone(app); const ul = zone.querySelector("ul"); ul.replaceChildren(ligne("", "Audit en cours…"));
  const P = []; const ajoute = (niv, t) => P.push({ niv, t });
  const page = app.page || app.site;
  if (page) {
    const s = await enLigne(page);
    if (!s.ok) ajoute("non", "Site injoignable.");
    else if (s.r) {
      const html = await s.r.text(), doc = new DOMParser().parseFromString(html, "text/html"), kio = Math.round(new Blob([html]).size / 1024);
      ajoute("ok", `Site en ligne en ${s.ms} ms.`);
      ajoute(s.ms < 1500 ? "ok" : "att", `Temps de réponse : ${s.ms} ms.`);
      const titre = (doc.title || "").trim(); ajoute(titre ? (titre.length <= 65 ? "ok" : "att") : "non", titre ? `Titre : « ${titre.slice(0, 80)} »${titre.length > 65 ? " (trop long pour Google)" : ""}` : "Pas de titre de page.");
      const desc = doc.querySelector('meta[name="description"]'); ajoute(desc && desc.content.trim() ? "ok" : "att", desc ? "Description pour Google présente." : "Pas de description pour Google.");
      ajoute(doc.querySelector('meta[name="viewport"]') ? "ok" : "non", doc.querySelector('meta[name="viewport"]') ? "Adapté au téléphone (viewport)." : "Pas adapté au téléphone (viewport manquant).");
      ajoute(doc.documentElement.lang ? "ok" : "att", doc.documentElement.lang ? `Langue déclarée : ${doc.documentElement.lang}.` : "Langue de la page non déclarée.");
      ajoute(doc.querySelector('link[rel~="icon"]') ? "ok" : "att", doc.querySelector('link[rel~="icon"]') ? "Icône d'onglet présente." : "Pas d'icône d'onglet.");
      ajoute(doc.querySelector('meta[property="og:image"]') ? "ok" : "att", doc.querySelector('meta[property="og:image"]') ? "Image de partage (réseaux sociaux) présente." : "Pas d'image de partage pour les réseaux sociaux.");
      const man = doc.querySelector('link[rel="manifest"]'); ajoute(man ? "ok" : "att", man ? "Installable comme application (manifeste présent)." : "Pas de manifeste : non installable comme application.");
      const sansAlt = [...doc.images].filter(i => !i.hasAttribute("alt")).length; ajoute(sansAlt ? "att" : "ok", sansAlt ? `${sansAlt} image(s) sans texte de remplacement (accessibilité).` : "Toutes les images ont un texte de remplacement.");
      ajoute(kio < 300 ? "ok" : "att", `Poids de la page HTML : ${kio} Kio.`);
      const liens = [...new Set([...doc.querySelectorAll("a[href]")].map(a => { try { return new URL(a.getAttribute("href"), s.r.url || page).href.split("#")[0]; } catch { return ""; } }).filter(u => u && new URL(u).origin === location.origin))].slice(0, 30);
      const casses = [];
      await Promise.all(liens.map(async u => { try { const r = await fetch(u, { method: "HEAD", cache: "no-store" }); if (!r.ok) casses.push(u); } catch { casses.push(u); } }));
      ajoute(casses.length ? "non" : "ok", casses.length ? `Liens cassés (${casses.length}) : ${casses.slice(0, 5).map(u => new URL(u).pathname).join(", ")}` : `${liens.length} lien(s) interne(s) vérifié(s), aucun cassé.`);
    } else ajoute("ok", "Site en ligne (autre domaine : contenu non analysé).");
  }
  if (app.liens) {
    try {
      const L = await (await fetch(app.liens, { cache: "no-store" })).json(); const f = Object.entries(L.fichiers || {}).filter(([, v]) => v.url && !/^https?:/.test(v.url));
      const res = await Promise.all(f.map(async ([k, v]) => { try { return [k, (await fetch(new URL(v.url, new URL(app.liens, location.href)), { method: "HEAD", cache: "no-store" })).ok]; } catch { return [k, false]; } }));
      const ko = res.filter(r => !r[1]).map(r => r[0]); ajoute(ko.length ? "non" : "ok", ko.length ? `Téléchargements introuvables : ${ko.join(", ")}` : `${res.length} fichier(s) à télécharger présents (${res.map(r => r[0]).join(", ")}).`);
    } catch { ajoute("att", "Liste des téléchargements illisible."); }
  }
  try {
    const depot = await gh(`repos/${app.depot}`), branche = depot.default_branch;
    const arbre = await gh(`repos/${app.depot}/git/trees/${branche}?recursive=1`), pre = app.dossier ? app.dossier + "/" : "";
    const fichiers = arbre.tree.filter(x => x.type === "blob" && x.path.startsWith(pre));
    const a = n => fichiers.some(x => x.path.toLowerCase() === (pre + n).toLowerCase()) || arbre.tree.some(x => x.path.toLowerCase() === n.toLowerCase());
    ajoute(a("README.md") || a("LISEZ-MOI.md") ? "ok" : "att", a("README.md") || a("LISEZ-MOI.md") ? "Mode d'emploi (README / LISEZ-MOI) présent." : "Pas de mode d'emploi (README).");
    ajoute(a("LICENSE") || a("LICENCE") || a("LICENSE.md") ? "ok" : "att", a("LICENSE") || a("LICENCE") || a("LICENSE.md") ? "Licence présente." : "Pas de fichier de licence : à prévoir pour une application vendue.");
    ajoute(a("SECURITY.md") ? "ok" : "att", a("SECURITY.md") ? "Politique de sécurité présente." : "Pas de SECURITY.md.");
    ajoute(arbre.tree.some(x => x.path.startsWith(".github/workflows/")) ? "ok" : "att", arbre.tree.some(x => x.path.startsWith(".github/workflows/")) ? "Compilation et tests automatiques sur GitHub." : "Pas de compilation automatique.");
    if (arbre.truncated) ajoute("att", "Dépôt très gros : la recherche de clés ne couvre qu'une partie des fichiers.");
    const aLire = fichiers.filter(x => TEXTE.test(x.path) && (x.size || 0) < 400000 && !/(^|\/)(node_modules|vendor|dist|build)\//.test(x.path)).sort((x, y) => (/\.(env|ini|json|py|js)$/.test(y.path) ? 1 : 0) - (/\.(env|ini|json|py|js)$/.test(x.path) ? 1 : 0)).slice(0, 150);
    const trouves = [];
    for (let i = 0; i < aLire.length; i += 10) {
      await Promise.all(aLire.slice(i, i + 10).map(async x => {
        try { const t = await (await fetch(`https://raw.githubusercontent.com/${app.depot}/${branche}/${x.path.split("/").map(encodeURIComponent).join("/")}`)).text();
          for (const [nom, re] of SECRETS) if (re.test(t)) trouves.push(`${nom} dans ${x.path}`); } catch {}
      }));
      ul.replaceChildren(ligne("", `Recherche de clés oubliées : ${Math.min(i + 10, aLire.length)} / ${aLire.length} fichiers…`));
    }
    if (!aLire.length) ajoute("att", "Aucun fichier de code lu pour la recherche de clés.");
    else ajoute(trouves.length ? "non" : "ok", trouves.length ? `Possibles clés dans le code (à vérifier et révoquer) : ${trouves.slice(0, 8).join(" ; ")}` : `Aucune clé repérée dans ${aLire.length} fichier(s) lus.`);
    if (/^fabriceclin02-glitch\//.test(app.depot) && !depot.private && app.vendu) ajoute("att", "Dépôt public : le code de cette application vendue est visible par tous.");
  } catch (e) { ajoute("att", "Dépôt non analysé : " + e.message); }
  const poids = { ok: 1, att: .5, non: 0 }, score = P.length ? Math.round(100 * P.reduce((s, p) => s + poids[p.niv], 0) / P.length) : 0;
  const h = historique(); (h[app.id] ??= []).unshift({ date: new Date().toISOString(), score, points: P }); h[app.id] = h[app.id].slice(0, 10); localStorage.setItem(AUDITS, JSON.stringify(h));
  afficherAudit(app);
}
function auditZone(app) {
  let z = document.getElementById("audit-" + app.id);
  if (!z) {
    z = el("div", { class: "boite audit", id: "audit-" + app.id },
      el("div", { class: "ligne" }, el("h2", { text: app.nom }), el("span", { class: "score" })),
      el("p", { class: "doux date" }), el("ul"),
      el("div", { class: "ligne-b" }, el("button", { class: "b petit", text: "Relancer l'audit", onclick: () => auditer(app) }),
        el("button", { class: "b petit", text: "Copier le rapport (pour un audit approfondi par Claude)", onclick: () => copierRapport(app) })),
      el("p", { class: "msg" }));
    $("#listeAudits").append(z);
  }
  return z;
}
function afficherAudit(app) {
  const z = auditZone(app), d = (historique()[app.id] || [])[0];
  z.querySelector(".score").textContent = d ? d.score + " / 100" : "";
  z.querySelector(".date").textContent = d ? "Audit du " + date(d.date) : "Pas encore audité.";
  z.querySelector("ul").replaceChildren(...(d ? d.points.map(p => ligne(p.niv, p.t)) : []));
}
async function copierRapport(app) {
  const d = (historique()[app.id] || [])[0]; if (!d) return;
  const t = `Audit de ${app.nom} (${app.depot}${app.dossier ? "/" + app.dossier : ""}) du ${date(d.date)} : ${d.score}/100\n` + d.points.map(p => `- [${{ ok: "OK", att: "À revoir", non: "PROBLÈME" }[p.niv]}] ${p.t}`).join("\n") +
    "\n\nFais un audit approfondi de cette application à partir de ce rapport : corrige les problèmes, liste ce qui est testé et ce qui ne l'est pas.";
  try { await navigator.clipboard.writeText(t); dire(`#audit-${app.id} .msg`, "Rapport copié : collez-le dans une conversation avec Claude.", true); }
  catch { dire(`#audit-${app.id} .msg`, "Copie impossible dans ce navigateur.", false); }
}

/* ---------- Paiements (Stripe) ---------- */
function dessinerPaiements() {
  const z = $("#listePaiements"); z.replaceChildren(); if (!ouvert()) return;
  for (const app of APPS) {
    const s = plateforme(app.id).stripe || {}, id = app.id;
    const cle = el("input", { type: "password", autocomplete: "off", placeholder: s.cle ? "enregistrée : " + masque(s.cle) : "rk_live_… ou rk_test_…" });
    const formules = (app.formules || []).map((f, i) => {
      const lien = el("input", { type: "url", placeholder: "https://buy.stripe.com/…", value: ((s.liens || [])[i] || {}).url || "" });
      return { f, lien, ligne: el("div", { class: "formule" }, el("label", {}, "Formule", el("input", { value: f.nom, disabled: true })), el("label", {}, "Prix", el("input", { value: f.prix, disabled: true })), el("label", {}, "Lien de paiement Stripe (public)", lien)) };
    });
    const chiffres = el("div", { class: "chiffres" }), msg = el("p", { class: "msg" });
    const garder = async () => {
      const v = cle.value.trim();
      if (v && /^sk_/.test(v)) return (msg.textContent = "C'est la clé secrète complète : elle permet de déplacer de l'argent. Créez dans Stripe une clé restreinte (rk_…) en lecture seule.", msg.className = "msg non");
      if (v && !/^rk_(live|test)_[0-9A-Za-z]{10,}$/.test(v)) return (msg.textContent = "Clé attendue : une clé restreinte Stripe (rk_live_… ou rk_test_…).", msg.className = "msg non");
      const liens = formules.map(x => ({ nom: x.f.nom, url: x.lien.value.trim() }));
      if (liens.some(l => l.url && !/^https:\/\/(buy\.stripe\.com|checkout\.stripe\.com)\//.test(l.url))) return (msg.textContent = "Un lien de paiement Stripe commence par https://buy.stripe.com/", msg.className = "msg non");
      plateforme(id).stripe = { cle: v || s.cle || "", liens }; await sauver(); noter("p", id, "Gardé au coffre.", true); dessinerPaiements();
    };
    const tester = async () => {
      const k = (plateforme(id).stripe || {}).cle; if (!k) return (msg.textContent = "Gardez d'abord une clé.", msg.className = "msg non");
      msg.textContent = "Lecture de Stripe…"; msg.className = "msg";
      try {
        const [bal, r] = await Promise.all([stripe(k, "balance"), resumeStripe(k, app)]);
        const dispo = (bal.available || []).map(b => euros(b.amount, b.currency)).join(" + ") || "0";
        chiffres.replaceChildren(...[["Solde disponible", dispo], ["Encaissé sur 30 jours", euros(r.total, r.devise)], ["Paiements (30 j)", r.nb + (r.plus ? "+" : "")], ["Abonnés actifs", r.abonnes + (r.abPlus ? "+" : "")], ["Revenu mensuel récurrent", euros(r.mrr, r.devise)], ...Object.entries(r.parPlan).map(([p, n]) => ["Abonnés « " + p + " »", String(n)])]
          .map(([t, v]) => el("div", { class: "chiffre" }, el("b", { text: v }), el("small", { text: t }))));
        msg.textContent = (k.startsWith("rk_test_") ? "Mode test. " : "") + "Stripe répond : clé valide en lecture."; msg.className = "msg ok";
      } catch (e) { msg.textContent = "Stripe : " + e.message + (e instanceof TypeError ? " (connexion refusée par le navigateur ou pas d'Internet)" : ""); msg.className = "msg non"; }
    };
    const oublier = async () => { if (!confirm("Effacer la clé Stripe de " + app.nom + " ?")) return; delete plateforme(id).stripe; await sauver(); dessinerPaiements(); };
    z.append(el("div", { class: "boite" }, el("h2", { text: app.nom + (app.vendu ? " · application vendue" : "") }),
      el("div", { class: "champs" }, el("label", {}, "Clé restreinte Stripe (lecture seule)", cle)),
      formules.length ? el("h3", { text: "Abonnements" }) : null, ...formules.map(x => x.ligne),
      el("div", { class: "ligne-b" }, el("button", { class: "b plein", text: "Garder au coffre", onclick: garder }), el("button", { class: "b", text: "Lire les résultats Stripe", onclick: tester }), s.cle ? el("button", { class: "b rouge", text: "Effacer", onclick: oublier }) : null),
      msg, chiffres));
    note("p", id, msg);
  }
}

/* ---------- E-mails des agents ---------- */
const FOURNISSEURS = [["gmail", "Gmail (mot de passe d'application)", "Adresse Gmail", "https://myaccount.google.com/apppasswords"], ["brevo", "Brevo", "Identifiant SMTP", "https://app.brevo.com/settings/keys/smtp"],
  ["sendgrid", "SendGrid", "", "https://app.sendgrid.com/settings/api_keys"], ["mailgun", "Mailgun (Europe)", "Identifiant SMTP", "https://app.eu.mailgun.com/"], ["mailgun_us", "Mailgun (États-Unis)", "Identifiant SMTP", "https://app.mailgun.com/"],
  ["mailjet", "Mailjet", "Clé API publique", "https://app.mailjet.com/account/apikeys"], ["postmark", "Postmark", "", "https://account.postmarkapp.com/servers"], ["resend", "Resend", "", "https://resend.com/api-keys"],
  ["ses", "Amazon SES (Paris)", "Identifiant SMTP SES", "https://console.aws.amazon.com/ses/home#/smtp"], ["ovh", "OVHcloud", "Adresse e-mail", ""], ["ionos", "IONOS", "Adresse e-mail", ""], ["zoho", "Zoho Mail (Europe)", "Adresse Zoho", ""], ["smtp", "Autre serveur SMTP", "Identifiant", ""]];
function dessinerEmails() {
  const z = $("#listeEmails"); z.replaceChildren(); if (!ouvert()) return;
  for (const app of APPS) {
    const m = plateforme(app.id).email || {}, id = app.id;
    const sel = el("select", {}, ...FOURNISSEURS.map(([v, n]) => el("option", { value: v, text: n })));
    sel.value = m.fournisseur || "gmail";
    const ident = el("input", { autocomplete: "off", value: m.identifiant || "" }), cle = el("input", { type: "password", autocomplete: "off", placeholder: m.cle ? "enregistrée : " + masque(m.cle) : "clé API" });
    const exp = el("input", { type: "email", placeholder: "contact@votre-domaine.fr", value: m.expediteur || "" }), hote = el("input", { placeholder: "smtp.exemple.fr", value: m.hote || "" });
    const lIdent = el("label", {}, el("span", { class: "t" }), ident), lHote = el("label", {}, "Serveur SMTP", hote), lien = el("a", { target: "_blank", rel: "noopener" }), msg = el("p", { class: "msg" });
    const maj = () => { const F = FOURNISSEURS.find(f => f[0] === sel.value); lIdent.hidden = !F[2]; lIdent.querySelector(".t").textContent = F[2]; lHote.hidden = sel.value !== "smtp"; lien.hidden = !F[3]; lien.href = F[3] || "#"; lien.textContent = "Créer la clé chez " + F[1]; };
    sel.onchange = maj; maj();
    const garder = async () => {
      const v = cle.value.trim(), ancien = plateforme(id).email || {};
      if (!v && !(ancien.cle && ancien.fournisseur === sel.value)) return (msg.textContent = "Collez la clé de ce fournisseur.", msg.className = "msg non");
      if (exp.value && !exp.checkValidity()) return (msg.textContent = "Adresse d'envoi incomplète.", msg.className = "msg non");
      plateforme(id).email = { fournisseur: sel.value, identifiant: ident.value.trim(), cle: v || ancien.cle, expediteur: exp.value.trim(), hote: hote.value.trim() };
      await sauver(); noter("e", id, "Gardé au coffre. Saisissez la même clé dans l'application (Réglages → Envoi des e-mails) et testez-la là-bas.", true); dessinerEmails();
    };
    const copier = async () => { const k = (plateforme(id).email || {}).cle; if (!k) return; try { await navigator.clipboard.writeText(k); msg.textContent = "Clé copiée : collez-la dans l'application."; msg.className = "msg ok"; } catch { msg.textContent = "Copie impossible."; msg.className = "msg non"; } };
    const oublier = async () => { if (!confirm("Effacer la clé d'e-mail de " + app.nom + " ?")) return; delete plateforme(id).email; await sauver(); dessinerEmails(); };
    z.append(el("div", { class: "boite" }, el("h2", { text: app.nom }),
      el("div", { class: "champs" }, el("label", {}, "Fournisseur", sel), lIdent, el("label", {}, "Clé API / mot de passe", cle), el("label", {}, "Adresse d'envoi (validée chez le fournisseur)", exp), lHote),
      el("div", { class: "ligne-b" }, el("button", { class: "b plein", text: "Garder au coffre", onclick: garder }), m.cle ? el("button", { class: "b", text: "Copier la clé", onclick: copier }) : null, m.cle ? el("button", { class: "b rouge", text: "Effacer", onclick: oublier }) : null, lien), msg));
    note("e", id, msg);
  }
}

/* ---------- Jeton GitHub, sauvegarde ---------- */
$("#garderJeton").onclick = async () => {
  if (!ouvert()) return dire("#msgJeton", "Ouvrez d'abord le coffre.", false);
  const v = $("#jetonGithub").value.trim(); if (!/^(github_pat_|ghp_)[0-9A-Za-z_]{20,}$/.test(v)) return dire("#msgJeton", "Jeton attendu : github_pat_… (ou ghp_…).", false);
  C.donnees.github = v; await sauver(); $("#jetonGithub").value = ""; majCoffre(); dire("#msgJeton", "Jeton gardé au coffre.", true); chargerTout();
};
$("#oublierJeton").onclick = async () => { if (!ouvert()) return; C.donnees.github = ""; await sauver(); majCoffre(); dire("#msgJeton", "Jeton effacé.", true); };
$("#exporter").onclick = () => {
  const p = localStorage.getItem(COFFRE); if (!p) return dire("#msgSauvegarde", "Aucun coffre à sauvegarder.", false);
  const a = el("a", { href: URL.createObjectURL(new Blob([p], { type: "application/json" })), download: `coffre-tableau-de-bord-${new Date().toISOString().slice(0, 10)}.json` }); a.click(); URL.revokeObjectURL(a.href);
  dire("#msgSauvegarde", "Sauvegarde chiffrée téléchargée.", true);
};
$("#importer").onchange = async e => {
  const f = e.target.files[0]; if (!f) return;
  try { const p = JSON.parse(await f.text()); if (!p.sel || !p.iv || !p.data) throw 0; if (paquet() && !confirm("Remplacer le coffre de cet appareil par cette sauvegarde ?")) return;
    localStorage.setItem(COFFRE, JSON.stringify(p)); verrouiller(); montrer("coffre"); dire("#msgSauvegarde", "Sauvegarde restaurée : ouvrez le coffre avec sa phrase secrète.", true);
  } catch { dire("#msgSauvegarde", "Ce fichier n'est pas une sauvegarde du coffre.", false); } finally { e.target.value = ""; }
};
$("#effacerCoffre").onclick = () => { if (!confirm("Effacer définitivement le coffre de cet appareil ? Sans sauvegarde, les clés sont perdues.")) return; localStorage.removeItem(COFFRE); verrouiller(); dire("#msgSauvegarde", "Coffre effacé de cet appareil.", true); };


/* ---------- Équipe WebRénov : le pont (logiciel ouvert sur ce même ordinateur) ---------- */
const PONT_DEFAUT = "http://localhost:8766";
async function pontApi(chemin, corps) {
  const p = plateforme("webrenov-equipe").pont || {};
  if (!p.jeton) throw new Error("collez d'abord le jeton de liaison");
  let r;
  try {
    r = await fetch((p.adresse || PONT_DEFAUT) + "/pont/" + chemin, corps === undefined ? { headers: { Authorization: "Bearer " + p.jeton } }
      : { method: "POST", headers: { Authorization: "Bearer " + p.jeton, "Content-Type": "application/json" }, body: JSON.stringify(corps) });
  } catch { throw new Error("WebRénov Équipe ne répond pas : est-il ouvert sur cet ordinateur ? (ou accès au réseau local refusé par le navigateur)"); }
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.erreur || "erreur " + r.status);
  return j;
}
async function dessinerEquipe() {
  const z = $("#zoneEquipe"); z.replaceChildren(); $("#verrouEquipe").hidden = ouvert(); if (!ouvert()) return;
  const p = plateforme("webrenov-equipe").pont || {};
  const adresse = el("input", { type: "url", value: p.adresse || PONT_DEFAUT }), jeton = el("input", { type: "password", autocomplete: "off", placeholder: p.jeton ? "enregistré : " + masque(p.jeton) : "wr_…" });
  const msg = el("p", { class: "msg" }), etat = el("div");
  const garder = async () => {
    const a = adresse.value.trim().replace(/\/+$/, ""), j = jeton.value.trim();
    if (!/^http:\/\/(localhost|127\.0\.0\.1)(:\d{1,5})?$/.test(a)) return (msg.textContent = "Adresse attendue : http://localhost:8766 (le logiciel sur cet ordinateur).", msg.className = "msg non");
    if (j && !/^wr_[A-Za-z0-9_-]{20,}$/.test(j)) return (msg.textContent = "Le jeton commence par wr_ (Réglages → Relier les applications).", msg.className = "msg non");
    plateforme("webrenov-equipe").pont = { adresse: a, jeton: j || p.jeton || "" }; await sauver(); noter("e", "", "Gardé au coffre.", true); dessinerEquipe();
  };
  const oublier = async () => { if (!confirm("Effacer le jeton de liaison ?")) return; delete plateforme("webrenov-equipe").pont; await sauver(); dessinerEquipe(); };
  z.append(el("div", { class: "boite" }, el("h2", { text: "Liaison" }),
    el("div", { class: "champs" }, el("label", {}, "Adresse du logiciel", adresse), el("label", {}, "Jeton de liaison", jeton)),
    el("div", { class: "ligne-b" }, el("button", { class: "b plein", text: "Garder au coffre", onclick: garder }), el("button", { class: "b", text: "Lire l'équipe", onclick: () => lire() }),
      el("a", { class: "b", href: (p.adresse || PONT_DEFAUT) + "/", target: "_blank", rel: "noopener", text: "Ouvrir le WebRénov Dashboard" }),
      el("a", { class: "b", href: (p.adresse || PONT_DEFAUT) + "/prospection", target: "_blank", rel: "noopener", text: "Prospection" }),
      p.jeton ? el("button", { class: "b rouge", text: "Effacer", onclick: oublier }) : null), msg), etat);
  note("e", "", msg);
  async function lire() {
    msg.textContent = "Lecture…"; msg.className = "msg";
    try {
      const e = await pontApi("etat"), pr = e.prospection || {}, et = pr.etats || {};
      msg.textContent = `Relié à WebRénov Équipe ${e.version || ""}${e.arrete ? " · équipe arrêtée" : ""}.`; msg.className = "msg ok";
      const choix = el("select", {}, ...e.agents.map(a => el("option", { value: a.id, text: `${a.nom} · ${a.role}`, selected: a.id === "margaux" })));
      const texte = el("textarea", { rows: 3, placeholder: "Ex. : prépare les mails des garages de Flize" }), fil = el("div", { class: "console" }), m2 = el("p", { class: "msg" });
      const lireFil = async () => { try { const L = await pontApi("messages/" + choix.value); fil.replaceChildren(...L.slice(-12).map(x => el("div", { text: `${x.de === "moi" ? "Vous" : choix.selectedOptions[0].text.split(" · ")[0]} : ${x.texte}` }))); } catch (x) { fil.textContent = x.message; } };
      choix.onchange = lireFil;
      const envoyer = async () => { try { await pontApi("ordre", { agent: choix.value, texte: texte.value }); texte.value = ""; m2.textContent = "Message transmis."; m2.className = "msg ok"; setTimeout(lireFil, 1500); } catch (x) { m2.textContent = x.message; m2.className = "msg non"; } };
      const nomP = el("input", { placeholder: "Nom de l'entreprise ou du projet" }), m3 = el("p", { class: "msg" });
      const creer = async () => { try { const r = await pontApi("projet", { nom: nomP.value, notes: "Créé depuis le tableau de bord des applications" }); m3.textContent = "Projet n° " + r.id + " créé."; m3.className = "msg ok"; nomP.value = ""; } catch (x) { m3.textContent = x.message; m3.className = "msg non"; } };
      const importer = async () => { try { const r = await pontApi("prospection/importer", { campagne: "flize" }); m3.textContent = `${r.nouveaux} maquettes importées (${r.total} dans la campagne).`; m3.className = "msg ok"; lire(); } catch (x) { m3.textContent = x.message; m3.className = "msg non"; } };
      etat.replaceChildren(
        el("div", { class: "boite" }, el("h2", { text: "L'équipe" }), el("div", { class: "chiffres" },
          ...[["Agents", e.agents.length], ["Projets", e.projets.length], ["Fiches de prospection", pr.total | 0], ["Audités", (et["audité"] | 0) + (et["mail prêt"] | 0) + (et["envoyé"] | 0)], ["Mails prêts", et["mail prêt"] | 0], ["Envoyés", et["envoyé"] | 0]]
            .map(([t, v]) => el("div", { class: "chiffre" }, el("b", { text: String(v) }), el("small", { text: t }))))),
        el("div", { class: "boite" }, el("h2", { text: "Écrire à un agent" }), el("div", { class: "champs" }, el("label", {}, "Agent", choix), el("label", {}, "Message", texte)),
          el("div", { class: "ligne-b" }, el("button", { class: "b plein", text: "Envoyer", onclick: envoyer })), m2, fil),
        el("div", { class: "boite" }, el("h2", { text: "Projets et prospection" }), el("div", { class: "champs" }, el("label", {}, "Nouveau projet", nomP)),
          el("div", { class: "ligne-b" }, el("button", { class: "b", text: "Créer le projet", onclick: creer }), (pr.total | 0) ? null : el("button", { class: "b", text: "Importer les 68 maquettes de Flize", onclick: importer })), m3));
      lireFil();
    } catch (x) { msg.textContent = x.message; msg.className = "msg non"; }
  }
  if (p.jeton) lire();
}

/* ---------- Onglets, installation, démarrage ---------- */
function montrer(nom) { $$("#onglets button").forEach(b => b.classList.toggle("actif", b.dataset.onglet === nom)); $$(".onglet").forEach(s => s.hidden = s.id !== nom); if (nom === "audits") APPS.forEach(afficherAudit); if (nom === "equipe") dessinerEquipe(); }
$("#onglets").onclick = e => { const b = e.target.closest("button"); if (b) montrer(b.dataset.onglet); };
$("#rafraichir").onclick = () => chargerTout();
$("#auditTout").onclick = async () => { $("#auditTout").disabled = true; for (const a of APPS) await auditer(a); $("#auditTout").disabled = false; };
let invite = null;
addEventListener("beforeinstallprompt", e => { e.preventDefault(); invite = e; $("#installer").hidden = false; });
$("#installer").onclick = async () => { if (!invite) return; invite.prompt(); await invite.userChoice; invite = null; $("#installer").hidden = true; };
if ("serviceWorker" in navigator && location.protocol === "https:") navigator.serviceWorker.register("sw.js").catch(() => {});

fetch("applications.json", { cache: "no-store" }).then(r => r.json()).then(j => { APPS = j.applications; majCoffre(); chargerTout(); })
  .catch(() => { $("#cartes").textContent = "Liste des applications illisible."; });
window.TDB = { auditer: id => auditer(APPS.find(a => a.id === id)), etat: () => ({ ouvert: ouvert(), apps: APPS.length }) };
})();
