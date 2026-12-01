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

