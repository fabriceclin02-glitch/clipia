#!/usr/bin/env node
/**
 * CLIPIA X10 Ultra — outil du VENDEUR : fabrique à la main un code d'abonnement (si le serveur
 * automatique n'est pas installé, ou pour offrir un mois). Il faut la clé privée des abonnements :
 * fichier Clipia-ABONNEMENTS-CLE-PRIVEE.json à côté de cet outil (jamais sur GitHub), ou variable CLIPIA_ABO_CLE.
 *
 *   node outils/abonnement.mjs depart client@mail.fr [jours=31]     → code formule Départ
 *   node outils/abonnement.mjs pro    client@mail.fr 31
 *   node outils/abonnement.mjs ultra  client@mail.fr 31
 *   node outils/abonnement.mjs verifier client@mail.fr CLIPA-…      → contrôle un code
 *
 * Format (80 octets, base32 Crockford, préfixe CLIPA-) : message 16 octets
 *   0x41 · formule (1 Départ, 2 Pro, 3 Ultra) · id (4) · empreinte e-mail (4) · jour début (2) · jour fin (2) · 0 0
 * + signature Ed25519 (64). Jours comptés depuis le 1er janvier 2026 (UTC). Même format dans
 * app-plus/js/plus-abo.js (vérification) et serveur-abonnements/worker.js (fabrication automatique).
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ICI = path.dirname(fileURLToPath(import.meta.url));
const ALPHA = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
const JOUR0 = Date.UTC(2026, 0, 1), JOUR = 86400000;
const PLANS = { depart: 1, pro: 2, ultra: 3 };
export const b32 = (buf) => { let bits = 0, v = 0, o = ''; for (const b of buf) { v = ((v << 8) | b) & 0xffff; bits += 8; while (bits >= 5) { o += ALPHA[(v >>> (bits - 5)) & 31]; bits -= 5; } } if (bits) o += ALPHA[(v << (5 - bits)) & 31]; return o; };
export const deB32 = (s) => { let bits = 0, v = 0; const o = []; for (const ch of s) { const i = ALPHA.indexOf(ch); if (i < 0) continue; v = ((v << 5) | i) & 0xffff; bits += 5; if (bits >= 8) { o.push((v >>> (bits - 8)) & 255); bits -= 8; } } return Buffer.from(o); };
const empreinte = (e) => crypto.createHash('sha256').update(String(e).trim().toLowerCase()).digest().subarray(0, 4);

function chargerCle() {
  const f = process.env.CLIPIA_ABO_CLE || [path.join(ICI, 'Clipia-ABONNEMENTS-CLE-PRIVEE.json'), path.join(process.cwd(), 'Clipia-ABONNEMENTS-CLE-PRIVEE.json')].find(x => fs.existsSync(x));
  if (!f) { console.error('Clé privée introuvable : mets Clipia-ABONNEMENTS-CLE-PRIVEE.json à côté de cet outil (ou variable CLIPIA_ABO_CLE).'); process.exit(1); }
  return crypto.createPrivateKey({ key: Buffer.from(JSON.parse(fs.readFileSync(f, 'utf8')).cle, 'base64'), format: 'der', type: 'pkcs8' });
}

export function fabriquer(privee, plan, email, jours = 31, debut = Date.now()) {
  const msg = Buffer.alloc(16);
  const j0 = Math.floor((debut - JOUR0) / JOUR), j1 = j0 + Math.max(1, Math.min(400, jours)) - 1;
  msg[0] = 0x41; msg[1] = PLANS[plan]; crypto.randomBytes(4).copy(msg, 2); empreinte(email).copy(msg, 6);
  msg.writeUInt16BE(j0, 10); msg.writeUInt16BE(j1, 12);
  const code = b32(Buffer.concat([msg, crypto.sign(null, msg, privee)]));
  return 'CLIPA-' + code.match(/.{1,5}/g).join('-');
}
export function verifier(publique, email, code) {
  const b = deB32(String(code).toUpperCase().replace(/^CLIPA[-\s]?/, '').replace(/[^0-9A-Z]/g, ''));
  if (b.length < 80) return 'incomplet';
  const msg = b.subarray(0, 16);
  if (!crypto.verify(null, msg, publique, b.subarray(16, 80))) return 'signature invalide';
  if (!msg.subarray(6, 10).equals(empreinte(email))) return 'e-mail différent';
  const plan = Object.keys(PLANS).find(k => PLANS[k] === msg[1]);
  const fin = new Date(JOUR0 + (msg.readUInt16BE(12) + 1) * JOUR - 1);
  return `OK — formule ${plan}, du ${new Date(JOUR0 + msg.readUInt16BE(10) * JOUR).toLocaleDateString('fr-FR')} au ${fin.toLocaleDateString('fr-FR')}`;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const [cmd, email, x] = process.argv.slice(2);
  if (!cmd || !email) { console.log('Usage : node outils/abonnement.mjs depart|pro|ultra client@mail.fr [jours]   ou   verifier client@mail.fr CODE'); process.exit(1); }
  const privee = chargerCle();
  if (cmd === 'verifier') console.log(verifier(crypto.createPublicKey(privee), email, x));
  else if (PLANS[cmd]) console.log(fabriquer(privee, cmd, email, x ? +x : 31));
  else { console.error('Formule inconnue : depart, pro ou ultra.'); process.exit(1); }
}
