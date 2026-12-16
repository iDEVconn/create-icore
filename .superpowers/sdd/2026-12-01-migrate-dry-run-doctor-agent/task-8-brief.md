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

