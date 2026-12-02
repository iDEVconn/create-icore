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

