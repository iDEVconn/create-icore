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

