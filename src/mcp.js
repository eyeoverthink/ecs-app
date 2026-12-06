// Stdio JSON-RPC 2.0 MCP Server for @eyeoverthink/ecs-app.
import readline from 'node:readline';
import fs from 'node:fs';

const PKG_VERSION = JSON.parse(fs.readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version;

export const ECS_MCP_TOOLS = [
  {
    name: 'ecs_list_entities',
    description: 'List all persistent entities and active ECS components in the local ECS App Studio.',
    inputSchema: { type: 'object', properties: {} },
  },
  {
    name: 'ecs_upsert_entity',
    description: 'Create or update a persistent ECS entity and mint a signed SVA-ER/1 receipt.',
    inputSchema: {
      type: 'object',
      required: ['id'],
      properties: {
        id: { type: 'string' },
        kind: { type: 'string' },
        components: { type: 'object' },
      },
    },
  },
  {
    name: 'ecs_toggle_component',
    description: 'Enable or disable an ECS component (storage, auth, security, workspace, mcp, helpAgent).',
    inputSchema: {
      type: 'object',
      required: ['name', 'enabled'],
      properties: {
        name: { type: 'string' },
        enabled: { type: 'boolean' },
      },
    },
  },
  {
    name: 'ecs_read_file',
    description: 'Read a file safely inside the sandboxed workspace root (blocks path traversal).',
    inputSchema: {
      type: 'object',
      required: ['path'],
      properties: { path: { type: 'string' } },
    },
  },
  {
    name: 'ecs_help',
    description: 'Ask the live ECS-aware in-app help agent about components, routes, MCP, or export.',
    inputSchema: {
      type: 'object',
      required: ['question'],
      properties: { question: { type: 'string' } },
    },
  },
];

export function createEcsMcpHandler(world) {
  return (req) => {
    if (!req || req.jsonrpc !== '2.0') {
      return { jsonrpc: '2.0', id: req?.id ?? null, error: { code: -32600, message: 'Invalid JSON-RPC 2.0 request' } };
    }
    if (req.method === 'notifications/initialized') return null;

    if (req.method === 'initialize') {
      return {
        jsonrpc: '2.0',
        id: req.id,
        result: {
          protocolVersion: '2024-11-05',
          capabilities: { tools: {} },
          serverInfo: { name: '@eyeoverthink/ecs-app', version: PKG_VERSION },
        },
      };
    }

    if (req.method === 'tools/list') {
      return { jsonrpc: '2.0', id: req.id, result: { tools: ECS_MCP_TOOLS } };
    }

    if (req.method === 'tools/call') {
      const { name, arguments: args = {} } = req.params || {};
      try {
        let data;
        if (name === 'ecs_list_entities') data = { components: world.components, entities: world.entities };
        else if (name === 'ecs_upsert_entity') data = world.upsertEntity(args);
        else if (name === 'ecs_toggle_component') data = world.toggleComponent(args.name, args.enabled);
        else if (name === 'ecs_read_file') data = { path: args.path, content: world.readFileSafe(args.path) };
        else if (name === 'ecs_help') data = world.askHelpAgent(args.question);
        else return { jsonrpc: '2.0', id: req.id, error: { code: -32601, message: `Unknown tool: ${name}` } };

        return {
          jsonrpc: '2.0',
          id: req.id,
          result: { content: [{ type: 'text', text: JSON.stringify(data, null, 2) }] },
        };
      } catch (err) {
        return {
          jsonrpc: '2.0',
          id: req.id,
          result: { isError: true, content: [{ type: 'text', text: err instanceof Error ? err.message : String(err) }] },
        };
      }
    }

    return { jsonrpc: '2.0', id: req.id ?? null, error: { code: -32601, message: `Method not found: ${req.method}` } };
  };
}

export function startEcsMcpServer(world, input = process.stdin, output = process.stdout) {
  const handle = createEcsMcpHandler(world);
  const rl = readline.createInterface({ input, crlfDelay: Infinity });
  rl.on('line', (line) => {
    const trimmed = line.trim();
    if (!trimmed) return;
    try {
      const res = handle(JSON.parse(trimmed));
      if (res) output.write(JSON.stringify(res) + '\n');
    } catch {
      output.write(JSON.stringify({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } }) + '\n');
    }
  });
}
