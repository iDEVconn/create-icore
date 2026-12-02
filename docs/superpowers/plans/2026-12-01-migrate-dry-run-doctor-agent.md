# `migrate --dry-run`, `--agent` and `doctor` Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add `create-icore migrate --dry-run`, hand `ai-prompt` migrations to an installed AI agent with `--agent`, and add a read-only `create-icore doctor`.

**Architecture:** Pure, injected-effects modules (like the existing `CodemodDeps`): a flags parser, a dry-run classifier, an `agent/` folder (definitions, detect, select, prompt, invoke, hand-off) that plugs into `runMigrate` through its `ai-prompt` callback, and a `doctor/` folder of independent checks run by one runner. Git history stays the only migrate state.

**Tech Stack:** TypeScript (ESM), Node >= 22, `semver`, `kleur`, `@clack/prompts` (all already dependencies), Vitest, `node:child_process` (`execFile`/`spawn`, never a shell).

**Spec:** `docs/superpowers/specs/2026-12-01-migrate-dry-run-doctor-agent-design.md`

## Global Constraints

- Node >= 22, ESM, code under `tools/create-icore/src/`, bundled by tsup; no new runtime dependencies.
- Every process, filesystem-probe and network effect behind an injected interface; tests never spawn a real agent or bind a real port.
- Agents are launched without a shell, with default permission mode (no allow/bypass flags); the agent is told **not** to commit and **not** to run `create-icore`; `create-icore` commits `migrate: <id>`.
- The prompt is passed inline as one argument and kept **under 100,000 bytes** (a longer `diff` is truncated with a visible `(diff truncated)` note).
- Agent ids: `claude-code`, `codex`, `opencode`, `copilot`. `--agent=false` disables; unknown value is an error listing the allowed ids.
- Anything that prompts or launches an agent needs `process.stdin.isTTY && process.stdout.isTTY` and a non-win32 platform. `--agent=<id>` without that is an error (exit 1); unset `--agent` falls back to printing the instructions.
- `migrate` keeps exit code 0 when it pauses. `doctor`: exit 1 if any result is `error`, else 0.
- `--dry-run` never writes, never commits, never bumps `generatorVersion`, does not require a clean tree.
- `doctor` is read-only (no auto-fix), works from the current directory only, makes no provider/credential calls.
- Do not change today's rule that an empty plan does not bump `generatorVersion`.
- Project rules: prettier on touched files, `yarn nx run-many -t lint test build -p create-icore` green, changeset in the PR, PR base `dev`, tests named `*.unit.test.ts` in a sibling `__tests__/`.

## Review Focus

Inputs the spec implies but no obvious test would exercise; each is pinned by a test in the named task.

1. A registry entry whose `diff` is huge (hundreds of KB): the prompt stays under the cap and still starts with the instruction text (Task 5).
2. The agent exits 0 but changed nothing, or exits non-zero: never treated as applied (Task 6).
3. The commit step fails (a failing pre-commit hook): changes stay in the tree, result is `paused` (Task 6).
4. `.env` syntax a generated file can hold: CRLF line endings, `export KEY=v`, quoted values, `=` inside a value, comment lines (Task 8).
5. Redis URLs a user will actually write: `redis://:pw@host:6380/1`, `rediss://host`, no port (Task 9). And a project with no `apps/microservices` at all (auth=none, ui=none): every check skips instead of crashing (Task 7 and 8).

---

## File structure

| File                                                                                   | Responsibility                                            |
| -------------------------------------------------------------------------------------- | --------------------------------------------------------- |
| `src/migrate/agent/definitions.ts` (create)                                            | agent ids, binaries, per-agent argument builder           |
| `src/migrate/agent/detect.ts` (create)                                                 | find usable installed agents                              |
| `src/migrate/agent/select.ts` (create)                                                 | flag/TTY/prompt policy, returns the chosen agent or none  |
| `src/migrate/agent/prompt.ts` (create)                                                 | build the prompt text, enforce the size cap               |
| `src/migrate/agent/invoke.ts` (create)                                                 | spawn the agent interactively                             |
| `src/migrate/agent/handoff.ts` (create)                                                | the `ai-prompt` callback: invoke, review, confirm, commit |
| `src/migrate/flags.ts` (create)                                                        | `parseMigrateFlags`                                       |
| `src/migrate/dry-run.ts` (create)                                                      | classify and format the dry-run                           |
| `src/migrate/run.ts`, `migrate-cli.ts`, `migrate-deps.ts`, `plan.ts` (modify)          | callback contract, wiring, git helpers, shared axes       |
| `src/doctor/{types,run,format,doctor-cli,doctor-deps}.ts` (create)                     | runner, report, CLI, real probes                          |
| `src/doctor/checks/{node,blueprint,deps,env,secret,ports,redis,generator}.ts` (create) | one check each                                            |
| `src/cli.ts` (modify)                                                                  | dispatch `doctor`                                         |
| `scripts/smoke-scaffold.mjs` (modify)                                                  | run `doctor` on a fresh project                           |

