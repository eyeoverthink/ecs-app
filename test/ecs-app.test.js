import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { EcsWorld, createEcsAppServer, createEcsMcpHandler } from '../src/index.js';

function mkTempDir() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'ecs-app-test-'));
}

test('EcsWorld persists entities to .ecs-app/world.json and reloads cleanly across instances', () => {
  const dir = mkTempDir();
  try {
    const w1 = new EcsWorld({ rootDir: dir, persist: true });
    const res = w1.upsertEntity({ id: 'pricing-card', kind: 'component', components: { price: 29 } });
    assert.equal(res.receipt.verified, true);
    assert.equal(res.receipt.outcome, 'verified');

    const w2 = new EcsWorld({ rootDir: dir, persist: true });
    assert.ok(w2.entities.some((e) => e.id === 'pricing-card' && e.components.price === 29));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('Auth component uses salted scrypt and verifies sessions; workspace blocks path traversal', () => {
  const dir = mkTempDir();
  try {
    const w = new EcsWorld({ rootDir: dir, persist: true });
    const bad = w.login('designer', 'wrong');
    assert.equal(bad.ok, false);
    const good = w.login('designer', 'local-dev-pass');
    assert.equal(good.ok, true);
    assert.equal(w.verifySession(good.token).ok, true);

    w.writeFileSafe('notes/hello.txt', 'local persistent file');
    assert.equal(w.readFileSafe('notes/hello.txt'), 'local persistent file');
    assert.throws(() => w.readFileSafe('../outside.txt'), /Path traversal blocked/);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('Security component uses @eyeoverthink/sva-gate StreamSealGuard to catch split-token secrets', () => {
  const dir = mkTempDir();
  try {
    const w = new EcsWorld({ rootDir: dir, persist: false });
    const out = w.sealAndScan('', ['Token sk-ant-', 'api03-secretkey1234567890abcdef for alice@example.com']);
    assert.ok(!out.sealed.includes('sk-ant-'));
    assert.ok(!out.sealed.includes('alice@example.com'));
    assert.equal(out.audit.clean, true);
    assert.equal(out.receipt.verified, true);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('Live HTTP server and MCP handler work end-to-end', async () => {
  const dir = mkTempDir();
  const { server, world } = createEcsAppServer({ rootDir: dir, persist: true });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const base = `http://127.0.0.1:${port}`;

  try {
    const health = await (await fetch(`${base}/api/health`)).json();
    assert.equal(health.ok, true);
    assert.equal(health.mode, 'local-node-ecs');

    const created = await (await fetch(`${base}/api/entities`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ id: 'hero-1', kind: 'page', components: { title: 'Hello' } }),
    })).json();
    assert.equal(created.ok, true);
    assert.equal(created.receipt.verified, true);

    const help = await (await fetch(`${base}/api/help`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ question: 'How do I use MCP?' }),
    })).json();
    assert.ok(help.answer.includes('ecs_list_entities'));

    const mcp = createEcsMcpHandler(world);
    const init = mcp({ jsonrpc: '2.0', id: 1, method: 'initialize' });
    assert.equal(init.result.serverInfo.name, '@eyeoverthink/ecs-app');
    const tools = mcp({ jsonrpc: '2.0', id: 2, method: 'tools/list' });
    assert.equal(tools.result.tools.length, 5);
    const call = mcp({ jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'ecs_list_entities', arguments: {} } });
    assert.ok(call.result.content[0].text.includes('hero-1'));
  } finally {
    await new Promise((resolve) => server.close(resolve));
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
