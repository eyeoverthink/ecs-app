# 9-Nodule MERN + PostgreSQL Retro Workplace and Genesis-Rooted Recursive ECS

This document is the architecture contract for `@eyeoverthink/ecs-app`. The runnable form lives in `src/genesis-ecs.js` and `src/nodule-contract.js` and is exported from `src/index.js`. The studio UI in `docs/index.html` is unchanged.

Lineage for the hold, the independent-judgment seal, and the testimony chain:

- `eyeoverthink/fraymus-evidence-exchange` — Apprentice Zero, G50.1, and G50.1h
- `eyeoverthink/fraymus-genesis` — genesis root and gate lineage
- G50.5 stays on the same hold as Lesson Two. This module does not start it, promote it, or treat a receipt as permission to run it.

## 1. Stack and formula

| Field | Value |
|---|---|
| Stack | `stack.fullstack.mern-pg-retro` |
| Formula | `formula.mern-pg-retro-workplace@1.0.0` |
| Document store | MongoDB |
| Relational store | PostgreSQL |
| HTTP edge | Express |
| Workplace shell | React retro UI |
| Runtime | Node.js |
| Default policy | Lesson Two `HELD`, autonomous execution `HELD`, `executionAuthorized: false` |

`MERN_PG_RETRO_FORMULA` is the default `GenesisFormula` on Entity 0. `mutateFormula()` may change `version`, `title`, `spawnRules`, and `parameters`. It rejects changes to `id`, `stack`, `policy`, `nodules`, `dualStore`, `exportTargets`, and `lineage`. A direct in-memory edit that lifts the hold fails the next self-inspection tick.

## 2. The nine nodules

Each nodule is built with `createNodule()` / `createRetroWorkplaceNodules()` and exposes the same hooks: `init()`, `execute()`, `health()`, `mutateFormula()`, and `teardown()`. Ports are checked before and after `execute()`. Every hook, including `health()`, appends a SHA-256 receipt. `health()` reports `testimony: true` so the hold check can read it. A failed `execute()`, including one called before `init()`, records a bounded fail receipt. `execute()` is recorded with status `held`. Outputs that set `executionAuthorized: true` are rejected. A shared base origin is mixed with the nodule id so the nine chains do not fork one origin. `mutateFormula()` throws unless the nodule was bound to a world.

| Nodule | Role | Input ports | Output ports |
|---|---|---|---|
| `nodule.gateway.express` | HTTP route description | `method`, `path` | `status`, `body` |
| `nodule.ui.react-retro` | Retro workplace shell manifest | `view` | `manifest` |
| `nodule.runtime.node` | Process host. Commands are not run. | `command` | `accepted`, `executed`, `lessonTwo` |
| `nodule.store.mongodb` | Document-store plan. Does not write. | `entityId` | `store`, `stored` |
| `nodule.store.postgresql` | Relational-store plan. Does not write. | `entityId` | `store`, `stored` |
| `nodule.auth.session` | Session identity check. No password port. | `username` | `username`, `authorized` |
| `nodule.sync.dual-store` | Dual-store invariant check | `postgres`, `mongo` | `ok`, `violations` |
| `nodule.agent.sidecar` | Persistent sidecar agent | `capability`, `payload` | `capability`, `executed` |
| `nodule.export.compiler` | One of the six export targets | `target` | `target`, `artifact` |

The runtime nodule always returns `accepted: false`. The auth nodule always returns `authorized: false`. Store nodules return `stored: false`. Those results are deterministic descriptions, not live side effects.

## 3. Dual-store invariants

`evaluateDualStore({ postgres, mongo, outbox })` is the sync nodule's check.

1. Both stores are present.
2. `entityId` is identical on the PostgreSQL row and the MongoDB document.
3. `formulaVersion` matches on both sides.
4. PostgreSQL is the identity and role source (`roleSource: "postgresql"`).
5. MongoDB is the blob source (`blobSource: "mongodb"`).
6. A commit needs both `ack` flags, or a PostgreSQL outbox row with `status: "pending"` for the same `entityId`.
7. A missing side is an orphan unless either side carries `tombstone: true`.
8. Sidecar memory is sourced from PostgreSQL. A Mongo sidecar mirror requires a PostgreSQL sidecar whose source is `postgresql` and whose non-empty digest matches.

## 4. Persistent sidecar

The sidecar nodule is persistent in the contract sense: `rehydrate` names PostgreSQL as the source of truth, and `introspect-schema` reads Entity 0 through the live world passed to `init()`. It does not open a network connection and it does not grant execution.

Allowed capabilities:

