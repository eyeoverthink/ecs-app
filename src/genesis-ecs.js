// @eyeoverthink/ecs-app — Genesis-rooted recursive ECS.
// Entity 0 is the world root. Nested worlds use the same query, system,
// and serialization mechanics. Preview delay never commits by itself.

import crypto from 'node:crypto';
import {
  HOLD_POLICY,
  MERN_PG_RETRO_FORMULA,
  NODULE_CATALOG,
  NODULE_IDS,
  ReceiptChain,
  assertHold,
  canonicalize,
  canonical,
  digest,
} from './nodule-contract.js';

export const WORLD_ROOT_ID = 0;

export const COMPONENT_TYPES = Object.freeze([
  'GenesisFormula',
  'WorldMetadata',
  'ArchetypeTable',
  'SystemTag',
  'NestedWorld',
  'NoduleBinding',
]);

const ROOT_COMPONENTS = Object.freeze([
  'GenesisFormula',
  'WorldMetadata',
  'ArchetypeTable',
  'SystemTag',
]);

const FORMULA_LOCK = Object.freeze(['id', 'stack', 'policy', 'nodules', 'dualStore', 'exportTargets', 'lineage']);
const MAX_RESTORE_DEPTH = 32;
const MAX_RESTORE_CHILDREN = 1000;

function normalizeSpawnCeiling(ceiling) {
  if (ceiling == null) return null;
  if (!Number.isInteger(ceiling.maxDepth) || ceiling.maxDepth < 0 || !Number.isInteger(ceiling.maxChildren) || ceiling.maxChildren < 0) {
    throw new Error('Spawn ceiling must record non-negative integer limits');
  }
  return { maxDepth: ceiling.maxDepth, maxChildren: ceiling.maxChildren };
}

function assertSnapshotBounds(snapshot, depth, seen) {
  if (!snapshot || typeof snapshot !== 'object' || Array.isArray(snapshot)) {
    throw new Error('Unknown genesis snapshot');
  }
  if (seen.has(snapshot)) throw new Error('Snapshot cycle rejected');
  if (depth > MAX_RESTORE_DEPTH) throw new Error('Snapshot nesting exceeds the restore bound');
  seen.add(snapshot);
  const nested = snapshot.components?.NestedWorld || [];
  if (!Array.isArray(nested) || nested.length > MAX_RESTORE_CHILDREN) throw new Error('Snapshot exceeds the restore bound');
  for (const row of nested) assertSnapshotBounds(row?.data?.world, depth + 1, seen);
}

export class ComponentStore {
  constructor(type) {
    this.type = type;
    this._byEntity = new Map();
  }

  assign(entityId, data) {
    if (!Number.isInteger(entityId) || entityId < 0) {
      throw new Error('EntityId must be a non-negative integer');
    }
    this._byEntity.set(entityId, data);
    return data;
  }

  set(entityId, data) {
    if (this.type === 'NestedWorld') {
      throw new Error('NestedWorld admission is only available through commitPreview');
    }
    if (this.type === 'ArchetypeTable') {
      throw new Error('ArchetypeTable is derived for Entity 0');
    }
    return this.assign(entityId, data);
  }

  get(entityId) {
    return this._byEntity.get(entityId);
  }

  has(entityId) {
    return this._byEntity.has(entityId);
  }

  delete(entityId) {
    return this._byEntity.delete(entityId);
  }

  entries() {
    return this._byEntity.entries();
  }

  get size() {
    return this._byEntity.size;
  }
}

export function normalizeFormula(input = MERN_PG_RETRO_FORMULA) {
  const formula = structuredClone(input);
  if (!formula.policy) formula.policy = structuredClone(HOLD_POLICY);
  assertHold(formula.policy);
  if (typeof formula.id !== 'string' || !formula.id.trim()) throw new Error('GenesisFormula requires an id');
  if (typeof formula.version !== 'string' || !formula.version.trim()) throw new Error('GenesisFormula requires a version');
  if (typeof formula.stack !== 'string' || !formula.stack.trim()) throw new Error('GenesisFormula requires a stack');
  if (!Array.isArray(formula.nodules) || formula.nodules.length === 0) {
    throw new Error('GenesisFormula requires nodules');
  }
  const seenNodules = new Set();
  for (const noduleId of formula.nodules) {
    if (typeof noduleId !== 'string' || !NODULE_IDS.includes(noduleId)) {
      throw new Error(`Unrecognized nodule: ${noduleId}`);
    }
    if (seenNodules.has(noduleId)) throw new Error(`Duplicate nodule: ${noduleId}`);
    seenNodules.add(noduleId);
  }
  const rules = formula.spawnRules || {};
  if (!Number.isInteger(rules.maxDepth) || rules.maxDepth < 0 || rules.maxDepth > MAX_RESTORE_DEPTH) {
    throw new Error('spawnRules.maxDepth must be a non-negative integer within the restore bound');
  }
  if (!Number.isInteger(rules.maxChildren) || rules.maxChildren < 0 || rules.maxChildren > MAX_RESTORE_CHILDREN) {
    throw new Error('spawnRules.maxChildren must be a non-negative integer within the restore bound');
  }
  formula.spawnRules = {
    maxDepth: rules.maxDepth,
    maxChildren: rules.maxChildren,
    autoMaterializeNodules: rules.autoMaterializeNodules !== false,
  };
  return formula;
}

