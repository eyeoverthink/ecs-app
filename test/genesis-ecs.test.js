import test from 'node:test';
import assert from 'node:assert/strict';
import {
  WORLD_ROOT_ID,
  RecursiveWorld,
  ComponentStore,
  createGenesisWorld,
  inspect,
  normalizeFormula,
  MERN_PG_RETRO_FORMULA,
  EXPORT_TARGETS,
  NODULE_IDS,
  HOLD_POLICY,
  GENESIS_LINK,
  createRetroWorkplaceNodules,
  createArticleVIGuard,
  projectEncoder,
  ReceiptChain,
  evaluateDualStore,
  assertHold,
  canonical,
  digest,
  EcsWorld,
} from '../src/index.js';

function workplace(spawnRules) {
  const formula = structuredClone(MERN_PG_RETRO_FORMULA);
  if (spawnRules) formula.spawnRules = { ...formula.spawnRules, ...spawnRules };
  return new RecursiveWorld({ formula, name: 'retro-desk' });
}

test('Entity 0 boots with formula, metadata, archetypes, and a system tag', () => {
  const world = createGenesisWorld();
  assert.equal(world.entities.get(WORLD_ROOT_ID).kind, 'world-root');
  assert.equal(world.store('GenesisFormula').get(0).id, 'formula.mern-pg-retro-workplace@1.0.0');
  assert.equal(world.store('GenesisFormula').get(0).stack, 'stack.fullstack.mern-pg-retro');
  assert.equal(world.store('GenesisFormula').has(99), false);
  assert.equal(world.store('WorldMetadata').get(0).rootId, 0);
  assert.equal(world.store('SystemTag').get(0).role, 'world-root');
  assert.equal(world.store('ArchetypeTable').get(0).archetypes.some((row) => row.entityIds.includes(0)), true);
  assert.equal(NODULE_IDS.length, 9);
  assert.equal(EXPORT_TARGETS.length, 6);
  assert.equal(world.store('NoduleBinding').size, 9);
  assert.equal(HOLD_POLICY.lessonTwo, 'HELD');
  assert.equal(HOLD_POLICY.executionAuthorized, false);
  assert.throws(() => world.despawn(0), /world root/);

  let sawRoot = false;
  world.registerSystem({
    name: 'probe',
    reads: ['GenesisFormula', 'WorldMetadata', 'ArchetypeTable', 'SystemTag'],
    run(_world, entities) {
      for (const entity of entities) if (entity.id === 0) sawRoot = true;
      return { ok: true };
    },
  });
  world.tick();
  assert.equal(sawRoot, true);
  assert.equal(world.lastInspection.ok, true);
});

test('GenesisFormula mutation stays on Entity 0 and cannot lift the hold', () => {
  const world = workplace();
  const updated = world.mutateFormula({ version: '1.1.0', title: 'Revised desk' });
  assert.equal(updated.formula.version, '1.1.0');
  assert.equal(world.store('GenesisFormula').get(0).version, '1.1.0');
  assert.equal(updated.receipt.row.status, 'recorded');
  assert.equal(world.chain.rows[0].kind, 'genesis.formula.bootstrap');
  assert.equal(world.chain.rows[0].prev, GENESIS_LINK);
  assert.equal(updated.receipt.row.prev, digest(world.chain.rows[0]));
  assert.equal(updated.receipt.seal.length, 64);
  assert.throws(() => world.mutateFormula({ policy: { lessonTwo: 'OPEN' } }), /cannot be mutated: policy/);
  assert.throws(() => world.mutateFormula({ id: 'formula.other@9' }), /cannot be mutated: id/);
  assert.equal(world.store('GenesisFormula').get(0).policy.lessonTwo, 'HELD');

  world.store('GenesisFormula').get(0).policy.lessonTwo = 'OPEN';
  assert.throws(() => world.tick(), /lesson-two-held/);
});

