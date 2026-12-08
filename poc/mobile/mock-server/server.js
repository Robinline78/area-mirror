// Faux serveur AREA, pour essayer l'app sur un vrai téléphone. Node seul, aucune dépendance.
// Lancer : node server.js   (port 8080)
// Ce n'est pas le futur back-end : les routes sont des hypothèses de PoC.

const crypto = require('node:crypto');
const fs = require('node:fs');
const http = require('node:http');

const DEMO_USER = { email: 'demo@area.test', password: 'area-poc-only' };
const tokens = new Set(); // tokens distribués au login
const workflows = [
  { id: 1, name: 'Issue GitHub → message Discord', enabled: true, lastRun: { status: 'succeeded', at: '2026-11-30T14:00:00Z' } },
  { id: 2, name: 'Mail important → notification', enabled: false, lastRun: { status: 'failed', at: '2026-11-29T21:47:00Z' } },
  { id: 3, name: 'Chaque lundi → résumé Spotify', enabled: true, lastRun: null },
];

http.createServer((req, res) => {
  let body = '';
  req.on('data', (chunk) => (body += chunk));
  req.on('end', () => {
    console.log(req.method, req.url);
    const send = (status, data) => {
      res.writeHead(status, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(data));
    };
    const json = () => { try { return JSON.parse(body); } catch { return {}; } };

    // Catalogue des services : relu dans services.json à chaque requête.
    if (req.method === 'GET' && req.url === '/about.json') {
      const services = JSON.parse(fs.readFileSync(`${__dirname}/services.json`, 'utf8'));
      return send(200, { client: { host: req.socket.remoteAddress }, server: { current_time: Math.floor(Date.now() / 1000), services } });
    }

    if (req.method === 'POST' && req.url === '/api/auth/login') {
      const { email, password } = json();
      if (email !== DEMO_USER.email || password !== DEMO_USER.password) return send(401, { error: 'invalid_credentials' });
      const token = crypto.randomBytes(24).toString('hex');
      tokens.add(token);
      return send(200, { token });
    }

    // Les routes suivantes demandent un token valide.
    const token = (req.headers.authorization ?? '').replace('Bearer ', '');
    if (!tokens.has(token)) return send(401, { error: 'unauthorized' });

    if (req.method === 'GET' && req.url === '/api/workflows') return send(200, workflows);

    const workflow = workflows.find((w) => req.url === `/api/workflows/${w.id}`);
    if (req.method === 'PATCH' && workflow) {
      workflow.enabled = json().enabled === true;
      return send(200, workflow);
    }

    send(404, { error: 'not_found' });
  });
}).listen(8080, '0.0.0.0', () => {
  console.log('Faux serveur AREA sur le port 8080');
  console.log(`Compte de démo : ${DEMO_USER.email} / ${DEMO_USER.password}`);
});