export function applyFormulaMutation(formula, mutation = {}) {
  if (mutation === null || typeof mutation !== 'object' || Array.isArray(mutation)) {
    throw new Error('GenesisFormula mutation must be an object');
  }
  for (const key of FORMULA_LOCK) {
    if (Object.prototype.hasOwnProperty.call(mutation, key)) {
      throw new Error(`GenesisFormula field cannot be mutated: ${key}`);
    }
  }
  const next = normalizeFormula(formula);
  if (mutation.version != null) next.version = String(mutation.version);
  if (mutation.title != null) next.title = String(mutation.title);
  if (mutation.spawnRules) {
    if (typeof mutation.spawnRules !== 'object' || Array.isArray(mutation.spawnRules)) {
      throw new Error('spawnRules mutation must be an object');
    }
    next.spawnRules = { ...next.spawnRules, ...mutation.spawnRules };
  }
  if (mutation.parameters != null) {
    if (
      mutation.parameters === null
      || typeof mutation.parameters !== 'object'
      || Array.isArray(mutation.parameters)
      || (Object.getPrototypeOf(mutation.parameters) !== Object.prototype && Object.getPrototypeOf(mutation.parameters) !== null)
    ) {
      throw new Error('parameters mutation must be a plain object');
    }
    next.parameters = { ...(next.parameters || {}), ...mutation.parameters };
  }
  return normalizeFormula(next);
}

function createSelfInspectionSystem() {
  return {
    name: 'self-inspection',
    reads: ROOT_COMPONENTS,
    run(world, entities) {
      let root = null;
      for (const entity of entities) {
        if (entity.id === WORLD_ROOT_ID) root = entity;
      }
      if (!root) throw new Error('Self-inspection failed: Entity 0 not visible to ECS iterator');
      const formula = root.components.GenesisFormula;
      if (formula.spawnRules.autoMaterializeNodules) world.materializeNodules(formula);
      const report = world.verifyInvariants();
      world.lastInspection = report;
      if (!report.ok) {
        const failed = report.checks.filter((check) => !check.ok).map((check) => check.name);
        throw new Error(`Self-inspection failed invariants: ${failed.join(', ')}`);
      }
      return report;
    },
  };
}

export class RecursiveWorld {
  constructor({
    formula = MERN_PG_RETRO_FORMULA,
    name = 'mern-pg-retro-workplace',
    depth = 0,
    parentEntityId = null,
    origin,
    restore = null,
    restoreDepth = 0,
    spawnCeiling = null,
  } = {}) {
    this.depth = depth;
    this.parentEntityId = parentEntityId;
    this.spawnCeiling = normalizeSpawnCeiling(spawnCeiling);
    this.stores = new Map(COMPONENT_TYPES.map((type) => [type, new ComponentStore(type)]));
    this.entities = new Map();
    this.nextId = 1;
    this.systems = [];
    this.previews = new Map();
    this.lastInspection = null;
    this.chain = new ReceiptChain({ origin });
    if (restore) {
      this._restore(restore, restoreDepth);
      return;
    }
    this._bootstrap(normalizeFormula(formula), name);
  }

  _raw(type) {
    if (!this.stores.has(type)) throw new Error(`Unknown component store: ${type}`);
    return this.stores.get(type);
  }

  _componentView(type, data) {
    if (type !== 'NestedWorld' || data == null) return data;
    return Object.freeze({ rootId: data.rootId, world: data.world });
  }

  store(type) {
    const raw = this._raw(type);
    const world = this;
    return {
      type,
      get size() { return raw.size; },
      get: (entityId) => this._componentView(type, raw.get(entityId)),
      has: (entityId) => raw.has(entityId),
      entries: function* entries() {
        for (const [entityId, data] of raw.entries()) yield [entityId, world._componentView(type, data)];
      },
      set: (entityId, data) => this.setComponent(entityId, type, data),
      delete: (entityId) => this._deleteComponent(entityId, type),
    };
  }

  _formula() {
    const formula = this.store('GenesisFormula').get(WORLD_ROOT_ID);
    if (!formula) throw new Error('Entity 0 is missing GenesisFormula');
    return formula;
  }