| Capability | What it returns |
|---|---|
| `rehydrate` | `{ source: "postgresql", executed: false }` |
| `introspect-schema` | Entity 0 and the live formula id |
| `health-sweep` | Lesson Two and autonomous execution still `HELD` |
| `propose-formula-mutation` | A staged patch with `committed: false` and `autoCommit: false`. The host formula is not changed. |
| `workspace-scope` | Path check. `..`, absolute paths, drive-qualified paths (including drive-relative paths such as `C:notes.txt`), UNC paths, and NUL bytes are refused. |
| `receipt-turn` | Names the SHA-256 receipt algorithm |

Refused capabilities: `lesson-two`, `promote`, `teach`, `execute-tool`, and `autonomous`. Calling one throws and leaves the hold in place.

## 5. Six compiled export targets

`nodule.export.compiler` accepts only:

1. `ecs-app/1` — portable JSON snapshot aligned with the studio's `ECS-APP/1` export
2. `docker-compose` — MongoDB, PostgreSQL, API, and web process map
3. `postgres-ddl` — relational schema target
4. `mongo-indexes` — document index target
5. `openapi` — HTTP surface target
6. `retro-workplace-manifest` — React retro shell manifest

Each artifact is a schema object `{ schema, target, stack, executed: false, lessonTwo: "HELD" }`. Compilation does not deploy.

## 6. Genesis-rooted recursive ECS

### Entity 0

`RecursiveWorld` always contains entity `id = 0`. That entity holds:

- `GenesisFormula` — the workplace formula and hold policy
- `WorldMetadata` — name, depth, `rootId: 0`, parent entity id
- `ArchetypeTable` — live signature → entity id rows, rebuilt on every component write
- `SystemTag` — `{ role: "world-root" }`

`ComponentStore` keeps one map per component type, keyed by `EntityId`. `query(types)` is a generator. Systems receive that iterator. The built-in self-inspection system reads the four root components, requires Entity 0 to appear, materializes one entity per formula nodule, and fails the tick when an invariant is false.

Entity 0 cannot be despawned.

### Nested worlds

Any other entity may carry `NestedWorld`:

```text
Entity → NestedWorld → RecursiveWorld(rootId = 0)
```

The child is a `RecursiveWorld`. It uses the same `query`, system tick, `serialize` / `deserialize`, and `inspect` path as the host. Its own Entity 0 is not the parent's Entity 0. A `NestedWorld` link that points at the host, or at a world that already contains the host, is rejected. Serialization writes the child with `serialize()` and restores it with `RecursiveWorld.deserialize()`. The snapshot is a deep copy and includes each world's receipt chain (`origin`, `head`, rows, and artifacts). Restore clones that payload, normalizes Entity 0's formula, verifies the chain, and refuses a world whose invariants fail.

### `spawnMirrorWorkspace()`

Calling `spawnMirrorWorkspace()` does **not** attach a child. It opens a preview-delay stage:

- `status: "preview"`
- `autoCommit: false`
- `committed: false`
- `triggered: false`

`editPreview()` replaces the proposed formula patch. It does not keep fields from the previous patch. A preview may tighten the child's `maxDepth` or `maxChildren`. It cannot raise either limit above the host, and `commitPreview()` checks that ceiling again against the host's current rules. The committed child keeps that ceiling. A later `mutateFormula()` on the child cannot raise either limit above it. `maxDepth` cannot exceed 32 and `maxChildren` cannot exceed 1,000, the same bounds restore enforces. Restore accepts exactly one Entity 0 formula, checks each component payload, and attaches a child only when a host `preview.commit` receipt names that child and its bootstrap formula digest. A formula undo appends a compensating receipt and does not delete history. The stage receipt is written before the preview is stored. Reads of a `NestedWorld` return a frozen descriptor, so replacing its world reference cannot rewrite the store. Direct formula edits that skip `mutateFormula()` fail the next self-inspection because the live formula digest must match the receipt chain. Direct `NestedWorld` writes are rejected; admission goes through `commitPreview()`. `replayPreview()` builds an ephemeral child, returns its `inspect()` snapshot, and leaves the host formula and the `NestedWorld` store untouched. `elapsePreviewDelay(ms)` only records that time was observed. It does not schedule work and it does not commit. Passing `autoCommit: true`, `commit: true`, or `delayMs` into `spawnMirrorWorkspace()` throws.

`commitPreview(previewId, { operator })` is the only attach path. `operator` must be a non-empty string. The host's current `spawnRules` decide admission:

- next depth must be `<= maxDepth`
- the host's `NestedWorld` count must be `< maxChildren`

A preview may propose a tighter `spawnRules` for the child. It cannot raise the host's admission bound. The committed child's formula receives the patch. The parent's formula stays as it was. The child still boots under the hold.

### `inspect()`

`inspect()` reads Entity 0, runs `verifyInvariants()`, lists entities, and walks every `NestedWorld`, emitting one `GENESIS-ECS/1` snapshot per world. Uncommitted previews are listed as previews. They are not nested worlds.

