#!/usr/bin/env node
import { EcsWorld, createEcsAppServer, startEcsMcpServer } from '../src/index.js';

const cmd = process.argv[2] || 'start';
const portArgIdx = process.argv.indexOf('--port');
const port = portArgIdx !== -1 ? Number(process.argv[portArgIdx + 1]) || 4173 : Number(process.env.PORT || 4173);

if (cmd === 'mcp') {
  const world = new EcsWorld({ rootDir: process.cwd(), persist: true });
  startEcsMcpServer(world);
} else if (cmd === 'start') {
  const { server } = createEcsAppServer({ rootDir: process.cwd(), persist: true });
  server.listen(port, '127.0.0.1', () => {
    console.log(`ECS App Studio running locally at http://127.0.0.1:${port}`);
    console.log(`Persistent store: ${process.cwd()}\\.ecs-app\\world.json`);
    console.log('MCP mode: npx -y @eyeoverthink/ecs-app mcp');
  });
} else {
  console.log('Usage: ecs-app [start --port 4173 | mcp]');
}