---

### Task 1: Agent definitions and detection

**Files:**

- Create: `tools/create-icore/src/migrate/agent/definitions.ts`, `detect.ts`
- Test: `tools/create-icore/src/migrate/agent/__tests__/detect.unit.test.ts`, `definitions.unit.test.ts`

**Interfaces:**

- Produces:

```ts
export const AGENT_IDS = ['claude-code', 'codex', 'opencode', 'copilot'] as const;
export type AgentId = (typeof AGENT_IDS)[number];
export interface AgentDefinition {
  id: AgentId;
  displayName: string;
  binary: string;
  versionOutputPrefix?: string;
  buildArgs(prompt: string): string[];
}
export const AGENT_DEFINITIONS: readonly AgentDefinition[];
export interface InstalledAgent {
  def: AgentDefinition;
  path: string;
}
export interface DetectDeps {
  which(binary: string): Promise<string | null>;
  versionOutput(path: string): Promise<string>;
}
export function detectInstalledAgents(
  deps: DetectDeps,
  defs?: readonly AgentDefinition[],
): Promise<InstalledAgent[]>;
export function createDetectDeps(env?: NodeJS.ProcessEnv): DetectDeps;
```

- [ ] **Step 1: Write the failing tests.** `definitions.unit.test.ts`: `buildArgs('P')` is `['P']` for `claude-code` and `codex`, `['--prompt','P']` for `opencode`, `['--interactive','P']` for `copilot`; `AGENT_DEFINITIONS.map(d=>d.id)` equals `AGENT_IDS`; only `copilot` has `versionOutputPrefix === 'GitHub Copilot CLI '`. `detect.unit.test.ts`: with a fake `which` returning paths for `claude` and `copilot` only and a `versionOutput` giving `'copilot 2.0 (AWS)'`, `detectInstalledAgents` returns just `claude-code` (copilot rejected by prefix); with `'GitHub Copilot CLI 1.0.6'` it returns both; a `createDetectDeps({PATH: dir})` test creates an executable file `claude` and a non-executable `codex` in a temp dir and expects `which('claude')` to be that path and `which('codex')` to be `null`.
- [ ] **Step 2: Run** `cd tools/create-icore && npx vitest run src/migrate/agent` — Expected: FAIL (modules missing).
- [ ] **Step 3: Implement** the two files per the Interfaces. Argument forms: claude-code and codex take the prompt as the positional initial message, opencode `--prompt`, copilot `--interactive` (the forms were checked: `claude [prompt]` and `opencode --prompt` against the installed CLIs' `--help`; codex and copilot follow `nx@24.1.0` `agentic/master/invocations.js`, which is where those two flags come from since neither is installed here). `createDetectDeps.which` walks `env.PATH`, accepts a regular file with the execute bit, no shell; `versionOutput` runs `execFile(path, ['--version'])` and returns stdout, returning `''` on error. `detectInstalledAgents` calls `versionOutput` only for definitions with a `versionOutputPrefix`.
- [ ] **Step 4: Run** the same command — Expected: PASS.
- [ ] **Step 5: Commit** `git add tools/create-icore/src/migrate/agent && git commit -m "feat(create-icore): agent definitions and detection"`.

---

### Task 2: Flags and the `ai-prompt` callback contract

**Files:**

- Create: `tools/create-icore/src/migrate/flags.ts`
- Modify: `tools/create-icore/src/migrate/run.ts`, `migrate-cli.ts` (use the new parser; behaviour unchanged for `--to`)
- Test: `tools/create-icore/src/migrate/__tests__/flags.unit.test.ts`, extend `run.unit.test.ts`

**Interfaces:**

- Consumes: `AgentId`, `AGENT_IDS` (Task 1).
- Produces:

```ts
export interface MigrateFlags {
  to?: string;
  dryRun: boolean;
  agent?: AgentId | false;
}
export function parseMigrateFlags(argv: string[]): MigrateFlags;
// run.ts
export type AiPromptOutcome = 'applied' | 'paused';
// runMigrate's onAiPrompt: (entry: RegistryEntry) => void | AiPromptOutcome | Promise<void | AiPromptOutcome>
```

- [ ] **Step 1: Write the failing tests.** `flags.unit.test.ts`: `[]` → `{dryRun:false}`; `['--dry-run']` → `dryRun:true`; `['--to=latest']` → `to:'latest'`; `['--agent=codex']` → `agent:'codex'`; `['--agent=false']` → `agent:false`; `['--agent=nope']` throws an error whose message contains `claude-code, codex, opencode, copilot`; `['--agent']` (no value) throws `/--agent expects/`; `['--continue']` is accepted and ignored. `run.unit.test.ts`: when `onAiPrompt` resolves `'applied'` for the first of two entries (`ai-prompt` then `codemod`), `runMigrate` runs the codemod and returns `'completed'`; resolving `'paused'`, returning `undefined`, or returning nothing keeps today's behaviour (`'paused'`, later entries untouched).
- [ ] **Step 2: Run** `npx vitest run src/migrate` — Expected: FAIL.
- [ ] **Step 3: Implement** `parseMigrateFlags` (replace the private one in `migrate-cli.ts`) and change `runMigrate`'s loop: `const outcome = await onAiPrompt(entry); if (outcome === 'applied') continue; return 'paused';`.
- [ ] **Step 4: Run** `npx vitest run src/migrate` — Expected: PASS, existing tests included.
- [ ] **Step 5: Commit** `git commit -m "feat(create-icore): migrate flags and ai-prompt outcome"`.

---

### Task 3: `migrate --dry-run`

**Files:**

- Create: `tools/create-icore/src/migrate/dry-run.ts`
- Modify: `tools/create-icore/src/migrate/migrate-cli.ts`
- Test: `tools/create-icore/src/migrate/__tests__/dry-run.unit.test.ts`, extend `migrate-cli.unit.test.ts`

**Interfaces:**

- Consumes: `computePlan`, `isApplied`, `parseMigrateFlags`.
- Produces:

```ts
export type DryRunStatus = 'applied' | 'would-run' | 'would-pause' | 'after-pause';
export interface DryRunRow {
  entry: RegistryEntry;
  status: DryRunStatus;
}
export function classifyPlan(plan: RegistryEntry[], applied: ReadonlySet<string>): DryRunRow[];
export function formatDryRun(
  rows: DryRunRow[],
  opts: { currentVersion: string; targetVersion: string; agent?: AgentId },
): string[];
```

- [ ] **Step 1: Write the failing tests.** `classifyPlan` over `[codemod A (applied), ai-prompt B, codemod C, ai-prompt D]` returns statuses `applied, would-pause, after-pause, after-pause`; over `[codemod X]` returns `would-run`. `formatDryRun` lines contain each id, version, kind and affected glob, the text `after the pause`, and with `agent:'claude-code'` the text `claude-code` on the would-pause row; an empty rows array yields a single line containing `Already up to date`. In `migrate-cli.unit.test.ts` add: with a **dirty** working tree and a pending codemod, `runMigrateCli(['--dry-run'], …)` resolves without throwing, makes no new commit (same `git rev-parse HEAD` before and after), leaves `blueprint.json` byte-identical, and does not run the codemod.
- [ ] **Step 2: Run** `npx vitest run src/migrate` — Expected: FAIL.
- [ ] **Step 3: Implement** `dry-run.ts` (iterate in plan order with a `pausedSeen` flag: applied stays `applied`; otherwise after a pause `after-pause`; `codemod` → `would-run`; `ai-prompt` → `would-pause` and set the flag). In `runMigrateCli`, after computing the plan and before `runMigrate`, `if (flags.dryRun)`: ask `isApplied` per entry, print `formatDryRun(...)` through `p.log`/`p.outro`, return. No clean-tree check, no deps writes.
- [ ] **Step 4: Run** `npx vitest run src/migrate` — Expected: PASS.
- [ ] **Step 5: Commit** `git commit -m "feat(create-icore): migrate --dry-run"`.

---

### Task 4: Agent selection

**Files:**

- Create: `tools/create-icore/src/migrate/agent/select.ts`
- Test: `tools/create-icore/src/migrate/agent/__tests__/select.unit.test.ts`

**Interfaces:**

- Consumes: `InstalledAgent`, `AgentId`.
- Produces:

```ts
export type NoAgentReason =
  'disabled' | 'no-tty' | 'unsupported-platform' | 'none-installed' | 'declined';
export type AgentSelection =
  { kind: 'none'; reason: NoAgentReason } | { kind: 'agent'; agent: InstalledAgent };
export interface SelectDeps {
  isInteractive: boolean;
  platform: NodeJS.Platform;
  detect(): Promise<InstalledAgent[]>;
  choose(agents: InstalledAgent[]): Promise<InstalledAgent | null>;
}
export function selectAgent(
  flag: AgentId | false | undefined,
  deps: SelectDeps,
): Promise<AgentSelection>;
export function createSelectDeps(): SelectDeps; // real: process.stdin/stdout isTTY, process.platform, detectInstalledAgents(createDetectDeps()), a @clack/prompts select (agents + "No, print the instructions")
```

- [ ] **Step 1: Write the failing tests** (fake `SelectDeps`, `choose` as a spy): flag `false` → `none/disabled`, `detect` and `choose` not called; unset + `isInteractive:false` → `none/no-tty`; unset + `platform:'win32'` → `none/unsupported-platform`; flag `'codex'` + not interactive → rejects `/interactive terminal/`; flag `'codex'` + win32 → rejects the same; flag `'codex'` + interactive + not detected → rejects `/not installed or not usable/`; flag `'claude-code'` + detected → `agent` without calling `choose`; unset + nothing detected → `none/none-installed` without calling `choose`; unset + detected, `choose` returns an agent → `agent`; `choose` returns `null` → `none/declined`.
- [ ] **Step 2: Run** `npx vitest run src/migrate/agent` — Expected: FAIL.
- [ ] **Step 3: Implement** `selectAgent` with the rule order: `false` first, then platform/TTY (error when a specific id was requested, `none` otherwise), then detect, then flag or prompt. `createSelectDeps` is the only part that touches `process` and clack; keep it free of logic.
- [ ] **Step 4: Run** — Expected: PASS.
- [ ] **Step 5: Commit** `git commit -m "feat(create-icore): agent selection policy"`.

---

### Task 5: Prompt text and agent invocation

**Files:**

- Create: `tools/create-icore/src/migrate/agent/prompt.ts`, `invoke.ts`
- Test: `tools/create-icore/src/migrate/agent/__tests__/prompt.unit.test.ts`, `invoke.unit.test.ts`

**Interfaces:**

- Consumes: `RegistryEntry`, `InstalledAgent`.
- Produces:

```ts
export const MAX_PROMPT_BYTES = 100_000;
export function buildAgentPrompt(entry: RegistryEntry): string;
export interface InvokeResult {
  exitCode: number | null;
}
export function invokeAgent(
  agent: InstalledAgent,
  prompt: string,
  projectDir: string,
): Promise<InvokeResult>;
```

- [ ] **Step 1: Write the failing tests.** `prompt.unit.test.ts`: the prompt contains the entry `id`, `description` and `diff`; contains the three instructions (`Do not commit`, `Do not run create-icore`, adapt to local customization); begins with a letter (never `-`, which a CLI could read as a flag); for an entry with a 500,000-character `diff`, `Buffer.byteLength(prompt) <= MAX_PROMPT_BYTES`, it still starts with the instruction text and contains `(diff truncated)`; multi-byte text (a `diff` of `'é'.repeat(200000)`) is also within the byte cap. `invoke.unit.test.ts`: with a temp executable script as the agent (`#!/bin/sh` writing `"$1"` to a file in `$PWD`, exit 0), `invokeAgent` resolves `{exitCode:0}` with `cwd` equal to the project dir and the file containing the prompt passed through `buildArgs`; a script exiting 3 resolves `{exitCode:3}`; a path that does not exist rejects.
- [ ] **Step 2: Run** `npx vitest run src/migrate/agent` — Expected: FAIL.
- [ ] **Step 3: Implement.** `buildAgentPrompt`: fixed instruction block first, then `Migration: <id>`, description, then the diff; truncate the diff on a UTF-8 boundary so the whole string fits `MAX_PROMPT_BYTES` and append `\n(diff truncated)`. `invokeAgent`: `spawn(agent.path, agent.def.buildArgs(prompt), { cwd: projectDir, stdio: 'inherit' })`, no `shell`, resolve on `close` with the code, reject on `error`.
- [ ] **Step 4: Run** — Expected: PASS.
- [ ] **Step 5: Commit** `git commit -m "feat(create-icore): agent prompt and invocation"`.

---

### Task 6: Hand-off and wiring into `migrate`

**Files:**

- Create: `tools/create-icore/src/migrate/agent/handoff.ts`
- Modify: `tools/create-icore/src/migrate/migrate-deps.ts` (add `createHandoffDeps`), `migrate-cli.ts`
- Test: `tools/create-icore/src/migrate/agent/__tests__/handoff.unit.test.ts`, extend `migrate-e2e.unit.test.ts`

**Interfaces:**

- Consumes: `selectAgent`/`AgentSelection`, `buildAgentPrompt`, `invokeAgent`, `AiPromptOutcome`.
- Produces:

```ts
export interface HandoffDeps {
  invoke(agent: InstalledAgent, prompt: string, projectDir: string): Promise<InvokeResult>;
  isTreeClean(projectDir: string): Promise<boolean>;
  statusShort(projectDir: string): Promise<string>; // git status --short, includes untracked
  diffStat(projectDir: string): Promise<string>; // git diff --stat
  confirm(message: string): Promise<boolean>;
  commit(projectDir: string, message: string): Promise<void>; // git add -A + git commit, may throw
  log(line: string): void;
}
export function createAiPromptHandler(opts: {
  projectDir: string;
  select(): Promise<AgentSelection>;
  deps: HandoffDeps;
  printInstructions(entry: RegistryEntry): void;
}): (entry: RegistryEntry) => Promise<AiPromptOutcome>;
export function createHandoffDeps(): HandoffDeps; // real: git via execFile, clack confirm, invokeAgent
// migrate-cli.ts: runMigrateCli(argv, projectDir?, packageRoot?, overrides?: { select?: () => Promise<AgentSelection>; handoff?: HandoffDeps })
```

- [ ] **Step 1: Write the failing tests** (`handoff.unit.test.ts`, fake deps as spies): `select` is called once across two entries (memoized); `none` selection → `printInstructions` called, returns `'paused'`, `invoke` not called; agent + exit 0 + dirty tree + `confirm` true → `statusShort` and `diffStat` shown via `log`, `commit` called with `(projectDir, 'migrate: <id>')`, returns `'applied'`; **agent exits 0 but tree clean → `'paused'`, `commit` not called, a log line says nothing changed**; **agent exit code 2 → `'paused'`, `commit` not called**; `confirm` false → `'paused'`, `commit` not called, changes left; **`commit` rejects (hook failure) → `'paused'`, the error message is logged**; the prompt given to `invoke` equals `buildAgentPrompt(entry)`. Extend `migrate-e2e.unit.test.ts`: temp git repo + registry with one `ai-prompt` entry + a fake agent script that writes `changed.txt`; `runMigrateCli([], dir, pkgRoot, { select: async () => ({ kind:'agent', agent }), handoff: { ...createHandoffDeps(), confirm: async () => true } })` leaves a commit whose subject is exactly `migrate: <id>`, the file committed, `generatorVersion` bumped; the same with an agent script that changes nothing leaves no new commit and `generatorVersion` unchanged.
- [ ] **Step 2: Run** `npx vitest run src/migrate` — Expected: FAIL.
- [ ] **Step 3: Implement** per the Interfaces and spec §Agent hand-off. In `runMigrateCli`: parse flags; build `select` as `() => selectAgent(flags.agent, createSelectDeps())` unless overridden; `runMigrate(..., createAiPromptHandler({...}))`; an `--agent=<id>` error from `selectAgent` propagates (exit 1 via `cli.ts`'s existing catch). The existing pause output (`printAiPromptInstructions`) is passed as `printInstructions`. In `--dry-run`, an explicit `--agent=<id>` is shown on the would-pause row without calling `select`.
- [ ] **Step 4: Run** `npx vitest run src/migrate` — Expected: PASS.
- [ ] **Step 5: Commit** `git commit -m "feat(create-icore): hand ai-prompt migrations to an agent"`.

---

### Task 7: Doctor core, CLI and the first checks

**Files:**

- Create: `tools/create-icore/src/doctor/types.ts`, `run.ts`, `format.ts`, `doctor-cli.ts`, `doctor-deps.ts`, `checks/node.ts`, `checks/blueprint.ts`, `checks/deps.ts`
- Modify: `tools/create-icore/src/cli.ts`
- Test: `tools/create-icore/src/doctor/__tests__/{run,format,node,blueprint,deps}.unit.test.ts`

**Interfaces:**

- Produces:

```ts
export type Level = 'ok' | 'warn' | 'error';
export interface CheckResult {
  id: string;
  level: Level;
  message: string;
  hint?: string;
}
export interface DoctorDeps {
  nodeVersion: string;
  installedVersion: string;
  which(binary: string): Promise<string | null>;
  tcpOpen(host: string, port: number, timeoutMs: number): Promise<boolean>;
  registry(): Promise<RegistryFile>;
  isApplied(id: string, projectDir: string): Promise<boolean>;
  latestPublished(): Promise<string | null>;
}
export interface CheckContext {
  projectDir: string;
  blueprint: BlueprintJson;
}
export type Check = (ctx: CheckContext, deps: DoctorDeps) => Promise<CheckResult[]>;
export function runDoctor(
  projectDir: string,
  deps: DoctorDeps,
  checks?: Check[],
): Promise<CheckResult[]>;
export function formatReport(results: CheckResult[]): string[];
export function exitCodeFor(results: CheckResult[]): 0 | 1;
export function runDoctorCli(
  argv: string[],
  projectDir?: string,
  deps?: DoctorDeps,
): Promise<number>;
export function createDoctorDeps(): DoctorDeps;
export const checkNode: Check;
export const checkDependencies: Check;
export function loadBlueprint(projectDir: string): Promise<BlueprintJson | null>;
```

- [ ] **Step 1: Write the failing tests.** `run`: with no `blueprint.json`, `runDoctor` returns an `error` result whose message contains `not a create-icore project` and does **not** run the other checks (a spy check is never called) except Node (still reported); with a blueprint every check runs in order and a check that throws is reported as an `error` result naming the check, not a crash. `format`: lines grouped by level with the hint on the next line; `exitCodeFor([])` is 0, with a `warn` only 0, with an `error` 1. `node`: `nodeVersion:'20.1.0'` → `error` containing `22`; `'24.1.0'` with `.nvmrc` `v22` → `warn`; `.nvmrc` absent → no warn; matching → `ok`. `blueprint`: unparsable JSON → `error`; a blueprint missing `ai`/`host` (older schema) loads without error. `deps`: missing `node_modules` → `error` with hint to install; present → `ok`; `which` returning `null` for the blueprint's package manager → `warn`.
- [ ] **Step 2: Run** `npx vitest run src/doctor` — Expected: FAIL.
- [ ] **Step 3: Implement** the types, runner (wraps each check in try/catch), formatter (kleur colours, plain text when `NO_COLOR`/not a TTY), `runDoctorCli` (prints the report, returns the code, rejects unknown flags none needed), `createDoctorDeps` (real probes: `process.versions.node`, installed CLI version from `readSelfVersion`, PATH `which` reusing Task 1's walker, `net.connect` with a timeout for `tcpOpen`, registry via `loadRegistry` (export it from `migrate/migrate-cli.ts`, where it is private today), `isApplied` from `migrate/state.ts`, `latestPublished` reusing the 1.5 s npm lookup in `lib/prompts.ts`: export `fetchLatestVersion` from there). In `src/cli.ts` add `if (process.argv[2] === 'doctor') { process.exitCode = await runDoctorCli(process.argv.slice(3)); return; }` next to `migrate`.
- [ ] **Step 4: Run** `npx vitest run src/doctor` — Expected: PASS.
- [ ] **Step 5: Commit** `git commit -m "feat(create-icore): doctor core and base checks"`.

---

### Task 8: Doctor env files and `AUTH_TCP_SECRET`

**Files:**

- Create: `tools/create-icore/src/doctor/checks/env.ts`, `secret.ts`, `env-parse.ts`
- Test: `tools/create-icore/src/doctor/__tests__/{env-parse,env,secret}.unit.test.ts`

**Interfaces:**

- Produces:

```ts
export function parseEnv(text: string): Map<string, string>;
export function envDirs(projectDir: string): Promise<string[]>; // root, apps/api, apps/microservices/* that have a .env.example
export function readEnv(dir: string): Promise<Map<string, string> | null>; // the .env next to it, null if missing
export const checkEnvFiles: Check;
export const checkAuthSecret: Check;
```

- [ ] **Step 1: Write the failing tests.** `parseEnv`: `'A=1\r\nB="x y"\nC=\'q\'\nexport D=4\n# c\n\nE=https://h?a=b&c=d\nF=\n'` → A `1`, B `x y`, C `q`, D `4`, E the full URL with its `=`, F `''`, no `# c` key. `env`: a temp project with `apps/api/.env.example` (`SUPABASE_URL=https://<your-project-ref>.supabase.co`, `OPT=`) and a missing `.env` → `error` naming the file; with `.env` holding the placeholder value → `warn` for `SUPABASE_URL`, nothing for `OPT` (empty in the example); with a real value → `ok`; a project with **no `apps/microservices` directory** and only `apps/api` works; a project with no `.env.example` anywhere yields no results (skip). `secret`: no `apps/microservices/auth` directory → no results; both `.env` empty → `warn` containing `production`; values differ → `warn` containing `must match`; equal and non-empty → `ok`.
- [ ] **Step 2: Run** `npx vitest run src/doctor` — Expected: FAIL.
- [ ] **Step 3: Implement.** `parseEnv` line-based, strips surrounding matching quotes, splits on the first `=` only, ignores comments and blank lines, tolerates `\r`. A value counts as a placeholder when it matches `/<[^>]+>/`. `checkEnvFiles` follows the spec table row exactly. `checkAuthSecret` compares `apps/api/.env` and `apps/microservices/auth/.env`.
- [ ] **Step 4: Run** — Expected: PASS.
- [ ] **Step 5: Commit** `git commit -m "feat(create-icore): doctor env and auth secret checks"`.

---

### Task 9: Doctor ports and Redis

**Files:**

- Create: `tools/create-icore/src/doctor/checks/ports.ts`, `redis.ts`
- Test: `tools/create-icore/src/doctor/__tests__/{ports,redis}.unit.test.ts`

**Interfaces:**

- Consumes: `readEnv`, `DoctorDeps.tcpOpen`.
- Produces:

```ts
export const checkPorts: Check;
export function parseRedisUrl(url: string): { host: string; port: number } | null;
export const checkRedis: Check;
```

- [ ] **Step 1: Write the failing tests.** `ports`: `apps/api/.env` `API_PORT=3001` and `apps/microservices/auth/.env` `AUTH_PORT=4001` with a fake `tcpOpen` true for 3001 → one `warn` naming 3001 and mentioning `dev server`; all false → `ok`; a microservice `.env` with `MINIO_PORT=9000` (an external service, not a port the project binds) is **not** probed; `AUTH_PORT` appearing in both `apps/api/.env` and the auth `.env` is probed once. `parseRedisUrl`: `redis://localhost:6379` → `{localhost,6379}`; `redis://:pw@host:6380/1` → `{host,6380}`; `rediss://h` → `{h,6379}`; `not a url` → `null`. `redis`: blueprint `host:'cloudflare'` → no results; `SESSION_STORE=memory` and transport `tcp`, jobs `none` → no results; `SESSION_STORE` unset (default redis) with `SESSION_REDIS_URL=redis://localhost:6379` and `tcpOpen` false → `warn` containing `6379`; open → `ok`; `jobs:'bullmq'` and, separately, blueprint `transport:'redis'` each make Redis needed even with `SESSION_STORE=memory`.
- [ ] **Step 2: Run** `npx vitest run src/doctor` — Expected: FAIL.
- [ ] **Step 3: Implement.** Probed ports: `API_PORT` from `apps/api/.env` plus, from each `apps/microservices/<d>/.env`, only keys `AUTH_PORT|UPLOAD_PORT|NOTES_PORT|PAYMENT_PORT|AI_PORT|JOBS_PORT`; dedupe by number; host `127.0.0.1`, 1000 ms. Redis needed per the spec row; URL keys `SESSION_REDIS_URL` plus any `*_REDIS_URL` found in the `.env` files; `parseRedisUrl` via `new URL`, default port 6379.
- [ ] **Step 4: Run** — Expected: PASS.
- [ ] **Step 5: Commit** `git commit -m "feat(create-icore): doctor port and redis checks"`.

---

### Task 10: Doctor generator version

**Files:**

- Create: `tools/create-icore/src/doctor/checks/generator.ts`
- Modify: `tools/create-icore/src/migrate/plan.ts` (add and export `projectAxesFromBlueprint`, `highestVersion`), `migrate-cli.ts` (import them, remove its local copies; behaviour unchanged)
- Test: `tools/create-icore/src/doctor/__tests__/generator.unit.test.ts`, extend `plan.unit.test.ts`

**Interfaces:**

- Produces:

```ts
export function projectAxesFromBlueprint(b: BlueprintJson): Record<string, string>; // same mapping migrate-cli used (api defaults to 'rest')
export function highestVersion(registry: RegistryFile): string;
export const checkGeneratorVersion: Check;
```

- [ ] **Step 1: Write the failing tests.** `plan.unit.test.ts`: `projectAxesFromBlueprint` gives `api:'rest'` for a blueprint without `api`; `highestVersion` of an empty registry is `'0.0.0'`. `generator.unit.test.ts` (fake `registry`, `isApplied`, `installedVersion`, `latestPublished`): one applicable, unapplied entry → `warn` containing `1 migration` and `create-icore migrate`; the same entry applied (`isApplied` true) → `ok`; an entry for another axis (`payment:paypal` on a `payment:none` project) → `ok`; **a project whose `generatorVersion` is behind but nothing is pending → `ok`** (not drift); `generatorVersion` newer than `installedVersion` → `warn` to update the CLI; `latestPublished` returning a newer version → `warn`, returning `null` (offline) → no extra result.
- [ ] **Step 2: Run** `npx vitest run src/doctor src/migrate` — Expected: FAIL.
- [ ] **Step 3: Implement** the shared helpers in `plan.ts`, switch `migrate-cli.ts` to them, and the check: pending = `computePlan(registry, generatorVersion ?? '0.0.0', highestVersion(registry), axes)` filtered by `!(await deps.isApplied(id, projectDir))`.
- [ ] **Step 4: Run** `npx vitest run src/doctor src/migrate` — Expected: PASS (migrate behaviour unchanged).
- [ ] **Step 5: Commit** `git commit -m "feat(create-icore): doctor generator version check"`.

---

### Task 11: Smoke, docs, changeset

**Files:**

- Modify: `tools/create-icore/scripts/smoke-scaffold.mjs`, `tools/create-icore/README.md`, `docs/runbooks/authoring-a-migration.md`, `docs/runbooks/scaffold-smoke-tests.md`, `AGENTS.md`
- Create: `.changeset/migrate-dry-run-doctor-agent.md` (`@idevconn/create-icore: minor`)

**Interfaces:**

- Consumes: the built `tools/create-icore/dist/cli.js` (`doctor` subcommand, exit code 0/1).

- [ ] **Step 1: Smoke.** In install mode, after the generated project's tests and before the boot phase, run `node <cliRoot>/dist/cli.js doctor` with `cwd` the project; fail the smoke on a non-zero exit, print the report either way. Warnings are allowed.
- [ ] **Step 2: Verify** with the real install smoke: `node tools/create-icore/scripts/smoke-scaffold.mjs --auth=supabase --db=supabase --upload=none --payment=none --jobs=none --example=notes --transport=tcp --ui=shadcn --session=memory --pm=yarn --mode=install --run --run-seconds=90 --projects=shared,firebase-admin,auth,upload,notes,jobs,payment,ai-orchestrator,api,client --services=api,auth,upload,notes,jobs,payment,ai-orchestrator`. Ports 3001 and 4001 must be free. Expected: `doctor` exit 0 then `✓ smoke OK`. If `doctor` reports an `error` on the fresh project, fix the check (a fresh project must be healthy), not the smoke.
- [ ] **Step 3: Docs.** README: the `migrate` flags (`--dry-run`, `--agent`) and a `doctor` section with the check list; `authoring-a-migration.md`: what a user now sees for an `ai-prompt` entry; `scaffold-smoke-tests.md`: the doctor step; `AGENTS.md` Testing/Important: the agent hand-off rule (agent never commits, `create-icore` commits `migrate: <id>`). Changeset body one line.
- [ ] **Step 4: Verify the whole project.** `npx prettier --write` on touched files, then `NX_DAEMON=false NX_ISOLATE_PLUGINS=false yarn nx run-many -t lint test build -p create-icore` — Expected: green. Re-run `node tools/create-icore/scripts/snapshot-templates.mjs` first and confirm `git status` shows no template drift.
- [ ] **Step 5: Commit** `git commit -m "feat(create-icore): doctor in smoke, docs and changeset"`, then push the branch and open the PR to `dev`.