test('spawnMirrorWorkspace previews, replays, and commits only for an operator', () => {
  const world = workplace({ maxDepth: 2, maxChildren: 2 });
  assert.throws(() => world.spawnMirrorWorkspace({ autoCommit: true, operator: 'vaughn' }), /cannot auto-commit/);
  assert.throws(() => world.spawnMirrorWorkspace({ delayMs: 50 }), /cannot auto-commit/);
  assert.equal([...world.query(['NestedWorld'])].length, 0);

  const staged = world.spawnMirrorWorkspace({ name: 'desk-a', mutation: { version: '1.2.0' } });
  assert.equal(staged.status, 'preview');
  assert.equal(staged.autoCommit, false);
  assert.equal(staged.committed, false);
  assert.equal(staged.triggered, false);
  const waited = world.elapsePreviewDelay(staged.previewId, 86_400_000);
  assert.equal(waited.status, 'preview');
  assert.equal(waited.committed, false);
  assert.equal(waited.triggered, false);
  assert.equal(waited.autoCommit, false);
  assert.equal([...world.query(['NestedWorld'])].length, 0);

  const edited = world.editPreview(staged.previewId, { version: '1.2.1', spawnRules: { maxDepth: 0 } });
  assert.equal(edited.committed, false);
  assert.equal(world.store('GenesisFormula').get(0).version, '1.0.0');
  const replay = world.replayPreview(staged.previewId);
  assert.equal(replay.executed, false);
  assert.equal(replay.hostUnchanged, true);
  assert.equal(replay.wouldCommit, true);
  assert.equal(replay.snapshot.root.id, 0);
  assert.equal(replay.snapshot.root.GenesisFormula.version, '1.2.1');
  assert.equal(replay.snapshot.policy.lessonTwo, 'HELD');
  assert.equal(world.store('GenesisFormula').get(0).version, '1.0.0');
  assert.equal([...world.query(['NestedWorld'])].length, 0);

  assert.throws(() => world.commitPreview(staged.previewId, {}), /Explicit operator commit is required/);
  assert.equal([...world.query(['NestedWorld'])].length, 0);
  const committed = world.commitPreview(staged.previewId, { operator: 'vaughn' });
  assert.equal(committed.committed, true);
  assert.equal(committed.autoCommit, false);
  assert.equal(committed.world.store('WorldMetadata').get(0).rootId, 0);
  assert.equal(committed.world.store('GenesisFormula').get(0).version, '1.2.1');
  assert.equal(world.store('GenesisFormula').get(0).version, '1.0.0');
  const deeper = committed.world.spawnMirrorWorkspace({ name: 'too-deep' });
  assert.equal(deeper.committed, false);
  assert.throws(() => committed.world.commitPreview(deeper.previewId, { operator: 'vaughn' }), /max-depth/);
});

test('bounded mirror recursion and inspect() walk every nested Entity 0', () => {
  const world = workplace({ maxDepth: 2, maxChildren: 1 });
  const child = world.commitPreview(world.spawnMirrorWorkspace({ name: 'child' }).previewId, { operator: 'vaughn' });
  const grand = child.world.commitPreview(child.world.spawnMirrorWorkspace({ name: 'grand' }).previewId, { operator: 'vaughn' });
  assert.equal(grand.world.depth, 2);
  assert.throws(() => {
    const preview = grand.world.spawnMirrorWorkspace({ name: 'past-bound' });
    grand.world.commitPreview(preview.previewId, { operator: 'vaughn' });
  }, /max-depth/);
  const sibling = world.spawnMirrorWorkspace({ name: 'sibling' });
  assert.equal(world.replayPreview(sibling.previewId).wouldCommit, false);
  assert.throws(() => world.commitPreview(sibling.previewId, { operator: 'vaughn' }), /max-children/);

  const snap = inspect(world);
  assert.equal(snap.schema, 'GENESIS-ECS/1');
  assert.equal(snap.root.id, 0);
  assert.equal(snap.invariants.ok, true);
  assert.equal(snap.nested.length, 1);
  assert.equal(snap.nested[0].rootId, 0);
  assert.equal(snap.nested[0].snapshot.root.id, 0);
  assert.equal(snap.nested[0].snapshot.nested[0].snapshot.root.id, 0);
  assert.equal(snap.nested[0].snapshot.nested[0].snapshot.nested.length, 0);
  assert.equal(typeof child.world.query, 'function');
  assert.equal(child.world.serialize().schema, world.serialize().schema);

  const copy = RecursiveWorld.deserialize(world.serialize());
  const copied = [...copy.query(['NestedWorld'])];
  assert.equal(copied.length, 1);
  assert.equal(copied[0].components.NestedWorld.rootId, 0);
  assert.equal(copied[0].components.NestedWorld.world.store('GenesisFormula').get(0).id, MERN_PG_RETRO_FORMULA.id);
  assert.equal(copy.store('GenesisFormula').get(0).policy.autonomousExecution, 'HELD');
});

