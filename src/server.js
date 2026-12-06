// Local-first Node HTTP server for @eyeoverthink/ecs-app Studio.
import http from 'node:http';
import fs from 'node:fs';
import { EcsWorld } from './ecs-world.js';

const UI_HTML_URL = new URL('../docs/index.html', import.meta.url);
const UI_ICON_URL = new URL('../docs/icon.svg', import.meta.url);

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
      if (raw.length > 1024 * 1024) reject(new Error('Payload too large'));
    });
    req.on('end', () => {
      if (!raw.trim()) return resolve({});
      try { resolve(JSON.parse(raw)); } catch { reject(new Error('Invalid JSON body')); }
    });
    req.on('error', reject);
  });
}

function sendJson(res, status, data) {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'content-length': Buffer.byteLength(body),
  });
  res.end(body);
}

export function createEcsAppServer({ world = null, rootDir = process.cwd(), persist = true } = {}) {
  const ecs = world || new EcsWorld({ rootDir, persist });

  const server = http.createServer(async (req, res) => {
    try {
      const parsed = new URL(req.url || '/', 'http://127.0.0.1');
      const pathname = parsed.pathname;

      if (pathname === '/' && req.method === 'GET') {
        const html = fs.readFileSync(UI_HTML_URL, 'utf8');
        res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
        return res.end(html);
      }

      if (pathname === '/icon.svg' && req.method === 'GET') {
        const svg = fs.readFileSync(UI_ICON_URL, 'utf8');
        res.writeHead(200, { 'content-type': 'image/svg+xml' });
        return res.end(svg);
      }

      if (pathname === '/api/health' && req.method === 'GET') {
        return sendJson(res, 200, { ok: true, mode: 'local-node-ecs', entities: ecs.entities.length, receipts: ecs.receipts.length });
      }

      if (pathname === '/api/world' && req.method === 'GET') {
        return sendJson(res, 200, {
          ok: true,
          publicKeyHex: ecs.keypair.publicKeyHex,
          components: ecs.components,
          entities: ecs.entities,
          receipts: ecs.receipts.slice(-10),
        });
      }

      if (pathname === '/api/entities' && req.method === 'POST') {
        const body = await readJsonBody(req);
        return sendJson(res, 200, { ok: true, ...ecs.upsertEntity(body) });
      }

      if (pathname.startsWith('/api/components/') && req.method === 'PATCH') {
        const name = decodeURIComponent(pathname.slice('/api/components/'.length));
        const body = await readJsonBody(req);
        return sendJson(res, 200, { ok: true, component: ecs.toggleComponent(name, body.enabled) });
      }

      if (pathname === '/api/auth/login' && req.method === 'POST') {
        const body = await readJsonBody(req);
        const out = ecs.login(body.username, body.password);
        return sendJson(res, out.ok ? 200 : 401, out);
      }

      if (pathname === '/api/security/seal' && req.method === 'POST') {
        const body = await readJsonBody(req);
        return sendJson(res, 200, { ok: true, ...ecs.sealAndScan(body.text, body.chunks) });
      }

      if (pathname === '/api/files' && req.method === 'GET') {
        const dir = parsed.searchParams.get('dir') || '.';
        return sendJson(res, 200, { ok: true, dir, items: ecs.listFiles(dir) });
      }

      if (pathname === '/api/files' && req.method === 'POST') {
        const body = await readJsonBody(req);
        return sendJson(res, 200, ecs.writeFileSafe(body.path, body.content));
      }

      if (pathname === '/api/help' && req.method === 'POST') {
        const body = await readJsonBody(req);
        return sendJson(res, 200, { ok: true, ...ecs.askHelpAgent(body.question) });
      }

      if (pathname === '/api/export' && req.method === 'GET') {
        return sendJson(res, 200, ecs.exportSnapshot());
      }

      return sendJson(res, 404, { ok: false, error: 'not-found' });
    } catch (err) {
      return sendJson(res, 400, { ok: false, error: err instanceof Error ? err.message : String(err) });
    }
  });

  return { server, world: ecs };
}
