# ECS App Studio: demo narration (2:46)
Voice: Vaughn Scott's own cloned voice (VoiceStudio 0.5.8, OmniVoice, profile vaughn-one, id 76d0e991); see ai_tools_log.txt. Times are where each line starts/ends in the final video. Caption = burned-in text; spoken = TTS input text (phonetic respellings for clarity).

## 0:00–0:38 · Problem & live studio (local Node runtime via npx)
- **[0:04.60–0:11.43]** ECS App Studio: a local-first full-stack runtime & MCP control plane for AI agents.
  - _spoken:_ This is E.C.S. App Studio: a local-first full-stack runtime and M.C.P. control plane for A.I. agents.
- **[0:12.15–0:19.94]** AI-built apps die in chat sandboxes and temp folders: no storage, no auth, no security boundary.
  - _spoken:_ Apps that A.I. agents build usually die in a chat sandbox or a temp folder. No storage, no auth, no security boundary.
- **[0:20.66–0:29.17]** One command: npx @eyeoverthink/ecs-app starts the real Node backend on 127.0.0.1:4173.
  - _spoken:_ One command fixes that. N.P.X., eye-over-think slash E.C.S. app, starts the real Node backend on port forty-one seventy-three.
- **[0:29.90–0:37.00]** Live local Node runtime (not the offline preview). 6 live-toggleable ECS components.
  - _spoken:_ This is the live local runtime, not the offline preview, with six E.C.S. components you can toggle live.

## 0:38–1:24 · Persistent entity + SVA-Gate security & scrypt auth
- **[0:38.80–0:44.43]** Everything is an entity with components. Save the landing-hero page entity.
  - _spoken:_ Everything in the app is an entity with components. Let's save a landing hero page entity.
- **[0:44.88–0:53.92]** Written to .ecs-app/world.json on disk; the mutation mints an Ed25519 SVA-ER/1 receipt: verified.
  - _spoken:_ It's written to dot E.C.S. app, slash world dot JSON, on disk, and the mutation mints an Ed two-five-five-one-nine receipt that verifies.
- **[0:54.37–1:01.50]** Tab 2: Security & Auth. Sample text with a FAKE sk-ant- API key and an email.
  - _spoken:_ Tab two, security and auth. This sample text holds a fake Anthropic style A.P.I. key and an email address.
- **[1:01.95–1:13.33]** Seal & Scan: key → ⟦SECRET_1⟧, email → ⟦EMAIL_1⟧. audit clean: true, injection score 0, receipt verified.
  - _spoken:_ Seal secrets and scan injection. The key becomes secret one, the email becomes email one. The audit is clean, the injection score is zero, and the result carries a verified receipt.
- **[1:13.78–1:22.60]** Salted scrypt auth: sign in as designer → session token issued, role: admin.
  - _spoken:_ Auth is salted ess-crypt with a constant-time compare. Sign in as designer, and the runtime issues a session token with the admin role.

## 1:24–2:08 · Workspace export, Help Agent & MCP config
- **[1:24.80–1:29.62]** Tab 3: sandboxed workspace. Lists files inside the project root only (.ecs-app store).
  - _spoken:_ Tab three, the sandboxed workspace. It only lists files inside the project root.
- **[1:30.79–1:39.29]** Export: a portable ECS-APP/1 snapshot with public key, 6 components, entities, receipt count.
  - _spoken:_ Export gives a portable E.C.S. App slash one snapshot: the public key, all six components, every entity, and the receipt count.
- **[1:40.46–1:47.80]** Tab 4: the in-app Help Agent reads live ECS state. Ask: how do I connect over MCP?
  - _spoken:_ Tab four, the in-app help agent. It reads live E.C.S. state. Ask how to connect Claude or Codex over M.C.P.
- **[1:48.97–1:58.78]** Answer from the live runtime: MCP ENABLED, 5 tools (ecs_list_entities … ecs_help).
  - _spoken:_ It answers from the running runtime. M.C.P. is enabled, with five tools: list entities, up-sert entity, toggle component, read file, and help.
- **[1:59.95–2:06.50]** MCP client config: one server entry running npx -y @eyeoverthink/ecs-app mcp.
  - _spoken:_ And this is all an M.C.P. client needs: one server entry that runs N.P.X. dash Y, E.C.S. app, M.C.P.

## 2:08–2:46 · npm test, provenance (npm audit signatures + npmjs.com)
- **[2:08.80–2:22.02]** npm test: 4 tests (persistence, scrypt auth + ../ traversal, split-token sealing, HTTP server + MCP). 4/4 pass.
  - _spoken:_ N.P.M. test runs four tests on Node's built-in runner: persistence reload, ess-crypt auth and path traversal, split-token sealing, and the live server plus M.C.P. handler. Four of four pass.
- **[2:22.52–2:27.98]** npm audit signatures: 2 packages, verified registry signatures + verified attestations.
  - _spoken:_ N.P.M. audit signatures verifies the registry signatures and provenance attestations.
- **[2:28.48–2:38.06]** npmjs.com: v1.0.1 provenance, built and signed on GitHub Actions from commit 7143c8d.
  - _spoken:_ On N.P.M., version one point oh point one shows provenance: built and signed on GitHub Actions, from commit seven-one-four-three, C, eight, D.
- **[2:38.55–2:43.80]** ECS App Studio: one command, and your AI-built app gets a permanent home.
  - _spoken:_ E.C.S. App Studio. One command, and your A.I.-built app gets a permanent home.
