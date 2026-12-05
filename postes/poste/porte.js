/* Porte d'entrée unique des postes : https://<adresse>/<agent>/... → conteneur <agent>:8100/...
   Le tunnel Cloudflare ne connaît que cette porte. */
'use strict';
const http = require('http');
const AGENTS = (process.env.AGENTS || '').split(',').map(s => s.trim()).filter(Boolean);
const PORT = Number(process.env.PORT || 8080);
// CIBLES (facultatif, mode Codespaces) : "clipia=127.0.0.1:8101,codeur=127.0.0.1:8102,…". Sinon : conteneur <agent>:8100.
const CIBLES = Object.fromEntries((process.env.CIBLES || '').split(',').map(s => s.trim().split('=')).filter(x => x.length === 2)
  .map(([a, h]) => [a.toLowerCase(), { host: h.split(':')[0], port: Number(h.split(':')[1]) }]));
const JOURNAL = process.env.JOURNAL === '1';

http.createServer((req, res) => {
  const m = req.url.match(/^\/([a-z0-9_-]+)(\/.*)?$/i);
  const agent = m && m[1].toLowerCase();
  if (!agent || !AGENTS.includes(agent)) {
    res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' });
    return res.end('Postes Clipia en marche. Agents : ' + AGENTS.join(', ') + '\n');
  }
  const c = CIBLES[agent] || { host: agent, port: 8100 };
  if (JOURNAL) console.log(new Date().toISOString().slice(11, 19) + ' ' + agent + ' ' + req.method + ' ' + (m[2] || '/').split('?')[0]);
  const amont = http.request({ host: c.host, port: c.port, path: m[2] || '/', method: req.method, headers: { ...req.headers, host: c.host + ':' + c.port } }, r => {
    res.writeHead(r.statusCode, r.headers); r.pipe(res);
  });
  amont.setTimeout(140000, () => amont.destroy(new Error('délai dépassé')));
  amont.on('error', e => { if (!res.headersSent) res.writeHead(502, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ erreur: 'poste ' + agent + ' injoignable : ' + e.message })); });
  req.pipe(amont);
}).listen(PORT, () => console.log('Porte prête sur ' + PORT + ' pour : ' + AGENTS.join(', ')));