Invariants include Entity 0's four components, the hold, a recorded non-negative depth, archetype agreement, nested `rootId === 0`, nodule materialization, and `preview-delay-not-auto-commit`. Spawn bounds are enforced at commit time. A committed child may carry a tighter `maxDepth` than its own depth so it cannot spawn further mirrors.

### Self-inspection loop

On every `tick()`, self-inspection uses the standard query iterator. It does not keep a private pointer to Entity 0. From the formula it spawns missing nodule entities and then rechecks structural invariants, including the hold and the preview-delay flag. Bootstrap runs one tick, so a new world already contains its nodule entities.

## 7. Article VI — independent judgment

`createArticleVIGuard()` enforces the order used by Apprentice Zero's auditor:

1. `sealInitialJudgment({ input, prediction })` hashes the judgment **before** any teacher or proposer conclusion is available.
2. The sealed body is `{ article: "VI", input, encoderRetention, droppedFeatures, prediction }`.
3. Supplying `teacherConclusion`, `conclusion`, `proposerConclusion`, `actualOutcome`, `observed`, `gold`, or `label` at seal time throws.
4. `receiveConclusion()` throws if it is called before the seal. It does not change the seal.
5. `recordOutcome()` throws if it is called before the conclusion. It then stores the experience tuple.

The experience tuple is:

| Field | Meaning |
|---|---|
| `input` | Exact text the encoder saw |
| `encoderRetention` | Feature channels the encoder kept |
| `droppedFeatures` | Feature channels the encoder dropped |
| `prediction` | Independent verdict |
| `sealedIndependentVerdict` | SHA-256 of the pre-conclusion body |
| `actualOutcome` | Outcome recorded after the seal |

`teacherConclusion` is stored beside that tuple so a disagreement is visible. It is not inside the hash. The default encoder keeps words and bigrams and drops punctuation. The exact input remains on the tuple even when the projection is lossy. `executionAuthorized` on the tuple is `false`, and `lessonTwo` is `HELD`.

## 8. Hold and evidence-exchange compatibility

Default policy, on the formula and on every nodule health check:

```json
{
  "executionAuthorized": false,
  "executed": false,
  "promotion": false,
  "teachingAuthority": false,
  "lessonTwo": "HELD",
  "autonomousExecution": "HELD",
  "mode": "research-replay",
  "testimony": true
}
```

Receipt rows use the G50.1h field set `academy.receipt/1`:

`schema`, `origin`, `seq`, `prev`, `kind`, `status`, `time`, `release`, `artifact`, `bytes`

The genesis link is 64 zeroes. `prev` of the first row is that link. Bootstrap of Entity 0 records that row as `genesis.formula.bootstrap`, and a later formula mutation's `to.digest` has to match the formula on restore. Each later `prev` is the SHA-256 of the previous canonical row. A restored copy does not become a second writer for the same origin while the original chain is still live. Importing the same origin and head twice records one testimony entry. The artifact is the SHA-256 of the canonical JSON body. Canonical JSON sorts keys, keeps keys such as `__proto__` as own data, rejects non-finite numbers, and uses UTF-8. Returned receipt rows are copies. Verification rejects bodies over 4 MiB and rejects arrays, scalars, and `null`. Status is `pass`, `fail`, `held`, or `recorded`. A nodule `execute` and a preview replay are `held`. An operator commit of a mirror is `recorded` and binds the child formula digest. Formula publication and mirror attachment happen only after that receipt is stored. Neither status authorizes execution.

`exportDrop()` returns an `academy.drop/1` object `{ schema, origin, head, chain, artifacts }` for offline review. `verifyDrop()` checks the chain, the head, and the canonical artifacts. `importTestimony()` refuses a chain whose origin is the importer's own origin. Imported drops are marked `local: false`, `executed: false`, `executionAuthorized: false`, and `lessonTwo: "HELD"`. Import does not call `execute()`, does not spawn a mirror, and does not clear the hold. A hash match is testimony about bytes. It is not authorship, hardware certification, or permission to start Lesson Two or G50.5.

## 9. Public exports

From `@eyeoverthink/ecs-app`:

- `RecursiveWorld`, `createGenesisWorld`, `ComponentStore`, `WORLD_ROOT_ID`
- `spawnMirrorWorkspace`, `inspect`, `normalizeFormula`, `applyFormulaMutation`
- `MERN_PG_RETRO_FORMULA`, `NODULE_IDS`, `EXPORT_TARGETS`, `HOLD_POLICY`
- `createNodule`, `createRetroWorkplaceNodules`
- `createArticleVIGuard`, `projectEncoder`
- `ReceiptChain`, `canonical`, `digest`, `evaluateDualStore`

The existing `EcsWorld`, HTTP server, and MCP tools keep their current behavior. Asking the help agent about genesis, nodules, Article VI, or preview delay returns a pointer to this file and restates the hold.