test('nodule lifecycle emits stable SHA-256 receipts and keeps execution held', () => {
  const [first, second] = [createRetroWorkplaceNodules(), createRetroWorkplaceNodules()];
  assert.equal(first.length, 9);
  const gatewayA = first[0];
  const gatewayB = second[0];
  gatewayA.init({});
  gatewayB.init({});
  const left = gatewayA.execute({ method: 'GET', path: '/api/health' });
  const right = gatewayB.execute({ method: 'GET', path: '/api/health' });
  assert.equal(left.receipt.algorithm, 'sha256');
  assert.equal(left.receipt.digest, right.receipt.digest);
  assert.equal(left.receipt.digest.length, 64);
  assert.equal(left.receipt.lessonTwo, 'HELD');
  assert.equal(left.receipt.executionAuthorized, false);
  assert.equal(left.receipt.status, 'held');
  assert.equal(gatewayA.health().ok, true);
  assert.equal(gatewayA.health().autonomousExecution, 'HELD');
  assert.throws(() => gatewayA.execute({}), /Missing port: method/);

  const world = workplace();
  const nodules = createRetroWorkplaceNodules();
  for (const nodule of nodules) nodule.init({ world });
  const sync = nodules.find((nodule) => nodule.id === 'nodule.sync.dual-store');
  const good = sync.execute({
    postgres: { entityId: 'desk-1', formulaVersion: '1.0.0', roleSource: 'postgresql', ack: true, sidecar: { source: 'postgresql', digest: 'abc' } },
    mongo: { entityId: 'desk-1', formulaVersion: '1.0.0', blobSource: 'mongodb', ack: true, sidecar: { source: 'postgresql', digest: 'abc' } },
  });
  assert.equal(good.output.ok, true);
  const bad = sync.execute({
    postgres: { entityId: 'desk-1', formulaVersion: '1.0.0', roleSource: 'postgresql', ack: true },
    mongo: { entityId: 'desk-2', formulaVersion: '1.0.0', blobSource: 'mongodb', ack: false },
  });
  assert.equal(bad.output.ok, false);
  assert.ok(bad.output.violations.includes('entity-id-mismatch'));
  assert.deepEqual(evaluateDualStore({
    postgres: { entityId: 'desk-1', formulaVersion: '1.0.0', roleSource: 'postgresql', ack: true },
    mongo: { entityId: 'desk-2', formulaVersion: '1.0.0', blobSource: 'mongodb', ack: false },
  }).violations, bad.output.violations);

  const sidecar = nodules.find((nodule) => nodule.id === 'nodule.agent.sidecar');
  assert.throws(() => sidecar.execute({ capability: 'lesson-two', payload: {} }), /held/);
  const proposal = sidecar.execute({ capability: 'propose-formula-mutation', payload: { version: '9.9.9' } });
  assert.equal(proposal.output.committed, false);
  assert.equal(proposal.output.autoCommit, false);
  assert.equal(world.store('GenesisFormula').get(0).version, '1.0.0');
  assert.equal(sidecar.execute({ capability: 'workspace-scope', payload: { path: '../outside.txt' } }).output.allowed, false);
  assert.equal(sidecar.execute({ capability: 'introspect-schema', payload: {} }).output.rootId, 0);

  const compiler = nodules.find((nodule) => nodule.id === 'nodule.export.compiler');
  assert.equal(compiler.execute({ target: 'postgres-ddl' }).output.artifact.target, 'postgres-ddl');
  assert.throws(() => compiler.execute({ target: 'production-promote' }), /outside its contract/);

  const bound = nodules.find((nodule) => nodule.id === 'nodule.runtime.node');
  const mutated = bound.mutateFormula({ version: '1.3.0' });
  assert.equal(mutated.formula.formula.version, '1.3.0');
  assert.equal(mutated.receipt.digest.length, 64);
  assert.equal(bound.execute({ command: 'start' }).output.accepted, false);
  bound.teardown();
  assert.equal(bound.health().ok, false);
  assert.throws(() => bound.execute({ command: 'start' }), /cannot execute/);
});

