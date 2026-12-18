import type { Server } from 'node:http';

export const DEFAULT_COMPONENTS: Record<string, { enabled: boolean; engine: string; description: string }>;

export class EcsWorld {
  rootDir: string;
  entities: Array<{ id: string; kind: string; components: Record<string, unknown>; updatedAt: string }>;
  components: Record<string, { enabled: boolean; engine: string; description: string }>;
  receipts: Array<Record<string, unknown>>;
  constructor(opts?: { rootDir?: string; persist?: boolean });
  registerUser(username: string, password: string, role?: string): { username: string; role: string };
  login(username: string, password: string): { ok: boolean; token?: string; username?: string; role?: string; reason?: string };
  verifySession(token: string): { ok: boolean; session?: Record<string, unknown>; reason?: string };
  toggleComponent(name: string, enabled: boolean): Record<string, unknown>;
  upsertEntity(entity: { id: string; kind?: string; components?: Record<string, unknown> }): { entity: Record<string, unknown>; receipt: Record<string, unknown> | null };
  sealAndScan(text: string, chunks?: string[] | null): Record<string, unknown>;
  listFiles(relDir?: string): Array<{ name: string; type: 'dir' | 'file'; path: string }>;
  readFileSafe(relPath: string): string;
  writeFileSafe(relPath: string, content: string): { ok: boolean; path: string; receipt: Record<string, unknown> | null };
  askHelpAgent(question: string): { answer: string; activeComponents: string[] };
  exportSnapshot(): Record<string, unknown>;
}

export function createEcsAppServer(opts?: { world?: EcsWorld | null; rootDir?: string; persist?: boolean }): {
  server: Server;
  world: EcsWorld;
};

export const ECS_MCP_TOOLS: Array<{ name: string; description: string; inputSchema: Record<string, unknown> }>;
export function createEcsMcpHandler(world: EcsWorld): (req: Record<string, unknown>) => Record<string, unknown> | null;
export function startEcsMcpServer(world: EcsWorld): void;

export const WORLD_ROOT_ID: 0;
export const COMPONENT_TYPES: readonly string[];
export const HOLD_POLICY: {
  executionAuthorized: false;
  executed: false;
  promotion: false;
  teachingAuthority: false;
  lessonTwo: 'HELD';
  autonomousExecution: 'HELD';
  mode: 'research-replay';
  testimony: true;
};
export const GENESIS_LINK: string;
export const EXPORT_TARGETS: readonly string[];
export const NODULE_IDS: readonly string[];
export const NODULE_CATALOG: Record<string, { id: string; inputs: string[]; outputs: string[] }>;
export const MERN_PG_RETRO_FORMULA: GenesisFormula;

export interface GenesisFormula {
  id: string;
  version: string;
  stack: string;
  title?: string;
  nodules: readonly string[];
  spawnRules: { maxDepth: number; maxChildren: number; autoMaterializeNodules: boolean };
  dualStore?: Record<string, string>;
  exportTargets?: readonly string[];
  policy: typeof HOLD_POLICY;
  lineage?: Record<string, unknown>;
  parameters?: Record<string, unknown>;
}

export interface ExperienceTuple {
  input: string;
  encoderRetention: Record<string, string[]>;
  droppedFeatures: Record<string, string[]>;
  prediction: string;
  sealedIndependentVerdict: string;
  actualOutcome: string;
  teacherConclusion: string;
  disagreement: boolean;
  executionAuthorized: false;
  lessonTwo: 'HELD';
}

export class ComponentStore {
  type: string;
  readonly size: number;
  assign(entityId: number, data: Record<string, unknown>): Record<string, unknown>;
  set(entityId: number, data: Record<string, unknown>): Record<string, unknown>;
  get(entityId: number): Record<string, unknown> | undefined;
  has(entityId: number): boolean;
  delete(entityId: number): boolean;
  entries(): IterableIterator<[number, Record<string, unknown>]>;
}

export interface StructuralSnapshot {
  schema: 'GENESIS-ECS/1';
  rootId: 0;
  depth: number;
  policy: { lessonTwo: 'HELD'; autonomousExecution: 'HELD'; executionAuthorized: false };
  root: { id: 0; GenesisFormula: GenesisFormula; WorldMetadata: Record<string, unknown>; ArchetypeTable: Record<string, unknown>; SystemTag: Record<string, unknown> };
  invariants: { ok: boolean; checks: Array<{ name: string; ok: boolean; detail: unknown }> };
  entities: Array<{ id: number; components: string[] }>;
  nested: Array<{ hostEntityId: number; rootId: 0; snapshot: StructuralSnapshot }>;
  previews: Array<Record<string, unknown>>;
}