  _bootstrap(formula, name) {
    this.entities.set(WORLD_ROOT_ID, { id: WORLD_ROOT_ID, kind: 'world-root', alive: true });
    this._raw('GenesisFormula').set(WORLD_ROOT_ID, formula);
    this._raw('WorldMetadata').set(WORLD_ROOT_ID, {
      name,
      stack: formula.stack,
      formulaId: formula.id,
      depth: this.depth,
      rootId: WORLD_ROOT_ID,
      parentEntityId: this.parentEntityId,
      createdAt: new Date().toISOString(),
    });
    this._raw('SystemTag').set(WORLD_ROOT_ID, {
      role: 'world-root',
      tags: ['self-inspect', 'genesis'],
      lessonTwo: 'HELD',
    });
    this._rebuildArchetypes();
    this.chain.append({
      kind: 'genesis.formula.bootstrap',
      status: 'recorded',
      body: {
        formula: this._formulaIdentity(formula),
        lessonTwo: 'HELD',
        executionAuthorized: false,
      },
    });
    this._assertWithinCeiling(formula.spawnRules);
    this.registerSystem(createSelfInspectionSystem());
    this.tick();
  }

  _assertWithinCeiling(rules) {
    if (!this.spawnCeiling) return;
    if (rules.maxDepth > this.spawnCeiling.maxDepth || rules.maxChildren > this.spawnCeiling.maxChildren) {
      throw new Error('Formula exceeds the inherited spawn ceiling');
    }
  }

  _childCeiling() {
    const rules = this._formula().spawnRules;
    const ceiling = { maxDepth: rules.maxDepth, maxChildren: rules.maxChildren };
    if (this.spawnCeiling) {
      ceiling.maxDepth = Math.min(ceiling.maxDepth, this.spawnCeiling.maxDepth);
      ceiling.maxChildren = Math.min(ceiling.maxChildren, this.spawnCeiling.maxChildren);
    }
    return ceiling;
  }

  _alloc(kind) {
    const id = this.nextId;
    this.nextId += 1;
    this.entities.set(id, { id, kind, alive: true });
    return id;
  }

  despawn(entityId) {
    if (entityId === WORLD_ROOT_ID) {
      throw new Error('Entity 0 is the world root and cannot be removed');
    }
    if (!this.entities.has(entityId)) throw new Error(`Unknown entity: ${entityId}`);
    for (const store of this.stores.values()) store.delete(entityId);
    this.entities.delete(entityId);
    for (const [previewId, staged] of this.previews) {
      if (staged.entityId === entityId) this.previews.delete(previewId);
    }
    this._rebuildArchetypes();
  }

  setComponent(entityId, type, data) {
    if (!this.entities.has(entityId)) throw new Error(`Unknown entity: ${entityId}`);
    if (type === 'NestedWorld') {
      throw new Error('NestedWorld admission is only available through commitPreview');
    }
    if (type === 'ArchetypeTable') throw new Error('ArchetypeTable is derived for Entity 0');
    if (type === 'GenesisFormula') {
      if (entityId !== WORLD_ROOT_ID) throw new Error('GenesisFormula belongs to Entity 0');
      const next = normalizeFormula(data);
      const current = this._raw('GenesisFormula').get(WORLD_ROOT_ID);
      if (current) {
        for (const key of FORMULA_LOCK) {
          if (canonical(current[key] ?? null) !== canonical(next[key] ?? null)) {
            throw new Error(`GenesisFormula field cannot be replaced: ${key}`);
          }
        }
        if (canonical(current) !== canonical(next)) {
          throw new Error('GenesisFormula changes require mutateFormula');
        }
      }
      this._raw(type).set(entityId, next);
      this._rebuildArchetypes();
      return next;
    }
    const stored = this._validateComponent(type, data);
    this._raw(type).set(entityId, stored);
    this._rebuildArchetypes();
    return stored;
  }

  _deleteComponent(entityId, type) {
    if (type === 'NestedWorld' || type === 'GenesisFormula' || type === 'ArchetypeTable') {
      throw new Error(`${type} cannot be removed through the component store`);
    }
    if (!this.entities.has(entityId)) throw new Error(`Unknown entity: ${entityId}`);
    const removed = this._raw(type).delete(entityId);
    this._rebuildArchetypes();
    return removed;
  }

  _containsWorld(candidate, target, seen = new Set()) {
    if (!(candidate instanceof RecursiveWorld)) return false;
    if (candidate === target) return true;
    if (seen.has(candidate)) return false;
    seen.add(candidate);
    for (const [, nested] of candidate.store('NestedWorld').entries()) {
      if (this._containsWorld(nested?.world, target, seen)) return true;
    }
    return false;
  }