test('Article VI seals the independent judgment before the teacher conclusion', () => {
  const projected = projectEncoder('Check the receipt.', { retain: ['words', 'bigrams'] });
  assert.deepEqual(projected.dropped.punctuation, ['.']);
  assert.deepEqual(projected.retained.words, ['check', 'the', 'receipt']);

  const guard = createArticleVIGuard();
  const sealed = guard.sealInitialJudgment({ input: 'Check the receipt.', prediction: 'verify' });
  const again = createArticleVIGuard().sealInitialJudgment({ input: 'Check the receipt.', prediction: 'verify' });
  assert.equal(sealed.seal, again.seal);
  assert.equal(sealed.conclusionIncluded, false);
  assert.equal(JSON.stringify(sealed).includes('clarify'), false);
  assert.equal(digest({
    article: 'VI',
    input: sealed.input,
    encoderRetention: sealed.encoderRetention,
    droppedFeatures: sealed.droppedFeatures,
    prediction: sealed.prediction,
  }), sealed.seal);

  assert.throws(() => createArticleVIGuard().sealInitialJudgment({
    input: 'Check the receipt.',
    prediction: 'verify',
    teacherConclusion: 'clarify',
  }), /before the teacher conclusion/);
  assert.throws(() => createArticleVIGuard().receiveConclusion('clarify'), /before receiving the teacher conclusion/);
  assert.throws(() => {
    const early = createArticleVIGuard();
    early.sealInitialJudgment({ input: 'Check the receipt.', prediction: 'verify' });
    early.recordOutcome('verify');
  }, /before the actual outcome/);

  const received = guard.receiveConclusion('clarify');
  assert.equal(received.seal, sealed.seal);
  assert.equal(received.conclusionIncludedInSeal, false);
  const experience = guard.recordOutcome('verify');
  assert.equal(experience.input, 'Check the receipt.');
  assert.deepEqual(experience.encoderRetention.words, ['check', 'the', 'receipt']);
  assert.deepEqual(experience.droppedFeatures.punctuation, ['.']);
  assert.equal(experience.prediction, 'verify');
  assert.equal(experience.sealedIndependentVerdict, sealed.seal);
  assert.equal(experience.actualOutcome, 'verify');
  assert.equal(experience.teacherConclusion, 'clarify');
  assert.equal(experience.disagreement, true);
  assert.equal(experience.executionAuthorized, false);
  assert.equal(experience.lessonTwo, 'HELD');
});

test('SHA-256 receipt chains import as testimony and do not authorize execution', () => {
  const origin = 'ab'.repeat(16);
  const chain = new ReceiptChain({ origin });
  const first = chain.append({
    kind: 'nodule.health',
    status: 'held',
    body: { lessonTwo: 'HELD', executionAuthorized: false },
    time: '2026-12-18T10:41:00.000Z',
  });
  const second = chain.append({
    kind: 'preview.replay',
    status: 'held',
    body: { autoCommit: false, committed: false },
    time: '2026-12-18T10:42:00.000Z',
  });
  assert.equal(first.row.prev, GENESIS_LINK);
  assert.equal(second.row.prev, first.seal);
  const drop = chain.exportDrop();
  const verified = ReceiptChain.verifyDrop(drop);
  assert.equal(verified.ok, true);
  assert.equal(verified.executed, false);
  assert.equal(verified.executionAuthorized, false);
  assert.equal(verified.lessonTwo, 'HELD');
  assert.equal(verified.testimony, true);

  const reader = new ReceiptChain({ origin: 'cd'.repeat(16) });
  const imported = reader.importTestimony(drop);
  assert.equal(imported.imported, true);
  assert.equal(imported.executed, false);
  assert.equal(imported.executionAuthorized, false);
  assert.equal(imported.lessonTwo, 'HELD');
  assert.equal(reader.testimony[0].local, false);
  assert.equal(reader.testimony[0].teachingAuthority, false);
  assert.throws(() => chain.importTestimony(drop), /cannot import into own chain/);
  const again = reader.importTestimony(chain.exportDrop());
  assert.equal(again.alreadyImported, true);
  assert.equal(reader.testimony.length, 1);
  chain.rows[0].status = 'pass';
  assert.equal(ReceiptChain.verifyDrop(chain.exportDrop()).ok, true);

  drop.chain[0].status = 'pass';
  assert.throws(() => ReceiptChain.verifyDrop(drop), /broken chain|head mismatch/);
});

test('the in-app help agent points at the genesis spec without releasing the hold', () => {
  const world = new EcsWorld({ persist: false });
  const answer = world.askHelpAgent('How does genesis preview delay work?');
  assert.match(answer.answer, /NODULAR_MERN_PG_GENESIS_SPEC\.md/);
  assert.match(answer.answer, /HELD/);
  assert.match(answer.answer, /never auto-commits/);

  const nodule = world.askHelpAgent('How does the nodule agent sidecar work?');
  assert.match(nodule.answer, /NODULAR_MERN_PG_GENESIS_SPEC\.md/);
  assert.doesNotMatch(nodule.answer, /Ed25519/);

  const article = world.askHelpAgent('How are Article VI receipts sealed?');
  assert.match(article.answer, /NODULAR_MERN_PG_GENESIS_SPEC\.md/);
  assert.match(article.answer, /HELD/);
  assert.doesNotMatch(article.answer, /Ed25519/);
});

