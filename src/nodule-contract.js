// @eyeoverthink/ecs-app — Callable ECS nodule contract.
// Deterministic ports, SHA-256 receipts, Article VI independent judgment,
// and G50.1h-compatible testimony chains. Lesson Two stays held.

import crypto from 'node:crypto';

export const GENESIS_LINK = '0'.repeat(64);

export const HOLD_POLICY = Object.freeze({
  executionAuthorized: false,
  executed: false,
  promotion: false,
  teachingAuthority: false,
  lessonTwo: 'HELD',
  autonomousExecution: 'HELD',
  mode: 'research-replay',
  testimony: true,
});

export const EXPORT_TARGETS = Object.freeze([
  'ecs-app/1',
  'docker-compose',
  'postgres-ddl',
  'mongo-indexes',
  'openapi',
  'retro-workplace-manifest',
]);

export const NODULE_IDS = Object.freeze([
  'nodule.gateway.express',
  'nodule.ui.react-retro',
  'nodule.runtime.node',
  'nodule.store.mongodb',
  'nodule.store.postgresql',
  'nodule.auth.session',
  'nodule.sync.dual-store',
  'nodule.agent.sidecar',
  'nodule.export.compiler',
]);

export const MERN_PG_RETRO_FORMULA = Object.freeze({
  id: 'formula.mern-pg-retro-workplace@1.0.0',
  version: '1.0.0',
  stack: 'stack.fullstack.mern-pg-retro',
  title: 'MERN + PostgreSQL Retro Workplace',
  nodules: NODULE_IDS,
  spawnRules: Object.freeze({
    maxDepth: 3,
    maxChildren: 4,
    autoMaterializeNodules: true,
  }),
  dualStore: Object.freeze({
    document: 'mongodb',
    relational: 'postgresql',
    identitySource: 'postgresql',
    blobSource: 'mongodb',
    sidecarSource: 'postgresql',
  }),
  exportTargets: EXPORT_TARGETS,
  policy: HOLD_POLICY,
  lineage: Object.freeze({
    evidenceExchange: 'eyeoverthink/fraymus-evidence-exchange',
    genesis: 'eyeoverthink/fraymus-genesis',
    gates: Object.freeze(['G50.1', 'G50.1h', 'G50.5', 'Apprentice Zero']),
    lessonTwo: 'HELD',
  }),
});

const RECEIPT_FIELDS = Object.freeze([
  'schema', 'origin', 'seq', 'prev', 'kind', 'status', 'time', 'release', 'artifact', 'bytes',
]);

const LEAKED_JUDGMENT_KEYS = Object.freeze([
  'teacherConclusion', 'conclusion', 'proposerConclusion', 'actualOutcome', 'observed', 'gold', 'label',
]);

export function assertHold(policy = HOLD_POLICY) {
  if (
    !policy
    || policy.lessonTwo !== 'HELD'
    || policy.autonomousExecution !== 'HELD'
    || policy.executionAuthorized !== false
    || policy.teachingAuthority !== false
    || policy.promotion !== false
    || policy.executed !== false
  ) {
    throw new Error('Lesson Two and autonomous execution are held; a receipt cannot authorize them');
  }
  return policy;
}

export function canonicalize(value) {
  if (value === null || typeof value !== 'object') {
    if (typeof value === 'number' && !Number.isFinite(value)) {
      throw new Error('Canonical JSON rejects non-finite numbers');
    }
    return value;
  }
  if (Array.isArray(value)) return value.map((item) => canonicalize(item));
  const out = Object.create(null);
  for (const key of Object.keys(value).sort()) {
    Object.defineProperty(out, key, {
      value: canonicalize(value[key]),
      enumerable: true,
      writable: true,
      configurable: true,
    });
  }
  return out;
}

export function canonical(value) {
  return JSON.stringify(canonicalize(value));
}

export function digest(value) {
  return crypto.createHash('sha256').update(canonical(value), 'utf8').digest('hex');
}

