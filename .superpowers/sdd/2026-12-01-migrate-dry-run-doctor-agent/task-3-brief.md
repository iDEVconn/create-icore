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

