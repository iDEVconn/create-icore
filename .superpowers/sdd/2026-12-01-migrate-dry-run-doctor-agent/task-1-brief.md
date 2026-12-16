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