test('formula stores, cycles, receipts, and snapshots stay consistent', () => {
  const world = workplace({ maxDepth: 1, maxChildren: 1 });
  const bare = structuredClone(world.store('GenesisFormula').get(0));
  delete bare.policy;
  world.setComponent(0, 'GenesisFormula', bare);
  assert.equal(world.store('GenesisFormula').get(0).policy.lessonTwo, 'HELD');
  world.tick();
  assert.equal(world.lastInspection.ok, true);

  const noduleId = [...world.query(['NoduleBinding'])][0].id;
  assert.throws(() => world.setComponent(noduleId, 'NestedWorld', { rootId: 0, world }), /commitPreview/);

  assert.throws(
    () => world.spawnMirrorWorkspace({ mutation: { spawnRules: { maxDepth: 3 } } }),
    /loosen/,
  );
  assert.throws(
    () => world.spawnMirrorWorkspace({ mutation: { spawnRules: { maxChildren: 4 } } }),
    /loosen/,
  );

  const version = world.store('GenesisFormula').get(0).version;
  const rowsBefore = world.chain.rows.length;
  assert.throws(() => world.mutateFormula({ version: 'v'.repeat(4_500_000) }), /4 MiB/);
  assert.equal(world.store('GenesisFormula').get(0).version, version);
  assert.equal(world.chain.rows.length, rowsBefore);

  world.mutateFormula({ version: '1.1.0', title: 'Receipt first' });
  const snap = world.serialize();
  const forRestore = structuredClone(snap);
  snap.components.GenesisFormula[0].data.version = '9.9.9';
  assert.equal(world.store('GenesisFormula').get(0).version, '1.1.0');
  const left = RecursiveWorld.deserialize(forRestore);
  const right = RecursiveWorld.deserialize(forRestore);
  assert.equal(left.chain.origin, world.chain.origin);
  assert.equal(left.chain.head, world.chain.head);
  assert.equal(left.chain.rows.length, world.chain.rows.length);
  left.store('WorldMetadata').get(0).name = 'changed-copy';
  assert.notEqual(right.store('WorldMetadata').get(0).name, 'changed-copy');

  const staged = world.spawnMirrorWorkspace({ mutation: { version: 'v'.repeat(4_500_000) } });
  const stagedRows = world.chain.rows.length;
  assert.throws(() => world.commitPreview(staged.previewId, { operator: 'vaughn' }), /4 MiB/);
  assert.equal([...world.query(['NestedWorld'])].length, 0);
  assert.equal(world.chain.rows.length, stagedRows);
  assert.equal(world.previews.get(staged.previewId).committed, false);

  const committed = world.commitPreview(
    world.spawnMirrorWorkspace({ name: 'gone', mutation: { version: '1.1.1' } }).previewId,
    { operator: 'vaughn' },
  );
  world.despawn(committed.entityId);
  assert.doesNotThrow(() => world.tick());
  assert.equal([...world.query(['NestedWorld'])].length, 0);
});

