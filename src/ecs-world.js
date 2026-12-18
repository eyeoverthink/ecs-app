// @eyeoverthink/ecs-app — Local-first Entity-Component-System App Runtime.
// Persists entities to disk (.ecs-app/world.json), enforces @eyeoverthink/sva-gate security,
// provides salted scrypt auth, sandboxed file browsing, and an ECS-aware in-app help agent.

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {
  StreamSealGuard,
  scanInjection,
  mintSvaEr1,
  evaluateSvaEr1,
  generateEd25519Keypair,
} from '@eyeoverthink/sva-gate';

export const DEFAULT_COMPONENTS = Object.freeze({
  storage: { enabled: true, engine: 'local-json', description: 'Persistent local JSON entity store (swappable to Postgres)' },
  auth: { enabled: true, engine: 'scrypt-session', description: 'Salted scrypt session auth + role guards' },
  security: { enabled: true, engine: '@eyeoverthink/sva-gate', description: 'StreamSealGuard PII sealing + prompt-injection scan + pinned Ed25519 receipts' },
  workspace: { enabled: true, engine: 'sandboxed-fs', description: 'Path-contained workspace file browser & portable export' },
  mcp: { enabled: true, engine: 'stdio-jsonrpc-2.0', description: 'Third-party agent MCP server (5 tools)' },
  helpAgent: { enabled: true, engine: 'ecs-schema-inspector', description: 'In-app help & architecture assistant reading live ECS state' },
});

export class EcsWorld {
  constructor({ rootDir = process.cwd(), persist = true } = {}) {
    this.rootDir = path.resolve(rootDir);
    this.persist = persist;
    this.stateDir = path.join(this.rootDir, '.ecs-app');
    this.stateFile = path.join(this.stateDir, 'world.json');
    this.keypair = generateEd25519Keypair();
    this.sessions = new Map();
    this.users = new Map();
    this.components = structuredClone(DEFAULT_COMPONENTS);
    this.entities = [];
    this.receipts = [];

    this._seedDefaultUser();
    if (this.persist && fs.existsSync(this.stateFile)) {
      this.load();
    } else {
      this.upsertEntity({
        id: 'app-home',
        kind: 'page',
        components: {
          ui: { title: 'My Local ECS App', theme: 'dark', layout: 'studio' },
          storage: { persistent: true },
        },
      });
    }
  }

  _seedDefaultUser() {
    this.registerUser('designer', 'local-dev-pass', 'admin');
  }

  registerUser(username, password, role = 'editor') {
    const salt = crypto.randomBytes(16).toString('hex');
    const hash = crypto.scryptSync(String(password), salt, 32).toString('hex');
    this.users.set(username, { username, role, salt, hash });
    return { username, role };
  }

  login(username, password) {
    const user = this.users.get(username);
    if (!user) return { ok: false, reason: 'unknown-user' };
    const derived = crypto.scryptSync(String(password), user.salt, 32).toString('hex');
    const match = crypto.timingSafeEqual(Buffer.from(derived, 'hex'), Buffer.from(user.hash, 'hex'));
    if (!match) return { ok: false, reason: 'invalid-password' };
    const token = crypto.randomBytes(24).toString('hex');
    const session = { token, username: user.username, role: user.role, issuedAt: new Date().toISOString() };
    this.sessions.set(token, session);
    return { ok: true, ...session };
  }

  verifySession(token) {
    if (!token || !this.sessions.has(token)) return { ok: false, reason: 'unauthorized' };
    return { ok: true, session: this.sessions.get(token) };
  }

  load() {
    const raw = JSON.parse(fs.readFileSync(this.stateFile, 'utf8'));
    if (raw.components) this.components = { ...structuredClone(DEFAULT_COMPONENTS), ...raw.components };
    if (Array.isArray(raw.entities)) this.entities = raw.entities;
    if (Array.isArray(raw.receipts)) this.receipts = raw.receipts;
  }