  _validateComponent(type, data) {
    if (data === null || typeof data !== 'object' || Array.isArray(data)) {
      throw new Error(`${type} component must be an object`);
    }
    if (type === 'GenesisFormula') return normalizeFormula(data);
    if (type === 'WorldMetadata') {
      if (data.rootId !== WORLD_ROOT_ID) throw new Error('WorldMetadata.rootId must be 0');
      return data;
    }
    if (type === 'NestedWorld') {
      if (data.rootId !== WORLD_ROOT_ID) throw new Error('NestedWorld.rootId must be 0');
      if (!(data.world instanceof RecursiveWorld)) throw new Error('NestedWorld.world must be a RecursiveWorld');
      if (data.world.store('WorldMetadata').get(WORLD_ROOT_ID)?.rootId !== WORLD_ROOT_ID) {
        throw new Error('Nested world root must be Entity 0');
      }
      if (data.world === this || this._containsWorld(data.world, this)) {
        throw new Error('NestedWorld cycle rejected');
      }
      return { rootId: WORLD_ROOT_ID, world: data.world };
    }
    return data;
  }

  _rebuildArchetypes() {
    const groups = new Map();
    for (const id of this.entities.keys()) {
      const names = COMPONENT_TYPES.filter((type) => {
        if (type === 'ArchetypeTable') return id === WORLD_ROOT_ID;
        return this.store(type).has(id);
      }).sort();
      const signature = names.join('+');
      if (!groups.has(signature)) groups.set(signature, []);
      groups.get(signature).push(id);
    }
    const archetypes = [...groups.entries()]
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([signature, entityIds]) => ({ signature, entityIds: [...entityIds] }));
    this._raw('ArchetypeTable').assign(WORLD_ROOT_ID, { archetypes });
  }

  *query(types) {
    if (!Array.isArray(types) || types.length === 0) throw new Error('query requires component types');
    const [first, ...rest] = types;
    for (const [id] of this.store(first).entries()) {
      if (!this.entities.has(id)) continue;
      if (rest.every((type) => this.store(type).has(id))) {
        const components = {};
        for (const type of types) components[type] = this.store(type).get(id);
        yield { id, components };
      }
    }
  }

  registerSystem(system) {
    if (!system || typeof system.run !== 'function' || !Array.isArray(system.reads)) {
      throw new Error('A system needs reads and run');
    }
    this.systems.push(system);
    return system;
  }

  tick() {
    const reports = [];
    for (const system of this.systems) {
      reports.push(system.run(this, this.query(system.reads)));
    }
    return reports;
  }

  materializeNodules(formula = this._formula()) {
    const present = new Set();
    for (const entity of this.query(['NoduleBinding'])) {
      present.add(entity.components.NoduleBinding.noduleId);
    }
    for (const noduleId of formula.nodules) {
      if (!NODULE_CATALOG[noduleId]) throw new Error(`Unrecognized nodule: ${noduleId}`);
      if (present.has(noduleId)) continue;
      present.add(noduleId);
      const id = this._alloc('nodule');
      const catalog = NODULE_CATALOG[noduleId] || { inputs: [], outputs: [] };
      this.setComponent(id, 'SystemTag', { role: 'nodule', noduleId, tags: ['callable'], lessonTwo: 'HELD' });
      this.setComponent(id, 'NoduleBinding', {
        noduleId,
        formulaId: formula.id,
        callable: true,
        ports: { inputs: [...catalog.inputs], outputs: [...catalog.outputs] },
      });
    }
  }

  mutateFormula(patch) {
    const current = this._formula();
    const next = applyFormulaMutation(current, patch);
    this._assertWithinCeiling(next.spawnRules);
    const receipt = this.chain.append({
      kind: 'genesis.formula.mutate',
      status: 'recorded',
      body: {
        from: this._formulaIdentity(current),
        to: this._formulaIdentity(next),
        lessonTwo: 'HELD',
        executionAuthorized: false,
      },
    });
    this._raw('GenesisFormula').set(WORLD_ROOT_ID, next);
    this._rebuildArchetypes();
    if (next.spawnRules.autoMaterializeNodules) this.materializeNodules(next);
    return { formula: next, receipt };
  }

  undoFormulaMutation(priorFormula) {
    const mutation = this.chain.latestFormulaMutation();
    if (!mutation || mutation.from?.digest !== digest(priorFormula)) {
      throw new Error('Prior formula does not match the last mutation receipt');
    }
    const current = this._formula();
    if (digest(current) !== mutation.to?.digest) {
      throw new Error('Live formula does not match the last mutation receipt');
    }
    this.chain.append({
      kind: 'genesis.formula.mutate',
      status: 'recorded',
      body: {
        from: this._formulaIdentity(current),
        to: this._formulaIdentity(priorFormula),
        rollback: true,
        lessonTwo: 'HELD',
        executionAuthorized: false,
      },
    });
    this._raw('GenesisFormula').set(WORLD_ROOT_ID, priorFormula);
    this._rebuildArchetypes();
  }

  _formulaIdentity(formula) {
    return {
      id: formula.id,
      version: formula.version,
      title: formula.title ?? null,
      spawnRules: formula.spawnRules,
      parameters: formula.parameters ?? null,
      digest: digest(formula),
    };
  }

  spawnMirrorWorkspace(opts = {}) {
    if (opts.autoCommit === true || opts.commit === true || opts.delayMs != null) {
      throw new Error('Preview delay cannot auto-commit or schedule a commit');
    }
    const previewId = crypto.randomUUID();
    const proposedMutation = this._mutationPatch(opts.mutation || {});
    const staged = {
      previewId,
      name: typeof opts.name === 'string' && opts.name.trim() ? opts.name.trim() : `mirror-${previewId.slice(0, 8)}`,
      proposedMutation,
      status: 'preview',
      autoCommit: false,
      committed: false,
      operator: null,
      elapsedMs: 0,
      triggered: false,
      entityId: null,
    };
    this.chain.append({
      kind: 'preview.stage',
      status: 'held',
      body: { previewId, autoCommit: false, committed: false, lessonTwo: 'HELD' },
    });
    this.previews.set(previewId, staged);
    return this._previewView(staged);
  }

  _preview(previewId) {
    const staged = this.previews.get(previewId);
    if (!staged) throw new Error(`Unknown preview: ${previewId}`);
    return staged;
  }

  _previewView(staged) {
    return {
      previewId: staged.previewId,
      name: staged.name,
      status: staged.status,
      autoCommit: false,
      committed: staged.committed === true,
      triggered: false,
      elapsedMs: staged.elapsedMs,
      operator: staged.operator,
      entityId: staged.entityId,
      proposedMutation: structuredClone(staged.proposedMutation),
    };
  }

  _mutationPatch(mutation = {}, base = {}) {
    const next = { ...base, ...mutation };
    if (mutation.spawnRules || base.spawnRules) {
      next.spawnRules = { ...(base.spawnRules || {}), ...(mutation.spawnRules || {}) };
    }
    if (next.version != null) next.version = String(next.version);
    const patch = canonicalize(next);
    const proposed = applyFormulaMutation(this._formula(), patch);
    const hostRules = this._formula().spawnRules;
    if (proposed.spawnRules.maxDepth > hostRules.maxDepth || proposed.spawnRules.maxChildren > hostRules.maxChildren) {
      throw new Error('Preview cannot loosen child spawn limits above the host');
    }
    return patch;
  }

  editPreview(previewId, mutation = {}) {
    const staged = this._preview(previewId);
    if (staged.committed) throw new Error('Committed preview can no longer be edited');
    staged.proposedMutation = this._mutationPatch(mutation);
    staged.status = 'preview';
    staged.autoCommit = false;
    staged.committed = false;
    staged.triggered = false;
    return this._previewView(staged);
  }

  elapsePreviewDelay(previewId, ms = 0) {
    const staged = this._preview(previewId);
    if (staged.committed) return this._previewView(staged);
    const elapsed = Number(ms);
    if (!Number.isFinite(elapsed) || elapsed < 0) throw new Error('Preview delay must be a non-negative duration');
    staged.elapsedMs += elapsed;
    staged.status = 'preview';
    staged.autoCommit = false;
    staged.committed = false;
    staged.triggered = false;
    return this._previewView(staged);
  }

  replayPreview(previewId) {
    const staged = this._preview(previewId);
    if (staged.committed) throw new Error('Replay is for a preview that has not been committed');
    const consequence = this._consequence(staged);
    this.chain.append({
      kind: 'preview.replay',
      status: 'held',
      body: {
        previewId,
        wouldCommit: consequence.wouldCommit,
        reason: consequence.reason,
        autoCommit: false,
        committed: false,
        lessonTwo: 'HELD',
      },
    });
    return {
      ...this._previewView(staged),
      wouldCommit: consequence.wouldCommit,
      reason: consequence.reason,
      snapshot: consequence.snapshot,
      hostUnchanged: true,
      executed: false,
    };
  }

  _consequence(staged) {
    const formula = applyFormulaMutation(this._formula(), staged.proposedMutation);
    const rules = this._formula().spawnRules;
    if (formula.spawnRules.maxDepth > rules.maxDepth || formula.spawnRules.maxChildren > rules.maxChildren) {
      return { wouldCommit: false, reason: 'spawn-limits', snapshot: null };
    }
    if (this.depth + 1 > rules.maxDepth) {
      return { wouldCommit: false, reason: 'max-depth', snapshot: null };
    }
    const children = [...this.query(['NestedWorld'])].length;
    if (children >= rules.maxChildren) {
      return { wouldCommit: false, reason: 'max-children', snapshot: null };
    }
    const ephemeral = new RecursiveWorld({
      formula,
      name: staged.name,
      depth: this.depth + 1,
      parentEntityId: null,
      spawnCeiling: this._childCeiling(),
    });
    return { wouldCommit: true, reason: null, snapshot: ephemeral.inspect() };
  }

  commitPreview(previewId, { operator } = {}) {
    const staged = this._preview(previewId);
    if (staged.autoCommit) throw new Error('Preview delay cannot auto-commit');
    if (staged.committed) throw new Error('Preview is already committed');
    if (typeof operator !== 'string' || !operator.trim()) {
      throw new Error('Explicit operator commit is required');
    }
    const consequence = this._consequence(staged);
    if (!consequence.wouldCommit) {
      if (consequence.reason === 'spawn-limits') {
        throw new Error('Preview cannot loosen child spawn limits above the host');
      }
      throw new Error(`Recursive spawn bound exceeded: ${consequence.reason}`);
    }
    const formula = applyFormulaMutation(this._formula(), staged.proposedMutation);
    const entityId = this._alloc('mirror-workspace');
    let child;
    try {
      child = new RecursiveWorld({
        formula,
        name: staged.name,
        depth: this.depth + 1,
        parentEntityId: entityId,
        spawnCeiling: this._childCeiling(),
      });
      this.setComponent(entityId, 'SystemTag', { role: 'mirror-workspace', tags: ['nested'], lessonTwo: 'HELD' });
      const nested = this._validateComponent('NestedWorld', { rootId: WORLD_ROOT_ID, world: child });
      this._raw('NestedWorld').assign(entityId, nested);
      this._rebuildArchetypes();
      this.chain.append({
        kind: 'preview.commit',
        status: 'recorded',
        body: {
          previewId,
          entityId,
          operator: operator.trim(),
          formula: this._formulaIdentity(formula),
          autoCommit: false,
          executionAuthorized: false,
          lessonTwo: 'HELD',
        },
      });
    } catch (err) {
      this._raw('NestedWorld').delete(entityId);
      this._raw('SystemTag').delete(entityId);
      this.entities.delete(entityId);
      this.nextId = entityId;
      staged.status = 'preview';
      staged.committed = false;
      staged.operator = null;
      staged.entityId = null;
      staged.autoCommit = false;
      staged.triggered = false;
      this._rebuildArchetypes();
      throw err;
    }
    staged.status = 'committed';
    staged.committed = true;
    staged.operator = operator.trim();
    staged.entityId = entityId;
    staged.triggered = false;
    staged.autoCommit = false;
    return { ...this._previewView(staged), world: child };
  }

  verifyInvariants() {
    const checks = [];
    const push = (name, ok, detail) => checks.push({ name, ok, detail });
    const formula = this.store('GenesisFormula').get(WORLD_ROOT_ID);
    const metadata = this.store('WorldMetadata').get(WORLD_ROOT_ID);
    const archetypes = this.store('ArchetypeTable').get(WORLD_ROOT_ID);
    const tag = this.store('SystemTag').get(WORLD_ROOT_ID);
    push('entity-0-present', this.entities.has(WORLD_ROOT_ID), WORLD_ROOT_ID);
    push('entity-0-genesis-formula', Boolean(formula?.id), formula?.id || null);
    push('entity-0-world-metadata', metadata?.rootId === WORLD_ROOT_ID && metadata?.depth === this.depth, metadata?.rootId);
    push('entity-0-archetype-table', Array.isArray(archetypes?.archetypes), archetypes?.archetypes?.length || 0);
    push('entity-0-system-tag', tag?.role === 'world-root', tag?.role || null);
    let holdOk = false;
    try {
      assertHold(formula?.policy);
      holdOk = formula?.policy?.lessonTwo === 'HELD' && formula?.policy?.autonomousExecution === 'HELD';
    } catch {
      holdOk = false;
    }
    push('lesson-two-held', holdOk, formula?.policy?.lessonTwo || null);
    push(
      'depth-recorded',
      Number.isInteger(this.depth) && this.depth >= 0 && Number.isInteger(formula?.spawnRules?.maxDepth),
      this.depth,
    );
    const maxEntityId = this.entities.size === 0 ? -1 : Math.max(...this.entities.keys());
    push('allocator-ahead', Number.isInteger(this.nextId) && this.nextId > maxEntityId, this.nextId);
    const ceilingOk = !this.spawnCeiling
      || (
        formula.spawnRules.maxDepth <= this.spawnCeiling.maxDepth
        && formula.spawnRules.maxChildren <= this.spawnCeiling.maxChildren
      );
    push('spawn-ceiling', ceilingOk, this.spawnCeiling);
    const boundDigest = this.chain.boundFormulaDigest();
    push('formula-receipt-binding', Boolean(formula) && boundDigest === digest(formula), boundDigest);

    const live = new Map();
    for (const id of this.entities.keys()) {
      const names = COMPONENT_TYPES.filter((type) => {
        if (type === 'ArchetypeTable') return id === WORLD_ROOT_ID;
        return this.store(type).has(id);
      }).sort();
      const signature = names.join('+');
      if (!live.has(signature)) live.set(signature, []);
      live.get(signature).push(id);
    }
    let archetypeOk = Array.isArray(archetypes?.archetypes);
    if (archetypeOk) {
      const recorded = new Map(archetypes.archetypes.map((row) => [row.signature, row.entityIds]));
      archetypeOk = recorded.size === live.size && [...live.entries()].every(([signature, ids]) => {
        const got = recorded.get(signature);
        return Array.isArray(got) && got.length === ids.length && got.every((id, index) => id === ids[index]);
      });
    }
    push('archetype-matches-live', archetypeOk, live.size);

    let nestedOk = true;
    const nestedDetails = [];
    for (const entity of this.query(['NestedWorld'])) {
      const nested = entity.components.NestedWorld;
      const cap = this._childCeiling();
      const childCeiling = nested.world?.spawnCeiling;
      const childOk = nested.rootId === WORLD_ROOT_ID
        && nested.world instanceof RecursiveWorld
        && nested.world.depth === this.depth + 1
        && nested.world.parentEntityId === entity.id
        && childCeiling
        && childCeiling.maxDepth <= cap.maxDepth
        && childCeiling.maxChildren <= cap.maxChildren
        && nested.world.verifyInvariants().ok;
      if (!childOk) nestedOk = false;
      nestedDetails.push(entity.id);
    }
    push('nested-worlds-root-id', nestedOk, nestedDetails);

    const bound = new Set(formula?.nodules || []);
    const seen = new Set();
    let bindings = 0;
    for (const entity of this.query(['NoduleBinding'])) {
      bindings += 1;
      seen.add(entity.components.NoduleBinding.noduleId);
    }
    const nodulesOk = formula?.spawnRules?.autoMaterializeNodules !== true
      || (bindings === bound.size && seen.size === bound.size && [...bound].every((id) => seen.has(id)));
    push('nodules-materialized', nodulesOk, seen.size);

    let previewOk = true;
    for (const staged of this.previews.values()) {
      if (staged.autoCommit !== false || staged.triggered !== false) previewOk = false;
      if (staged.committed && (typeof staged.operator !== 'string' || !staged.operator.trim() || !this.entities.has(staged.entityId))) {
        previewOk = false;
      }
    }
    push('preview-delay-not-auto-commit', previewOk, this.previews.size);

    return { ok: checks.every((check) => check.ok), checks };
  }

  inspect() {
    const components = {};
    for (const type of ROOT_COMPONENTS) components[type] = structuredClone(this.store(type).get(WORLD_ROOT_ID));
    const nested = [];
    for (const entity of this.query(['NestedWorld'])) {
      nested.push({
        hostEntityId: entity.id,
        rootId: entity.components.NestedWorld.rootId,
        snapshot: entity.components.NestedWorld.world.inspect(),
      });
    }
    const entities = [...this.entities.keys()].map((id) => ({
      id,
      components: COMPONENT_TYPES.filter((type) => this.store(type).has(id)),
    }));
    return {
      schema: 'GENESIS-ECS/1',
      rootId: WORLD_ROOT_ID,
      depth: this.depth,
      policy: {
        lessonTwo: 'HELD',
        autonomousExecution: 'HELD',
        executionAuthorized: false,
      },
      root: { id: WORLD_ROOT_ID, ...components },
      invariants: this.verifyInvariants(),
      entities,
      nested,
      previews: [...this.previews.values()].filter((staged) => !staged.committed).map((staged) => this._previewView(staged)),
    };
  }

  serialize() {
    const components = {};
    for (const type of COMPONENT_TYPES) {
      components[type] = [];
      for (const [entityId, data] of this.store(type).entries()) {
        if (type === 'NestedWorld') {
          components[type].push({
            entityId,
            data: { rootId: data.rootId, world: data.world.serialize() },
          });
        } else if (type === 'ArchetypeTable') {
          continue;
        } else {
          components[type].push({ entityId, data });
        }
      }
    }
    return structuredClone({
      schema: 'GENESIS-ECS/1',
      depth: this.depth,
      nextId: this.nextId,
      parentEntityId: this.parentEntityId,
      entities: [...this.entities.values()].map((entity) => ({ id: entity.id, kind: entity.kind })),
      components,
      previews: [...this.previews.values()].filter((staged) => !staged.committed).map((staged) => ({
        previewId: staged.previewId,
        name: staged.name,
        proposedMutation: staged.proposedMutation,
        elapsedMs: staged.elapsedMs,
        autoCommit: false,
        committed: false,
      })),
      receiptChain: this.chain.toSnapshot(),
      spawnCeiling: this.spawnCeiling,
      policy: { lessonTwo: 'HELD', executionAuthorized: false, autonomousExecution: 'HELD' },
    });
  }

  _restore(data, depth = 0) {
    assertSnapshotBounds(data, depth, new Set());
    const snapshot = structuredClone(data);
    if (snapshot?.schema !== 'GENESIS-ECS/1') throw new Error('Unknown genesis snapshot');
    this.chain = ReceiptChain.fromSnapshot(snapshot.receiptChain);
    this.spawnCeiling = normalizeSpawnCeiling(snapshot.spawnCeiling);
    this.depth = snapshot.depth;
    this.parentEntityId = snapshot.parentEntityId ?? null;
    const ids = new Set();
    let maxId = -1;
    for (const entity of snapshot.entities || []) {
      if (!Number.isInteger(entity?.id) || entity.id < 0) {
        throw new Error('Restored entity id must be a non-negative integer');
      }
      if (ids.has(entity.id)) throw new Error(`Restored entity id is duplicated: ${entity.id}`);
      ids.add(entity.id);
      if (entity.id > maxId) maxId = entity.id;
      this.entities.set(entity.id, { id: entity.id, kind: entity.kind, alive: true });
    }
    if (!Number.isInteger(snapshot.nextId) || snapshot.nextId <= maxId) {
      throw new Error('Restored nextId must be greater than every entity id');
    }
    this.nextId = snapshot.nextId;
    const ownEntity = (entityId) => {
      if (!this.entities.has(entityId)) {
        throw new Error(`Restored component row names an absent entity: ${entityId}`);
      }
    };
    const formulaRows = snapshot.components?.GenesisFormula || [];
    if (formulaRows.length !== 1 || formulaRows[0].entityId !== WORLD_ROOT_ID) {
      throw new Error('Entity 0 must have exactly one GenesisFormula');
    }
    const rootFormula = formulaRows[0];
    ownEntity(WORLD_ROOT_ID);
    rootFormula.data = normalizeFormula(rootFormula.data);
    if (this.chain.boundFormulaDigest() !== digest(rootFormula.data)) {
      throw new Error('Restored formula is not bound to its receipt chain');
    }
    if (this.depth > 0 && !this.spawnCeiling) throw new Error('Restored child is missing its spawn ceiling');
    this._assertWithinCeiling(rootFormula.data.spawnRules);
    this._raw('GenesisFormula').set(WORLD_ROOT_ID, rootFormula.data);
    for (const type of COMPONENT_TYPES) {
      if (type === 'ArchetypeTable' || type === 'NestedWorld' || type === 'GenesisFormula') continue;
      for (const row of snapshot.components?.[type] || []) {
        ownEntity(row.entityId);
        const stored = this._validateComponent(type, row.data);
        this._raw(type).set(row.entityId, stored);
      }
    }
    const nestedRows = snapshot.components?.NestedWorld || [];
    if (nestedRows.length > rootFormula.data.spawnRules.maxChildren) {
      throw new Error('Restored children exceed max-children');
    }
    if (nestedRows.length > 0 && this.depth + 1 > rootFormula.data.spawnRules.maxDepth) {
      throw new Error('Restored child exceeds max-depth');
    }
    for (const row of nestedRows) {
      ownEntity(row.entityId);
      const child = new RecursiveWorld({ restore: row.data.world, restoreDepth: depth + 1 });
      if (child.depth !== this.depth + 1 || child.parentEntityId !== row.entityId) {
        throw new Error('Restored child depth does not follow the host');
      }
      const cap = this._childCeiling();
      if (
        !child.spawnCeiling
        || child.spawnCeiling.maxDepth > cap.maxDepth
        || child.spawnCeiling.maxChildren > cap.maxChildren
      ) {
        throw new Error('Restored child exceeds the host spawn ceiling');
      }
      const commits = this.chain.bodies('preview.commit');
      const admitted = commits.some((body) => (
        body.entityId === row.entityId
        && body.formula?.digest === child.chain.bootstrapFormulaDigest()
        && body.autoCommit === false
        && typeof body.operator === 'string'
        && body.operator.trim()
      ));
      if (!admitted) throw new Error('Restored child has no operator commit receipt');
      this._raw('NestedWorld').assign(row.entityId, { rootId: WORLD_ROOT_ID, world: child });
    }
    this._rebuildArchetypes();
    for (const preview of snapshot.previews || []) {
      this.previews.set(preview.previewId, {
        previewId: preview.previewId,
        name: preview.name,
        proposedMutation: preview.proposedMutation,
        status: 'preview',
        autoCommit: false,
        committed: false,
        operator: null,
        elapsedMs: preview.elapsedMs || 0,
        triggered: false,
        entityId: null,
      });
    }
    this.registerSystem(createSelfInspectionSystem());
    const report = this.verifyInvariants();
    if (!report.ok) {
      const failed = report.checks.filter((check) => !check.ok).map((check) => check.name);
      throw new Error(`Restored world failed invariants: ${failed.join(', ')}`);
    }
  }

  static deserialize(data) {
    return new RecursiveWorld({ restore: data });
  }
}

export function createGenesisWorld(opts) {
  return new RecursiveWorld(opts);
}

export function spawnMirrorWorkspace(world, opts) {
  return world.spawnMirrorWorkspace(opts);
}

export function inspect(world) {
  return world.inspect();
}