test('nodule chains, paths, sidecars, and canonical objects stay sealed', () => {
  const [gateway] = createRetroWorkplaceNodules();
  gateway.init({});
  const health = gateway.health();
  assert.equal(health.receipt.phase, 'health');
  assert.equal(health.receipt.digest.length, 64);
  assert.equal(health.lessonTwo, 'HELD');
  assert.equal(health.executionAuthorized, false);
  assert.throws(() => gateway.mutateFormula({ version: '2.0.0' }), /not bound/);
  assert.equal(gateway.chain.rows.some((row) => row.kind === 'nodule.mutate-formula'), false);

  const [left] = createRetroWorkplaceNodules();
  const [right] = createRetroWorkplaceNodules();
  left.init({});
  right.init({});
  left.ports.inputs.method.required = false;
  assert.throws(() => right.execute({ path: '/api/health' }), /Missing port: method/);

  const nodules = createRetroWorkplaceNodules({ origin: 'ab'.repeat(16) });
  assert.equal(new Set(nodules.map((nodule) => nodule.chain.origin)).size, 9);

  const world = workplace();
  const sidecar = createRetroWorkplaceNodules().find((nodule) => nodule.id === 'nodule.agent.sidecar');
  sidecar.init({ world });
  assert.equal(sidecar.execute({ capability: 'workspace-scope', payload: { path: '/etc/passwd' } }).output.allowed, false);
  assert.equal(sidecar.execute({ capability: 'workspace-scope', payload: { path: 'C:\\Windows' } }).output.allowed, false);
  assert.equal(sidecar.execute({ capability: 'workspace-scope', payload: { path: 'notes/a.txt' } }).output.allowed, true);
  assert.equal(sidecar.execute({ capability: 'workspace-scope', payload: { path: 'C:notes.txt' } }).output.allowed, false);

  const mongoOnly = evaluateDualStore({
    postgres: { entityId: 'desk-1', formulaVersion: '1.0.0', roleSource: 'postgresql', ack: true },
    mongo: { entityId: 'desk-1', formulaVersion: '1.0.0', blobSource: 'mongodb', ack: true, sidecar: { source: 'mongodb', digest: 'abc' } },
  });
  assert.equal(mongoOnly.ok, false);
  assert.ok(mongoOnly.violations.includes('sidecar-source'));

  const origin = 'ef'.repeat(16);
  const chain = new ReceiptChain({ origin });
  const entry = chain.append({
    kind: 'nodule.health',
    status: 'held',
    body: { ok: true },
    time: '2026-12-18T10:41:00.000Z',
  });
  entry.row.status = 'pass';
  assert.equal(chain.rows[0].status, 'held');
  const drop = chain.exportDrop();
  drop.artifacts[drop.chain[0].artifact] = '[]';
  drop.chain[0].bytes = 2;
  assert.throws(() => ReceiptChain.verifyDrop(drop), /expected canonical JSON object/);

  const rootPair = evaluateDualStore({
    postgres: { entityId: 0, formulaVersion: '1.0.0', roleSource: 'postgresql', ack: true },
    mongo: { entityId: 0, formulaVersion: '1.0.0', blobSource: 'mongodb', ack: true },
  });
  assert.equal(rootPair.ok, true);

  const parsed = JSON.parse('{"__proto__":{"evidence":"kept"}}');
  const text = canonical(parsed);
  assert.match(text, /evidence/);
  assert.notEqual(digest(parsed), digest({}));

  const fresh = createRetroWorkplaceNodules();
  assert.equal(fresh.origin.length, 32);
  for (const nodule of fresh) {
    assert.equal(nodule.chain.origin, digest({ base: fresh.origin, noduleId: nodule.id }).slice(0, 32));
  }
  const sharedGateway = fresh.find((nodule) => nodule.id === 'nodule.gateway.express');
  sharedGateway.init({});
  assert.throws(() => sharedGateway.execute({}), /Missing port: method/);
  assert.equal(sharedGateway.chain.rows.some((row) => row.kind === 'nodule.execute' && row.status === 'fail'), true);
  assert.equal(sharedGateway.phase, 'ready');
});