function isHex(value, size) {
  return typeof value === 'string' && value.length === size && /^[0-9a-f]+$/.test(value);
}

function validKind(kind) {
  return typeof kind === 'string' && /^[a-z][a-z0-9._-]{0,63}$/.test(kind);
}

function validTime(value) {
  return typeof value === 'string' && Number.isFinite(Date.parse(value)) && /(?:Z|[+-]\d{2}:\d{2})$/.test(value);
}

export class ReceiptChain {
  constructor({ origin } = {}) {
    this.origin = origin || crypto.randomBytes(16).toString('hex');
    if (!isHex(this.origin, 32)) throw new Error('Chain origin must be 32 hex characters');
    this.head = GENESIS_LINK;
    this.rows = [];
    this.artifacts = new Map();
    this.local = true;
    this.testimony = [];
  }

  append({ kind, status = 'recorded', body, time } = {}) {
    if (!validKind(kind)) throw new Error(`Invalid receipt kind: ${kind}`);
    if (!['pass', 'fail', 'held', 'recorded'].includes(status)) {
      throw new Error(`Invalid receipt status: ${status}`);
    }
    if (body === null || typeof body !== 'object' || Array.isArray(body)) {
      throw new Error('Receipt body must be an object');
    }
    const raw = canonical(body);
    const bytes = Buffer.byteLength(raw);
    if (bytes <= 0 || bytes > 4 * 1024 * 1024) throw new Error('Receipt body exceeds the 4 MiB testimony bound');
    const artifact = digest(body);
    const row = {
      schema: 'academy.receipt/1',
      origin: this.origin,
      seq: this.rows.length + 1,
      prev: this.head,
      kind,
      status,
      time: time || new Date().toISOString(),
      release: digest({ formula: MERN_PG_RETRO_FORMULA.id, policy: HOLD_POLICY.lessonTwo }),
      artifact,
      bytes,
    };
    if (!validTime(row.time)) throw new Error('Receipt time must be timezone-aware');
    const seal = digest(row);
    this.artifacts.set(artifact, raw);
    this.rows.push(row);
    this.head = seal;
    return { seal, row: { ...row }, body };
  }

  toSnapshot() {
    return {
      origin: this.origin,
      head: this.head,
      chain: this.rows.map((row) => ({ ...row })),
      artifacts: Object.fromEntries(this.artifacts),
      testimony: this.testimony.map((item) => ({ ...item })),
    };
  }

  static fromSnapshot(snapshot) {
    if (!snapshot || typeof snapshot !== 'object') throw new Error('snapshot is missing its receipt chain');
    if (!isHex(snapshot.origin, 32) || !isHex(snapshot.head, 64)) throw new Error('invalid chain ID');
    const chain = new ReceiptChain({ origin: snapshot.origin });
    const rows = Array.isArray(snapshot.chain) ? snapshot.chain : [];
    if (rows.length === 0) {
      if (snapshot.head !== GENESIS_LINK) throw new Error('head mismatch or truncated history');
      chain.testimony = Array.isArray(snapshot.testimony) ? snapshot.testimony.map((item) => ({ ...item })) : [];
      return chain;
    }
    ReceiptChain.verifyDrop({
      schema: 'academy.drop/1',
      origin: snapshot.origin,
      head: snapshot.head,
      chain: rows,
      artifacts: snapshot.artifacts || {},
    });
    chain.rows = rows.map((row) => ({ ...row }));
    chain.head = snapshot.head;
    chain.artifacts = new Map(Object.entries(snapshot.artifacts || {}));
    chain.testimony = (snapshot.testimony || []).map((item) => ({ ...item }));
    return chain;
  }

  exportDrop() {
    if (this.rows.length === 0) throw new Error('empty history');
    return {
      schema: 'academy.drop/1',
      origin: this.origin,
      head: this.head,
      chain: this.rows.map((row) => ({ ...row })),
      artifacts: Object.fromEntries(this.artifacts),
    };
  }

