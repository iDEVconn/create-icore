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

