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