  save() {
    if (!this.persist) return;
    fs.mkdirSync(this.stateDir, { recursive: true });
    const tmp = `${this.stateFile}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify({
      schema: 'ECS-APP/1',
      updatedAt: new Date().toISOString(),
      components: this.components,
      entities: this.entities,
      receipts: this.receipts.slice(-50),
    }, null, 2));
    fs.renameSync(tmp, this.stateFile);
  }

  toggleComponent(name, enabled) {
    if (!Object.prototype.hasOwnProperty.call(this.components, name)) {
      throw new Error(`Unknown ECS component: ${name}`);
    }
    this.components[name].enabled = Boolean(enabled);
    const receipt = this._mintMutationReceipt('toggle_component', { name, enabled: this.components[name].enabled });
    this.save();
    return { name, ...this.components[name], receipt };
  }

  upsertEntity(entity) {
    if (!entity || typeof entity.id !== 'string' || !entity.id.trim()) {
      throw new Error('Entity requires a non-empty string id');
    }
    const clean = {
      id: entity.id.trim(),
      kind: String(entity.kind || 'record'),
      components: entity.components && typeof entity.components === 'object' ? entity.components : {},
      updatedAt: new Date().toISOString(),
    };
    const idx = this.entities.findIndex((e) => e.id === clean.id);
    if (idx === -1) this.entities.push(clean);
    else this.entities[idx] = clean;

    const receipt = this._mintMutationReceipt('upsert_entity', { id: clean.id, kind: clean.kind });
    this.save();
    return { entity: clean, receipt };
  }

  _mintMutationReceipt(action, data) {
    if (!this.components.security?.enabled) return null;
    const minted = mintSvaEr1({
      agencyName: '@eyeoverthink/ecs-app',
      missionId: action,
      rSan: { action, ...data },
      keypair: this.keypair,
    });
    const verified = evaluateSvaEr1({
      receipt: minted.receipt,
      deliverable: minted.deliverable,
      expectedPublicKeys: [this.keypair.publicKeyHex],
    });
    const entry = {
      action,
      verified: verified.ok,
      outcome: verified.outcome,
      publicKeyHex: minted.publicKeyHex,
      receipt: minted.receipt,
      deliverable: minted.deliverable,
    };
    this.receipts.push(entry);
    return entry;
  }

  sealAndScan(text, chunks = null) {
    const guard = new StreamSealGuard();
    const parts = Array.isArray(chunks) && chunks.length > 0 ? chunks : [String(text ?? '')];
    const sealed = parts.map((c) => guard.push(String(c))).join('') + guard.flush();
    const audit = guard.session.audit(sealed);
    const injection = scanInjection(parts.join(''));
    const receipt = this._mintMutationReceipt('seal_and_scan', { clean: audit.clean, suspicious: injection.suspicious });
    return { sealed, audit, injection, placeholders: guard.session.size, receipt };
  }

  _resolveSafePath(relPath = '.') {
    const target = path.resolve(this.rootDir, String(relPath || '.'));
    const rel = path.relative(this.rootDir, target);
    if (rel.startsWith('..') || path.isAbsolute(rel)) {
      throw new Error(`Path traversal blocked outside workspace root: ${relPath}`);
    }
    return target;
  }

  listFiles(relDir = '.') {
    const abs = this._resolveSafePath(relDir);
    const items = fs.readdirSync(abs, { withFileTypes: true })
      .filter((d) => d.name !== 'node_modules' && d.name !== '.git')
      .map((d) => ({
        name: d.name,
        type: d.isDirectory() ? 'dir' : 'file',
        path: path.relative(this.rootDir, path.join(abs, d.name)).replace(/\\/g, '/'),
      }))
      .sort((a, b) => (a.type === b.type ? a.name.localeCompare(b.name) : a.type === 'dir' ? -1 : 1));
    return items;
  }

  readFileSafe(relPath) {
    const abs = this._resolveSafePath(relPath);
    return fs.readFileSync(abs, 'utf8');
  }

  writeFileSafe(relPath, content) {
    const abs = this._resolveSafePath(relPath);
    fs.mkdirSync(path.dirname(abs), { recursive: true });
    fs.writeFileSync(abs, String(content ?? ''), 'utf8');
    const receipt = this._mintMutationReceipt('write_file', { path: relPath, bytes: Buffer.byteLength(String(content ?? '')) });
    return { ok: true, path: relPath, receipt };
  }

  askHelpAgent(question) {
    const q = String(question ?? '').toLowerCase();
    const active = Object.entries(this.components).filter(([, c]) => c.enabled).map(([k]) => k);
    if (q.includes('genesis') || q.includes('nodule') || q.includes('article vi') || q.includes('preview delay')) {
      return {
        answer: 'Genesis-rooted recursive ECS keeps Entity 0, mirror workspaces, and the 9-nodule MERN + PostgreSQL retro workplace. Lesson Two and autonomous execution are HELD. Preview delay never auto-commits. See docs/NODULAR_MERN_PG_GENESIS_SPEC.md.',
        activeComponents: active,
      };
    }
    if (q.includes('mcp') || q.includes('agent')) {
      return {
        answer: `MCP is ${this.components.mcp.enabled ? 'ENABLED' : 'DISABLED'}. Connect Claude Code, Cursor, or Codex with: npx -y @eyeoverthink/ecs-app mcp. Exposes 5 tools: ecs_list_entities, ecs_upsert_entity, ecs_toggle_component, ecs_read_file, ecs_help.`,
        activeComponents: active,
      };
    }
    if (q.includes('security') || q.includes('secret') || q.includes('receipt') || q.includes('auth')) {
      return {
        answer: `Security uses @eyeoverthink/sva-gate (StreamSealGuard + scanInjection + pinned Ed25519 SVA-ER/1 receipts). Active public key: ${this.keypair.publicKeyHex.slice(0, 16)}... Recorded ${this.receipts.length} signed mutation receipt(s).`,
        activeComponents: active,
      };
    }
    if (q.includes('export') || q.includes('save') || q.includes('persist') || q.includes('storage')) {
      return {
        answer: `Your app persists locally at ${this.stateFile} (never expires like a chat artifact). Use GET /api/export or the Export button to download a portable ECS-APP/1 JSON snapshot.`,
        activeComponents: active,
      };
    }
    return {
      answer: `ECS Studio is running with ${active.length}/6 components active (${active.join(', ')}), ${this.entities.length} entity record(s), and ${this.receipts.length} signed receipts. Ask about "mcp", "security", or "export" for specifics.`,
      activeComponents: active,
    };
  }

  exportSnapshot() {
    return {
      schema: 'ECS-APP/1',
      exportedAt: new Date().toISOString(),
      publicKeyHex: this.keypair.publicKeyHex,
      components: this.components,
      entities: this.entities,
      receiptCount: this.receipts.length,
    };
  }
}
