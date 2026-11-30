// Faux serveur AREA pour la PoC mobile. Node seul, aucune dépendance.
//
// Il expose le strict nécessaire pour vérifier le client mobile :
//   GET   /health                  sonde
//   GET   /about.json              catalogue des services (relu à chaque requête)
//   POST  /api/auth/login          login local -> token Bearer
//   GET   /api/workflows           liste des workflows de l'utilisateur (Bearer)
//   PATCH /api/workflows/:id       { "enabled": true|false } (Bearer)
//
// Ce n'est pas le futur serveur : les routes et formats sont des hypothèses de PoC,
// à aligner sur le contrat OpenAPI du back-end quand il existera.
//
// Usage : node server.js            (écoute sur 0.0.0.0:8080, PORT pour changer)
//         require('./server').createServer({ services }) depuis les tests

'use strict';

const crypto = require('node:crypto');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');

const DEMO_USER = { email: 'demo@area.test', password: 'area-poc-only' };
const SERVICES_FILE = path.join(__dirname, 'services.json');

function initialWorkflows() {
  return [
    { id: 1, name: 'Issue GitHub → message Discord', enabled: true,
      lastRun: { status: 'succeeded', at: '2026-11-30T14:02:00Z' } },
    { id: 2, name: 'Mail important → notification', enabled: false,
      lastRun: { status: 'failed', at: '2026-11-29T21:47:00Z' } },
    { id: 3, name: 'Chaque lundi → résumé Spotify', enabled: true, lastRun: null },
  ];
}

/**
 * @param {object} [opts]
 * @param {() => object[]} [opts.services] fournit la liste des services ; par défaut, relit services.json
 * @param {(line: string) => void} [opts.log] journal des requêtes (par défaut : rien)
 */
function createServer(opts = {}) {
  const readServices = opts.services ?? (() => JSON.parse(fs.readFileSync(SERVICES_FILE, 'utf8')));
  const log = opts.log ?? (() => {});
  const sessions = new Set();
  const state = { workflows: initialWorkflows(), requests: [] };

  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://localhost');
    const send = (status, body) => {
      res.writeHead(status, { 'content-type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify(body));
    };
    const auth = req.headers.authorization ?? '';
    const authed = auth.startsWith('Bearer ') && sessions.has(auth.slice(7));
    // On garde la trace des requêtes pour les tests, sans jamais garder le token lui-même.
    state.requests.push({ method: req.method, path: url.pathname, authed });
    log(`${req.method} ${url.pathname} ${authed ? '(auth)' : ''}`);

    try {
      if (req.method === 'GET' && url.pathname === '/health') return send(200, { status: 'ok' });

      if (req.method === 'GET' && url.pathname === '/about.json') {
        return send(200, {
          client: { host: req.socket.remoteAddress },
          server: { current_time: Math.floor(Date.now() / 1000), services: readServices() },
        });
      }

      if (req.method === 'POST' && url.pathname === '/api/auth/login') {
        const body = await readJson(req);
        if (body.email !== DEMO_USER.email || body.password !== DEMO_USER.password) {
          return send(401, { error: 'invalid_credentials' });
        }
        const token = crypto.randomBytes(24).toString('base64url');
        sessions.add(token);
        return send(200, { token, tokenType: 'Bearer' });
      }

      if (url.pathname.startsWith('/api/workflows')) {
        if (!authed) return send(401, { error: 'unauthorized' });
        if (req.method === 'GET' && url.pathname === '/api/workflows') return send(200, state.workflows);
        const m = url.pathname.match(/^\/api\/workflows\/(\d+)$/);
        if (req.method === 'PATCH' && m) {
          const wf = state.workflows.find((w) => w.id === Number(m[1]));
          if (!wf) return send(404, { error: 'not_found' });
          const body = await readJson(req);
          if (typeof body.enabled !== 'boolean') return send(400, { error: 'enabled must be a boolean' });
          wf.enabled = body.enabled;
          return send(200, wf);
        }
      }
      return send(404, { error: 'not_found' });
    } catch (e) {
      return send(400, { error: 'bad_request' });
    }
  });

  server.state = state;
  server.reset = () => {
    state.workflows = initialWorkflows();
    state.requests = [];
    sessions.clear();
  };
  return server;
}

function readJson(req) {
  return new Promise((resolve, reject) => {
    let data = '';
    req.on('data', (c) => { data += c; if (data.length > 1e5) req.destroy(); });
    req.on('end', () => { try { resolve(data ? JSON.parse(data) : {}); } catch (e) { reject(e); } });
    req.on('error', reject);
  });
}

module.exports = { createServer, DEMO_USER };

if (require.main === module) {
  const port = Number(process.env.PORT ?? 8080);
  createServer({ log: (l) => console.log(new Date().toISOString(), l) }).listen(port, '0.0.0.0', () => {
    console.log(`Faux serveur AREA sur http://0.0.0.0:${port}`);
    console.log(`Compte de démo : ${DEMO_USER.email} / ${DEMO_USER.password}`);
    console.log('Depuis le téléphone, utiliser l\'adresse IP du PC sur le réseau local.');
  });
}
