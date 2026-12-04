/* Porte d'entrée unique des postes : https://<adresse>/<agent>/... → conteneur <agent>:8100/...
   Le tunnel Cloudflare ne connaît que cette porte. */
'use strict';
const http = require('http');
const AGENTS = (process.env.AGENTS || '').split(',').map(s => s.trim()).filter(Boolean);
const PORT = Number(process.env.PORT || 8080);

http.createServer((req, res) => {
  const m = req.url.match(/^\/([a-z0-9_-]+)(\/.*)?$/i);
  const agent = m && m[1].toLowerCase();
  if (!agent || !AGENTS.includes(agent)) {
    res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' });
    return res.end('Postes Clipia en marche. Agents : ' + AGENTS.join(', ') + '\n');
  }
  const amont = http.request({ host: agent, port: 8100, path: m[2] || '/', method: req.method, headers: { ...req.headers, host: agent + ':8100' } }, r => {
    res.writeHead(r.statusCode, r.headers); r.pipe(res);
  });
  amont.setTimeout(140000, () => amont.destroy(new Error('délai dépassé')));
  amont.on('error', e => { if (!res.headersSent) res.writeHead(502, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ erreur: 'poste ' + agent + ' injoignable : ' + e.message })); });
  req.pipe(amont);
}).listen(PORT, () => console.log('Porte prête sur ' + PORT + ' pour : ' + AGENTS.join(', ')));
