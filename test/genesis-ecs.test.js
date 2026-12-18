import test from 'node:test';
import assert from 'node:assert/strict';
import {
  WORLD_ROOT_ID,
  RecursiveWorld,
  createGenesisWorld,
  inspect,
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
  assert.equal(updated.receipt.row.prev, GENESIS_LINK);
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

  drop.chain[0].status = 'pass';
  assert.throws(() => ReceiptChain.verifyDrop(drop), /broken chain|head mismatch/);
});

test('the in-app help agent points at the genesis spec without releasing the hold', () => {
  const world = new EcsWorld({ persist: false });
  const answer = world.askHelpAgent('How does genesis preview delay work?');
  assert.match(answer.answer, /NODULAR_MERN_PG_GENESIS_SPEC\.md/);
  assert.match(answer.answer, /HELD/);
  assert.match(answer.answer, /never auto-commits/);
});
