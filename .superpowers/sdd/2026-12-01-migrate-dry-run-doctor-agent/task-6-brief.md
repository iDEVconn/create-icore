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