  static verifyDrop(drop) {
    if (!drop || drop.schema !== 'academy.drop/1') throw new Error('drop format');
    if (!isHex(drop.origin, 32) || !isHex(drop.head, 64)) throw new Error('invalid chain ID');
    if (!Array.isArray(drop.chain) || drop.chain.length === 0) throw new Error('empty drop');
    const artifacts = drop.artifacts || {};
    let prev = GENESIS_LINK;
    for (let i = 0; i < drop.chain.length; i += 1) {
      const row = drop.chain[i];
      const fields = new Set(Object.keys(row));
      if (fields.size !== RECEIPT_FIELDS.length || RECEIPT_FIELDS.some((field) => !fields.has(field))) {
        throw new Error('receipt fields');
      }
      if (row.schema !== 'academy.receipt/1') throw new Error('receipt fields');
      if (row.origin !== drop.origin || row.prev !== prev || row.seq !== i + 1) throw new Error('broken chain');
      if (!validKind(row.kind) || !['pass', 'fail', 'held', 'recorded'].includes(row.status)) {
        throw new Error('kind or status');
      }
      if (!isHex(row.artifact, 64) || !isHex(row.release, 64) || !Number.isInteger(row.bytes)) {
        throw new Error('artifact metadata');
      }
      if (!validTime(row.time)) throw new Error('receipt time');
      const raw = artifacts[row.artifact];
      if (typeof raw !== 'string') throw new Error('changed artifact');
      const bytes = Buffer.byteLength(raw);
      if (bytes <= 0 || bytes > 4 * 1024 * 1024 || bytes !== row.bytes) throw new Error('changed artifact');
      const parsed = JSON.parse(raw);
      if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
        throw new Error('expected canonical JSON object');
      }
      if (canonical(parsed) !== raw || digest(parsed) !== row.artifact) throw new Error('expected canonical JSON object');
      const seal = digest(row);
      prev = seal;
    }
    if (prev !== drop.head) throw new Error('head mismatch or truncated history');
    return {
      ok: true,
      head: drop.head,
      origin: drop.origin,
      testimony: true,
      local: false,
      executed: false,
      executionAuthorized: false,
      lessonTwo: 'HELD',
      autonomousExecution: 'HELD',
    };
  }

  importTestimony(drop) {
    const verified = ReceiptChain.verifyDrop(drop);
    if (drop.origin === this.origin) throw new Error('cannot import into own chain');
    this.testimony.push({
      origin: drop.origin,
      head: drop.head,
      local: false,
      executed: false,
      executionAuthorized: false,
      lessonTwo: 'HELD',
      autonomousExecution: 'HELD',
      teachingAuthority: false,
    });
    return { ...verified, imported: true };
  }
}