test('admission, restore, and formula receipts reject bypasses', () => {
  const world = workplace({ maxDepth: 2, maxChildren: 2 });
  const noduleId = [...world.query(['NoduleBinding'])][0].id;
  world.store('SystemTag').set(noduleId, { role: 'nodule', tags: ['checked'], lessonTwo: 'HELD' });
  assert.equal(world.verifyInvariants().ok, true);
  assert.throws(() => world.store('NestedWorld').set(noduleId, { rootId: 0, world }), /commitPreview/);
  assert.throws(() => world.store('ArchetypeTable').set(noduleId, { archetypes: [] }), /derived/);
  const replaced = structuredClone(world.store('GenesisFormula').get(0));
  replaced.id = 'formula.other@9';
  assert.throws(() => world.setComponent(0, 'GenesisFormula', replaced), /cannot be replaced: id/);
  assert.throws(() => normalizeFormula({ ...structuredClone(MERN_PG_RETRO_FORMULA), nodules: ['nodule.gateway.express', 'nodule.gateway.express'] }), /Duplicate nodule/);
  assert.throws(() => normalizeFormula({ ...structuredClone(MERN_PG_RETRO_FORMULA), nodules: ['nodule.unknown'] }), /Unrecognized nodule/);
  const loosePolicy = structuredClone(MERN_PG_RETRO_FORMULA);
  loosePolicy.policy = { ...loosePolicy.policy, mode: 'live' };
  assert.throws(() => normalizeFormula(loosePolicy), /held/);

  const staged = world.spawnMirrorWorkspace({ mutation: { version: '1.4.0', title: 'old title' } });
  world.editPreview(staged.previewId, { version: '1.4.1' });
  assert.equal(world.replayPreview(staged.previewId).snapshot.root.GenesisFormula.version, '1.4.1');
  assert.notEqual(world.replayPreview(staged.previewId).snapshot.root.GenesisFormula.title, 'old title');
  world.mutateFormula({ spawnRules: { maxDepth: 1, maxChildren: 2 } });
  const loose = world.spawnMirrorWorkspace({ mutation: { spawnRules: { maxDepth: 1 } } });
  world.mutateFormula({ spawnRules: { maxDepth: 0, maxChildren: 2 } });
  assert.throws(() => world.commitPreview(loose.previewId, { operator: 'vaughn' }), /loosen/);

  const snap = world.serialize();
  const tampered = structuredClone(snap);
  tampered.components.GenesisFormula[0].data.version = '9.9.9';
  assert.throws(() => RecursiveWorld.deserialize(tampered), /not bound to its receipt chain/);
  const phantom = structuredClone(snap);
  phantom.components.SystemTag.push({ entityId: 99, data: { role: 'ghost', lessonTwo: 'HELD' } });
  assert.throws(() => RecursiveWorld.deserialize(phantom), /absent entity/);
  const stale = structuredClone(snap);
  stale.nextId = 0;
  assert.throws(() => RecursiveWorld.deserialize(stale), /nextId/);
  const copy = RecursiveWorld.deserialize(structuredClone(snap));
  assert.throws(() => copy.mutateFormula({ version: '9.0.0' }), /already has a writer/);
  assert.equal(world.store('GenesisFormula').get(0).version, '1.0.0');

  let nested = workplace({ maxDepth: 0 }).serialize();
  for (let i = 0; i < 33; i += 1) {
    const host = workplace({ maxDepth: 0 }).serialize();
    host.components.NestedWorld = [{ entityId: host.nextId, data: { rootId: 0, world: nested } }];
    host.entities.push({ id: host.nextId, kind: 'mirror-workspace' });
    host.nextId += 1;
    nested = host;
  }
  assert.throws(() => RecursiveWorld.deserialize(nested), /restore bound/);
  const cyclic = world.serialize();
  cyclic.components.NestedWorld = [{ entityId: cyclic.nextId, data: { rootId: 0, world: cyclic } }];
  cyclic.entities.push({ id: cyclic.nextId, kind: 'mirror-workspace' });
  cyclic.nextId += 1;
  assert.throws(() => RecursiveWorld.deserialize(cyclic), /cycle/);

  const guard = createArticleVIGuard();
  const sealed = guard.sealInitialJudgment({ input: 'Check the receipt.', prediction: 'verify' });
  sealed.encoderRetention.words.push('tamper');
  guard.receiveConclusion('clarify');
  const experience = guard.recordOutcome('verify');
  assert.deepEqual(experience.encoderRetention.words, ['check', 'the', 'receipt']);
  experience.actualOutcome = 'changed';
  assert.equal(guard.experience.actualOutcome, 'verify');

  const host = workplace({ maxDepth: 2, maxChildren: 2 });
  const child = host.commitPreview(host.spawnMirrorWorkspace({ name: 'bounded' }).previewId, { operator: 'vaughn' });
  assert.throws(() => child.world.mutateFormula({ spawnRules: { maxDepth: 5 } }), /spawn ceiling/);
  assert.equal(child.world.store('GenesisFormula').get(0).spawnRules.maxDepth, 2);
  assert.equal(host.verifyInvariants().ok, true);
  assert.throws(() => host.mutateFormula({ parameters: 'wider' }), /plain object/);
  assert.equal(canonical({ 10: 1, 2: 1 }), '{"10":1,"2":1}');
  assert.throws(() => canonical(new Date('2020-01-01T00:00:00.000Z')), /non-plain/);
  assert.throws(() => canonical(new Map()), /non-plain/);
  assert.throws(() => new ComponentStore('NestedWorld').set(1, { rootId: 0, world: host }), /commitPreview/);

  const left = workplace();
  const right = workplace();
  const leftBinding = [...left.query(['NoduleBinding'])][0];
  leftBinding.components.NoduleBinding.ports.inputs.push('tampered');
  assert.equal([...right.query(['NoduleBinding'])][0].components.NoduleBinding.ports.inputs.includes('tampered'), false);
  assert.equal(NODULE_IDS.includes('tampered'), false);

  const runtime = createRetroWorkplaceNodules().find((nodule) => nodule.id === 'nodule.runtime.node');
  runtime.init({ world: host });
  const version = host.store('GenesisFormula').get(0).version;
  assert.throws(() => runtime.mutateFormula({ version: 'v'.repeat(2_200_000) }), /4 MiB/);
  assert.equal(host.store('GenesisFormula').get(0).version, version);

  const link = host.store('NestedWorld').get(child.entityId);
  assert.throws(() => { link.world = host; }, TypeError);
  host.store('GenesisFormula').get(0).version = '9.9.9';
  assert.throws(() => host.tick(), /formula-receipt-binding/);

  const undone = workplace();
  const priorFormula = structuredClone(undone.store('GenesisFormula').get(0));
  undone.mutateFormula({ version: '1.2.0' });
  const forged = structuredClone(undone.store('GenesisFormula').get(0));
  forged.id = 'formula.other@9';
  const before = undone.chain.rows.length;
  assert.throws(() => undone.undoFormulaMutation(forged), /does not match/);
  assert.equal(undone.chain.rows.length, before);
  assert.equal(undone.store('GenesisFormula').get(0).version, '1.2.0');
  undone.undoFormulaMutation(priorFormula);
  assert.equal(undone.store('GenesisFormula').get(0).version, priorFormula.version);
  assert.equal(undone.chain.rows.filter((row) => row.kind === 'genesis.formula.mutate').length, 2);

  assert.throws(() => normalizeFormula({ ...structuredClone(MERN_PG_RETRO_FORMULA), spawnRules: { maxDepth: 33, maxChildren: 1, autoMaterializeNodules: true } }), /restore bound/);
  const fresh = new ReceiptChain({ origin: '12'.repeat(16) });
  assert.throws(() => fresh.append({
    kind: 'nodule.health',
    status: 'held',
    body: { toJSON() { return null; } },
    time: '2026-12-18T12:00:00.000Z',
  }), /non-plain/);

  const early = createRetroWorkplaceNodules().find((nodule) => nodule.id === 'nodule.runtime.node');
  assert.throws(() => early.execute({ command: 'start' }), /cannot execute/);
  assert.equal(early.phase, 'created');
  assert.equal(early.chain.rows.some((row) => row.kind === 'nodule.execute' && row.status === 'fail'), true);
  const gateway = createRetroWorkplaceNodules()[0];
  gateway.init({});
  assert.equal(assertHold(gateway.health()).testimony, true);
  assert.throws(() => gateway.execute({ path: 'p'.repeat(4_500_000) }), /Missing port: method/);
  assert.equal(gateway.chain.rows.some((row) => row.kind === 'nodule.execute' && row.status === 'fail'), true);

  const grafted = workplace({ maxDepth: 0, maxChildren: 0 }).serialize();
  const donor = workplace({ maxDepth: 1, maxChildren: 1 });
  const donated = donor.commitPreview(donor.spawnMirrorWorkspace({ name: 'donor' }).previewId, { operator: 'vaughn' });
  grafted.components.NestedWorld = [{
    entityId: grafted.nextId,
    data: { rootId: 0, world: donated.world.serialize() },
  }];
  grafted.entities.push({ id: grafted.nextId, kind: 'mirror-workspace' });
  grafted.nextId += 1;
  assert.throws(() => RecursiveWorld.deserialize(grafted), /max-children/);
  const admitted = workplace();
  const admittedChild = admitted.commitPreview(admitted.spawnMirrorWorkspace({ name: 'kept' }).previewId, { operator: 'vaughn' });
  const roundTrip = RecursiveWorld.deserialize(admitted.serialize());
  assert.equal(roundTrip.store('NestedWorld').get(admittedChild.entityId).world.depth, 1);
  const stolen = workplace().serialize();
  stolen.components.NestedWorld = [{
    entityId: stolen.nextId,
    data: { rootId: 0, world: { ...admittedChild.world.serialize(), parentEntityId: stolen.nextId } },
  }];
  stolen.entities.push({ id: stolen.nextId, kind: 'mirror-workspace' });
  stolen.nextId += 1;
  assert.throws(() => RecursiveWorld.deserialize(stolen), /operator commit/);
  const doubled = host.serialize();
  doubled.components.GenesisFormula.push(structuredClone(doubled.components.GenesisFormula[0]));
  assert.throws(() => RecursiveWorld.deserialize(doubled), /exactly one GenesisFormula/);
  const blankTag = workplace().serialize();
  blankTag.components.SystemTag[0].data = null;
  assert.throws(() => RecursiveWorld.deserialize(blankTag), /must be an object/);
  const lateCopy = RecursiveWorld.deserialize(admitted.serialize());
  assert.throws(() => lateCopy.spawnMirrorWorkspace({ name: 'late' }), /writer/);
  assert.equal(lateCopy.previews.size, 0);
  const extra = workplace();
  const live = extra.store('GenesisFormula').get(0);
  const beforeDigest = digest(live);
  assert.throws(() => extra.setComponent(0, 'GenesisFormula', { ...structuredClone(live), note: 'extra' }), /require mutateFormula/);
  assert.equal(digest(extra.store('GenesisFormula').get(0)), beforeDigest);
});