export class RecursiveWorld {
  depth: number;
  parentEntityId: number | null;
  spawnCeiling: { maxDepth: number; maxChildren: number } | null;
  chain: ReceiptChain;
  lastInspection: { ok: boolean; checks: Array<{ name: string; ok: boolean; detail: unknown }> } | null;
  constructor(opts?: {
    formula?: GenesisFormulaInput;
    name?: string;
    depth?: number;
    parentEntityId?: number | null;
    origin?: string;
    restore?: Record<string, unknown> | null;
    spawnCeiling?: { maxDepth: number; maxChildren: number } | null;
  });
  store(type: string): ComponentStore;
  query(types: string[]): IterableIterator<{ id: number; components: Record<string, unknown> }>;
  registerSystem(system: { name?: string; reads: string[]; run: (world: RecursiveWorld, entities: Iterable<{ id: number; components: Record<string, unknown> }>) => unknown }): unknown;
  tick(): unknown[];
  materializeNodules(formula?: GenesisFormula): void;
  mutateFormula(patch: Record<string, unknown>): { formula: GenesisFormula; receipt: ChainEntry };
  undoFormulaMutation(priorFormula: GenesisFormula): void;
  spawnMirrorWorkspace(opts?: { name?: string; mutation?: Record<string, unknown>; autoCommit?: boolean; commit?: boolean; delayMs?: number }): PreviewState;
  editPreview(previewId: string, mutation?: Record<string, unknown>): PreviewState;
  elapsePreviewDelay(previewId: string, ms?: number): PreviewState;
  replayPreview(previewId: string): PreviewState & { wouldCommit: boolean; reason: string | null; snapshot: StructuralSnapshot | null; hostUnchanged: true; executed: false };
  commitPreview(previewId: string, opts: { operator: string }): PreviewState & { world: RecursiveWorld };
  verifyInvariants(): { ok: boolean; checks: Array<{ name: string; ok: boolean; detail: unknown }> };
  inspect(): StructuralSnapshot;
  serialize(): Record<string, unknown>;
  despawn(entityId: number): void;
  static deserialize(data: Record<string, unknown>): RecursiveWorld;
}

export interface PreviewState {
  previewId: string;
  name: string;
  status: 'preview' | 'committed';
  autoCommit: false;
  committed: boolean;
  triggered: false;
  elapsedMs: number;
  operator: string | null;
  entityId: number | null;
  proposedMutation: Record<string, unknown>;
}

export function createGenesisWorld(opts?: ConstructorParameters<typeof RecursiveWorld>[0]): RecursiveWorld;
export function spawnMirrorWorkspace(world: RecursiveWorld, opts?: Parameters<RecursiveWorld['spawnMirrorWorkspace']>[0]): PreviewState;
export function inspect(world: RecursiveWorld): StructuralSnapshot;
export type GenesisFormulaInput = Omit<GenesisFormula, 'policy'> & { policy?: GenesisFormula['policy'] };
export function normalizeFormula(input?: GenesisFormulaInput): GenesisFormula;
export function applyFormulaMutation(formula: GenesisFormula, mutation?: Record<string, unknown>): GenesisFormula;

export interface ChainEntry {
  seal: string;
  row: Record<string, unknown>;
  body: Record<string, unknown>;
}

export class ReceiptChain {
  origin: string;
  head: string;
  rows: Array<Record<string, unknown>>;
  local: boolean;
  testimony: Array<Record<string, unknown>>;
  constructor(opts?: { origin?: string });
  append(entry: { kind: string; status?: 'pass' | 'fail' | 'held' | 'recorded'; body: Record<string, unknown>; time?: string }): ChainEntry;
  boundFormulaDigest(): string | null;
  bootstrapFormulaDigest(): string | null;
  exportDrop(): Record<string, unknown>;
  static verifyDrop(drop: Record<string, unknown>): { ok: true; testimony: true; executed: false; executionAuthorized: false; lessonTwo: 'HELD'; autonomousExecution: 'HELD'; head: string; origin: string; local: false };
  importTestimony(drop: Record<string, unknown>): { imported: true; alreadyImported: boolean; ok: true; testimony: true; executed: false; executionAuthorized: false; lessonTwo: 'HELD'; autonomousExecution: 'HELD'; head: string; origin: string; local: false };
}

export class ArticleVIGuard {
  experience: ExperienceTuple | null;
  sealInitialJudgment(input: { input: unknown; prediction: string; retain?: string[] }): { article: 'VI'; seal: string; prediction: string; conclusionIncluded: false; input: string; encoderRetention: Record<string, string[]>; droppedFeatures: Record<string, string[]> };
  receiveConclusion(conclusion: string): { seal: string; received: true; conclusionIncludedInSeal: false };
  recordOutcome(actualOutcome: string): ExperienceTuple;
}

export function createArticleVIGuard(): ArticleVIGuard;
export function projectEncoder(input: unknown, opts?: { retain?: string[] }): { input: string; retained: Record<string, string[]>; dropped: Record<string, string[]> };
export function evaluateDualStore(pair: { postgres?: Record<string, unknown>; mongo?: Record<string, unknown>; outbox?: Record<string, unknown> }): { ok: boolean; violations: string[] };
export function canonical(value: unknown): string;
export function digest(value: unknown): string;
export function assertHold(policy?: Record<string, unknown>): Record<string, unknown>;

export interface NoduleReceipt {
  algorithm: 'sha256';
  digest: string;
  phase: string;
  noduleId: string;
  chain: string;
  status: string;
  lessonTwo: 'HELD';
  executionAuthorized: false;
}

export interface EcsNodule {
  id: string;
  ports: { inputs: Record<string, unknown>; outputs: Record<string, unknown> };
  readonly phase: string;
  readonly receipts: NoduleReceipt[];
  readonly chain: ReceiptChain;
  init(ctx?: Record<string, unknown>): NoduleReceipt;
  execute(input: Record<string, unknown>): { output: Record<string, unknown>; receipt: NoduleReceipt };
  health(): { ok: boolean; phase: string; id: string; lessonTwo: 'HELD'; executionAuthorized: false; autonomousExecution: 'HELD'; teachingAuthority: false; promotion: false; executed: false; mode: 'research-replay'; testimony: true; receipt: NoduleReceipt };
  mutateFormula(patch: Record<string, unknown>): { formula: { formula: GenesisFormula; receipt: ChainEntry } | null; receipt: NoduleReceipt };
  teardown(): NoduleReceipt;
}

export function createNodule(def: Record<string, unknown>, opts?: { origin?: string }): EcsNodule;
export function createRetroWorkplaceNodules(opts?: { origin?: string }): EcsNodule[] & { origin: string };
