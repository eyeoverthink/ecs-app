# `@eyeoverthink/ecs-app`

**Permanent, local-first ECS full-stack app studio for designers & AI agents — no IDE or boilerplate required.**

```bash
npx @eyeoverthink/ecs-app
```

- **Live Browser Preview:** https://eyeoverthink.github.io/ecs-app/
- **Built-In Composable ECS Components:**
  - `storage`: persistent `.ecs-app/world.json` entity store (never expires like a chat artifact)
  - `auth`: salted `scrypt` session auth + role checks
  - `security`: powered by [`@eyeoverthink/sva-gate`](https://www.npmjs.com/package/@eyeoverthink/sva-gate) (`StreamSealGuard` split-token PII sealing + prompt-injection scanning + pinned Ed25519 `SVA-ER/1` receipts on every mutation)
  - `workspace`: sandboxed local file browser (path-traversal blocked) + `ECS-APP/1` portable JSON export
  - `mcp`: stdio JSON-RPC 2.0 MCP server (`npx -y @eyeoverthink/ecs-app mcp`) exposing 5 tools for Claude Code, Codex, and Cursor
  - `helpAgent`: live ECS-schema-aware in-app assistant

## Architecture

The genesis-rooted runtime and the 9-nodule MERN + PostgreSQL retro workplace are specified in [docs/NODULAR_MERN_PG_GENESIS_SPEC.md](docs/NODULAR_MERN_PG_GENESIS_SPEC.md). Entity 0 carries the formula. Mirror workspaces stay in preview until an operator commits. Lesson Two and autonomous execution stay held.

## Test

```bash
npm test
```