export function projectEncoder(input, { retain = ['words', 'bigrams'] } = {}) {
  const text = typeof input === 'string' ? input : canonical(input);
  const words = text.toLowerCase().match(/[a-z0-9]+(?:'[a-z]+)?/g) || [];
  const bigrams = [];
  for (let i = 1; i < words.length; i += 1) bigrams.push(`${words[i - 1]} ${words[i]}`);
  const punctuation = text.match(/[^\w\s]/g) || [];
  const channels = { words, bigrams, punctuation };
  const retained = {};
  const dropped = {};
  const keep = new Set(retain);
  for (const [name, features] of Object.entries(channels)) {
    if (keep.has(name)) retained[name] = features;
    else dropped[name] = features;
  }
  return { input: text, retained, dropped };
}

export class ArticleVIGuard {
  constructor() {
    this._sealed = null;
    this._conclusion = undefined;
    this.experience = null;
  }

  sealInitialJudgment({ input, prediction, retain } = {}) {
    if (this._sealed) throw new Error('Article VI: the independent judgment is already sealed');
    const args = { input, prediction, retain };
    for (const key of LEAKED_JUDGMENT_KEYS) {
      if (Object.prototype.hasOwnProperty.call(arguments[0] || {}, key)) {
        throw new Error('Article VI: initial judgment must be sealed before the teacher conclusion');
      }
    }
    if (typeof prediction !== 'string' || !prediction.trim()) {
      throw new Error('Article VI: an independent prediction is required');
    }
    if (input === undefined || input === null || input === '') {
      throw new Error('Article VI: input is required');
    }
    const projected = projectEncoder(input, { retain });
    const body = {
      article: 'VI',
      input: projected.input,
      encoderRetention: projected.retained,
      droppedFeatures: projected.dropped,
      prediction,
    };
    const seal = digest(body);
    this._sealed = { ...body, seal };
    return {
      article: 'VI',
      seal,
      input: body.input,
      encoderRetention: body.encoderRetention,
      droppedFeatures: body.droppedFeatures,
      prediction,
      conclusionIncluded: false,
    };
  }

  receiveConclusion(conclusion) {
    if (!this._sealed) {
      throw new Error('Article VI: seal the independent judgment before receiving the teacher conclusion');
    }
    if (this._conclusion !== undefined) throw new Error('Article VI: the teacher conclusion was already received');
    if (typeof conclusion !== 'string' || !conclusion.trim()) {
      throw new Error('Article VI: teacher conclusion must be a non-empty string');
    }
    this._conclusion = conclusion;
    return { seal: this._sealed.seal, received: true, conclusionIncludedInSeal: false };
  }

  recordOutcome(actualOutcome) {
    if (!this._sealed) throw new Error('Article VI: missing sealed independent verdict');
    if (this._conclusion === undefined) {
      throw new Error('Article VI: record the teacher conclusion before the actual outcome');
    }
    if (this.experience) throw new Error('Article VI: the experience tuple is already recorded');
    if (typeof actualOutcome !== 'string' || !actualOutcome.trim()) {
      throw new Error('Article VI: actual outcome is required');
    }
    const again = digest({
      article: 'VI',
      input: this._sealed.input,
      encoderRetention: this._sealed.encoderRetention,
      droppedFeatures: this._sealed.droppedFeatures,
      prediction: this._sealed.prediction,
    });
    if (again !== this._sealed.seal) throw new Error('Article VI: sealed verdict no longer matches the pre-conclusion judgment');
    this.experience = {
      input: this._sealed.input,
      encoderRetention: this._sealed.encoderRetention,
      droppedFeatures: this._sealed.droppedFeatures,
      prediction: this._sealed.prediction,
      sealedIndependentVerdict: this._sealed.seal,
      actualOutcome,
      teacherConclusion: this._conclusion,
      disagreement: this._sealed.prediction !== this._conclusion,
      executionAuthorized: false,
      lessonTwo: 'HELD',
    };
    return this.experience;
  }
}

export function createArticleVIGuard() {
  return new ArticleVIGuard();
}

export function evaluateDualStore({ postgres, mongo, outbox } = {}) {
  const violations = [];
  if (!postgres || typeof postgres !== 'object' || !mongo || typeof mongo !== 'object') {
    violations.push('both-stores-required');
    return { ok: false, violations };
  }
  if (!postgres.entityId || postgres.entityId !== mongo.entityId) violations.push('entity-id-mismatch');
  if (!postgres.formulaVersion || postgres.formulaVersion !== mongo.formulaVersion) {
    violations.push('formula-version-mismatch');
  }
  if (postgres.roleSource !== 'postgresql') violations.push('identity-source');
  if (mongo.blobSource !== 'mongodb') violations.push('blob-source');
  const bothAck = postgres.ack === true && mongo.ack === true;
  const pending = outbox && outbox.status === 'pending' && outbox.entityId === postgres.entityId;
  if (!bothAck && !pending) violations.push('commit-requires-both-acks-or-outbox');
  const missingSide = postgres.missing === true || mongo.missing === true;
  if (missingSide && postgres.tombstone !== true && mongo.tombstone !== true) {
    violations.push('orphan-without-tombstone');
  }
  if (mongo.sidecar) {
    const postgresDigest = postgres.sidecar && postgres.sidecar.digest;
    const mongoDigest = mongo.sidecar.digest;
    if (!postgres.sidecar || postgres.sidecar.source !== 'postgresql' || !postgresDigest || !mongoDigest) {
      violations.push('sidecar-source');
    }
    if (!postgresDigest || !mongoDigest || postgresDigest !== mongoDigest) violations.push('sidecar-mirror-digest');
  } else if (postgres.sidecar && postgres.sidecar.source !== 'postgresql') {
    violations.push('sidecar-source');
  }
  return { ok: violations.length === 0, violations };
}

function workspacePathAllowed(value) {
  if (typeof value !== 'string' || value.length === 0 || value.includes('\0')) return false;
  if (value.startsWith('/') || value.startsWith('\\') || value.startsWith('//')) return false;
  if (/^[a-zA-Z]:[\\/]/.test(value)) return false;
  return !value.split(/[/\\]/).includes('..');
}

function portType(value) {
  if (Array.isArray(value)) return 'array';
  if (value === null) return 'null';
  return typeof value;
}

export function validatePorts(schema, value, label) {
  if (!schema) return;
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error(`${label} must be an object`);
  }
  for (const [key, rule] of Object.entries(schema)) {
    const present = value[key] !== undefined && value[key] !== null;
    if (rule.required && !present) throw new Error(`Missing port: ${key}`);
    if (present && rule.type && portType(value[key]) !== rule.type) {
      throw new Error(`Port ${key} must be ${rule.type}`);
    }
    if (present && Array.isArray(rule.enum) && !rule.enum.includes(value[key])) {
      throw new Error(`Port ${key} is outside its contract`);
    }
  }
}

const RELEASE_HELD = Object.freeze({
  accepted: false,
  executed: false,
  executionAuthorized: false,
  lessonTwo: 'HELD',
  autonomousExecution: 'HELD',
});

const NODULE_DEFS = [
  {
    id: 'nodule.gateway.express',
    inputs: { method: { type: 'string', required: true }, path: { type: 'string', required: true } },
    outputs: { status: { type: 'number', required: true }, body: { type: 'object', required: true } },
    execute(input) {
      return { status: 200, body: { route: `${input.method} ${input.path}`, executed: false, lessonTwo: 'HELD' } };
    },
  },
  {
    id: 'nodule.ui.react-retro',
    inputs: { view: { type: 'string', required: true } },
    outputs: { manifest: { type: 'object', required: true } },
    execute(input) {
      return { manifest: { view: input.view, theme: 'retro', executed: false, lessonTwo: 'HELD' } };
    },
  },
  {
    id: 'nodule.runtime.node',
    inputs: { command: { type: 'string', required: true } },
    outputs: { accepted: { type: 'boolean', required: true }, executed: { type: 'boolean', required: true }, lessonTwo: { type: 'string', required: true } },
    execute() {
      return { ...RELEASE_HELD };
    },
  },
  {
    id: 'nodule.store.mongodb',
    inputs: { entityId: { type: 'string', required: true } },
    outputs: { store: { type: 'string', required: true }, stored: { type: 'boolean', required: true } },
    execute(input) {
      return { store: 'mongodb', entityId: input.entityId, stored: false, lessonTwo: 'HELD' };
    },
  },
  {
    id: 'nodule.store.postgresql',
    inputs: { entityId: { type: 'string', required: true } },
    outputs: { store: { type: 'string', required: true }, stored: { type: 'boolean', required: true } },
    execute(input) {
      return { store: 'postgresql', entityId: input.entityId, stored: false, lessonTwo: 'HELD' };
    },
  },
  {
    id: 'nodule.auth.session',
    inputs: { username: { type: 'string', required: true } },
    outputs: { username: { type: 'string', required: true }, authorized: { type: 'boolean', required: true } },
    execute(input) {
      return { username: input.username, authorized: false, executionAuthorized: false, lessonTwo: 'HELD' };
    },
  },
  {
    id: 'nodule.sync.dual-store',
    inputs: { postgres: { type: 'object', required: true }, mongo: { type: 'object', required: true } },
    outputs: { ok: { type: 'boolean', required: true }, violations: { type: 'array', required: true } },
    execute(input) {
      return evaluateDualStore(input);
    },
  },
  {
    id: 'nodule.agent.sidecar',
    inputs: { capability: { type: 'string', required: true }, payload: { type: 'object', required: true } },
    outputs: { capability: { type: 'string', required: true }, executed: { type: 'boolean', required: true } },
    execute(input, ctx) {
      const blocked = new Set(['lesson-two', 'promote', 'teach', 'execute-tool', 'autonomous']);
      if (blocked.has(input.capability)) {
        throw new Error(`Sidecar capability is held: ${input.capability}`);
      }
      const allowed = new Set([
        'rehydrate', 'introspect-schema', 'health-sweep', 'propose-formula-mutation', 'workspace-scope', 'receipt-turn',
      ]);
      if (!allowed.has(input.capability)) throw new Error(`Unknown sidecar capability: ${input.capability}`);
      if (input.capability === 'workspace-scope') {
        return {
          capability: input.capability,
          executed: false,
          allowed: workspacePathAllowed(input.payload.path),
          lessonTwo: 'HELD',
        };
      }
      if (input.capability === 'propose-formula-mutation') {
        return {
          capability: input.capability,
          executed: false,
          staged: true,
          committed: false,
          autoCommit: false,
          patch: input.payload,
          lessonTwo: 'HELD',
        };
      }
      if (input.capability === 'introspect-schema') {
        const formula = ctx.world?.store?.('GenesisFormula')?.get?.(0);
        return {
          capability: input.capability,
          executed: false,
          rootId: 0,
          formulaId: formula?.id || null,
          lessonTwo: 'HELD',
        };
      }
      if (input.capability === 'health-sweep') {
        return { capability: input.capability, executed: false, lessonTwo: 'HELD', autonomousExecution: 'HELD' };
      }
      if (input.capability === 'rehydrate') {
        return { capability: input.capability, executed: false, source: 'postgresql', lessonTwo: 'HELD' };
      }
      return { capability: input.capability, executed: false, algorithm: 'sha256', lessonTwo: 'HELD' };
    },
  },
  {
    id: 'nodule.export.compiler',
    inputs: { target: { type: 'string', required: true, enum: EXPORT_TARGETS } },
    outputs: { target: { type: 'string', required: true }, artifact: { type: 'object', required: true } },
    execute(input) {
      return {
        target: input.target,
        artifact: {
          schema: 'formula.mern-pg-retro-workplace/export',
          target: input.target,
          stack: MERN_PG_RETRO_FORMULA.stack,
          executed: false,
          lessonTwo: 'HELD',
        },
      };
    },
  },
];

export const NODULE_CATALOG = Object.freeze(Object.fromEntries(NODULE_DEFS.map((def) => [def.id, {
  id: def.id,
  inputs: Object.keys(def.inputs),
  outputs: Object.keys(def.outputs),
}])));

function noduleOrigin(base, noduleId) {
  if (!base) return undefined;
  if (!isHex(base, 32)) throw new Error('Chain origin must be 32 hex characters');
  return digest({ base, noduleId }).slice(0, 32);
}

export function createNodule(def, { origin } = {}) {
  assertHold(HOLD_POLICY);
  let phase = 'created';
  let ctx = null;
  const receipts = [];
  const chain = new ReceiptChain({ origin: noduleOrigin(origin, def.id) });

  function emit(phaseName, input, output, status) {
    const payload = {
      noduleId: def.id,
      phase: phaseName,
      input: input ?? null,
      output: output ?? null,
      policy: {
        lessonTwo: HOLD_POLICY.lessonTwo,
        executionAuthorized: HOLD_POLICY.executionAuthorized,
        autonomousExecution: HOLD_POLICY.autonomousExecution,
      },
    };
    const kinds = {
      init: 'nodule.init',
      execute: 'nodule.execute',
      health: 'nodule.health',
      mutateFormula: 'nodule.mutate-formula',
      teardown: 'nodule.teardown',
    };
    const entry = chain.append({
      kind: kinds[phaseName],
      status,
      body: payload,
    });
    const receipt = {
      algorithm: 'sha256',
      digest: digest(payload),
      phase: phaseName,
      noduleId: def.id,
      chain: entry.seal,
      status: entry.row.status,
      lessonTwo: 'HELD',
      executionAuthorized: false,
    };
    receipts.push(receipt);
    return receipt;
  }

  return {
    id: def.id,
    ports: { inputs: structuredClone(def.inputs), outputs: structuredClone(def.outputs) },
    get phase() { return phase; },
    get receipts() { return receipts.slice(); },
    get chain() { return chain; },
    init(nextCtx = {}) {
      if (phase !== 'created') throw new Error(`Nodule ${def.id} cannot init from ${phase}`);
      ctx = nextCtx;
      phase = 'ready';
      return emit('init', null, { ready: true, lessonTwo: 'HELD' }, 'recorded');
    },
    execute(input) {
      if (phase !== 'ready' && phase !== 'executed') {
        throw new Error(`Nodule ${def.id} cannot execute from ${phase}`);
      }
      assertHold(HOLD_POLICY);
      validatePorts(def.inputs, input, `${def.id} input`);
      const output = def.execute(input, ctx || {});
      validatePorts(def.outputs, output, `${def.id} output`);
      if (output && output.executionAuthorized === true) {
        throw new Error('Nodule output cannot authorize execution');
      }
      phase = 'executed';
      const receipt = emit('execute', input, output, 'held');
      return { output, receipt };
    },
    health() {
      const result = {
        ok: phase === 'ready' || phase === 'executed',
        phase,
        id: def.id,
        lessonTwo: 'HELD',
        executionAuthorized: false,
        autonomousExecution: 'HELD',
        teachingAuthority: false,
        promotion: false,
        executed: false,
        mode: 'research-replay',
      };
      return { ...result, receipt: emit('health', null, result, 'recorded') };
    },
    mutateFormula(patch) {
      if (phase === 'created' || phase === 'torn-down') {
        throw new Error(`Nodule ${def.id} cannot mutate a formula from ${phase}`);
      }
      if (patch && Object.prototype.hasOwnProperty.call(patch, 'policy')) {
        throw new Error('GenesisFormula field cannot be mutated: policy');
      }
      if (typeof ctx?.world?.mutateFormula !== 'function') {
        throw new Error(`Nodule ${def.id} is not bound to a world`);
      }
      const formula = ctx.world.mutateFormula(patch);
      const receipt = emit('mutateFormula', patch, { version: formula?.formula?.version ?? null, lessonTwo: 'HELD' }, 'recorded');
      return { formula, receipt };
    },
    teardown() {
      if (phase === 'torn-down') throw new Error(`Nodule ${def.id} is already torn down`);
      if (phase === 'created') throw new Error(`Nodule ${def.id} cannot tear down before init`);
      phase = 'torn-down';
      return emit('teardown', null, { tornDown: true, lessonTwo: 'HELD' }, 'recorded');
    },
  };
}

export function createRetroWorkplaceNodules(opts) {
  return NODULE_DEFS.map((def) => createNodule(def, opts));
}
