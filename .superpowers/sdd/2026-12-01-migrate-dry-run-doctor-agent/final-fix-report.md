# Final fix wave: report

Branch `feature/migrate-dry-run-doctor-agent`. Commits:

- `95530db` fix(create-icore): doctor jobs env fallback, port skip, summary
- `f675c3b` fix(create-icore): strict migrate flags and clearer agent pauses
- `fd019e0` docs(create-icore): exact migrate subject, untracked files, doctor notes

Not pushed. Trailer used: `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>` (the model actually doing the work; the brief suggested a Sonnet line, the session's attribution reminder says Opus).

TDD: every new or changed test below was written first and run red (29 migrate failures + 7 doctor failures on the first run, each failing for the expected reason: missing behaviour, not a typo), then the fix made them green.

Final: `npx vitest run src/doctor src/migrate` (from `tools/create-icore`) -> `Test Files 26 passed (26)`, `Tests 186 passed (186)`.
`NX_DAEMON=false NX_ISOLATE_PLUGINS=false yarn nx run-many -t lint test build -p create-icore` -> `5 tasks: 5 succeeded`.
`npx prettier --write` + `--check` on all 23 touched files -> `All matched files use Prettier code style!`

## C1. doctor false ERROR on `--jobs=bullmq`

`src/doctor/checks/env.ts`: new `ROOT_ENV_FALLBACK_SERVICES = ['jobs']` with a comment citing `apps/microservices/jobs/src/app/app.module.ts:10-13`. For `apps/microservices/<name>` in that list with no own `.env`: one `ok` result "`apps/microservices/jobs has no .env of its own and reads the root .env`", no error. Root, `apps/api` and every other service still `error`. A jobs `.env` that exists is checked as usual. Doctor-side only; scaffold untouched.
Spec "Env files" row: one sentence added.
Tests (`src/doctor/__tests__/env.unit.test.ts`): "a jobs service without its own .env reads the root .env: ok note, no error" (red before, green after); "a jobs service with its own .env is checked as usual"; "the same shape for auth is still an error". Real proof: smoke below.

## I1. Unknown migrate flags

`src/migrate/flags.ts`: any argument that is not `--to=...`, `--dry-run`, `--agent[=...]` or `--continue` throws `Unknown migrate argument "<arg>". Accepted flags: --to=<version|latest>, --dry-run, --agent=<id|false>, --continue.` This covers `--dry-run=<anything>` (no value allowed), `--dryrun`, `--dry`, `-n`, bare `--to`, unknown `--force`, and a bare positional (`latest`).
Tests (`flags.unit.test.ts`): `it.each` over `--dryrun`, `--dry-run=true`, `--dry-run=`, `--dry`, `-n`, `--to`, `--force`, `latest` (all red before); "still parses every accepted flag together"; old tests incl. `--continue` and the migrate-cli tests still pass.

## I2. Review hides files in new directories

`createHandoffDeps().statusShort` now runs `git status --short --untracked-files=all`.
Test (`handoff.unit.test.ts`, real temp git repo): "statusShort lists every file inside a new untracked directory": red before (`'?? newdir/\n'`), green after (both `newdir/one.ts` and `newdir/two.ts`).

## I3. Pause paths and the outro

(a) `handoff.ts`: every agent pause path logs a `Next: ...` line naming the exact subject `migrate: <id>` and the re-run: own commit (amend `git commit --amend -m "migrate: <id>"` or empty marker `git commit --allow-empty -m "migrate: <id>"`), branch switch (new, minor 3), non-zero exit with leftover edits (finish+commit, or discard: `git restore .` leaves new files, delete them or `git clean -fd`), non-zero exit with a clean tree, changed nothing, declined, `git add` failed, `git commit` failed.
(b) `migrate-cli.ts`: the handler's `printInstructions` sets a flag; a pause after the no-agent instructions keeps "Paused — see instructions above."; a pause after an agent step says "Paused — see the notes above.". The no-agent instructions now say "commit ... with the subject exactly: migrate: <id>".
(c) Docs: runbook `docs/runbooks/authoring-a-migration.md`, `tools/create-icore/README.md`, `AGENTS.md` say subject exactly `migrate: <id>`, give the amend / empty-marker forms, and say `git restore .` does not remove untracked files.
Tests: `handoff.unit.test.ts` `it.each` "the %s pause path names the exact commit subject and the re-run" over 8 paths; "a kept agent commit is told to amend or add an empty marker commit". `migrate-cli.unit.test.ts` (with `@clack/prompts` `outro` mocked): "selects once and points the outro to the instructions when none were handed off" and "after an agent pause the outro points to the notes, not to instructions" (red before).

## Minors

1. `--agent=<id>` early: `runMigrateCli` memoizes `select` and, for a string `flags.agent` with a pending (not `isApplied`) `ai-prompt` entry in the plan, awaits it before `runMigrate`; the handler reuses the same promise. Tests (`migrate-cli.unit.test.ts`, real temp repo + registry): "--agent=<id> that is not usable rejects before any codemod runs or commits" (red before: the codemod had run), "--agent=<id> with only codemods pending selects nothing and does not fail", and the select-once test above (`toHaveBeenCalledTimes(1)`). Dry-run unchanged.
2. Dry-run labels (`dry-run.ts`): `already applied`, `would run codemod`, `would pause for an AI prompt` / `would hand to <agent>`, `after the pause: runs once the prompt step is done`; closing line `Target <v>: N pending, M already applied.`. Tests in `dry-run.unit.test.ts` updated/added (red before).
3. Branch switch at the same SHA: new dep `branch()` = `git symbolic-ref -q HEAD` (empty string when detached), compared before/after the agent; a change pauses with a "switched branch" warning before the HEAD-moved check. `headSha` kept. All fakes updated. Tests: "pauses without commit when the agent switched branch at the same SHA" and a real-git test "branch is the symbolic ref, or empty when HEAD is detached".
4. Ports: no port found -> `[]` (skip). Test "is skipped (no result) when no port was found" (red before).
5. Generator: plan + `isApplied` loop wrapped; a throw becomes a `warn` "pending migrations cannot be computed (generatorVersion X): <cause>". Tests: "warns (never errors) when isApplied throws, e.g. outside a git repository", "warns (never errors) on a malformed generatorVersion" (both red before).
6. Summary: `formatReport` ends with a blank line and `N errors, M warnings`. Tests in `format.unit.test.ts` (red before).
7. Docs: "never prints secrets" in AGENTS.md and README `doctor` section (README also notes the Redis check names host:port).
8. PATHEXT: `createDetectDeps(env, platform = process.platform)`; on win32 reads `PATH` or `Path`, splits on `;`, tries `<binary><ext>` for each `PATHEXT` ext (default `.COM;.EXE;.BAT;.CMD`, ext as given and lower-cased), file check only (no X bit on Windows). Tests: "on win32 tries each PATHEXT extension, reading a `Path`-cased variable" (red before), "on linux does not try PATHEXT".
9. `readEnv` returns null only for `ENOENT`, rethrows the rest (the runner reports it as a crashed check). Test "readEnv rethrows errors other than a missing file" (`.env` is a directory; red before).
10. Commit: logs "Committing as `migrate: <id>` (project hooks may take a while)…" before staging; `HandoffDeps.commit` split into `stageAll` (`git add -A`) and `commit` (`git commit -m`), both execFile argv, no `--no-verify`. "left STAGED" only when `commit` fails; a `stageAll` failure says the changes are left in the working tree, nothing staged. Tests: "logs before committing that hooks may take a while", "says the changes stay in the working tree (not STAGED) when git add fails", existing STAGED test kept.
11. README `migrate` section: one sentence that the `codex`/`copilot` argument forms follow Nx's source and were not checked against those CLIs' `--help`.
12. `env.unit.test.ts`: `toContain('B')` replaced by a distinctive key `EMPTY_BETA_KEY`. `detect.unit.test.ts:24` TS2532 fixed (`found[1]?.path`).

## Typecheck

`npx tsc --noEmit -p tsconfig.lib.json` / `-p tsconfig.spec.json`: no error in any touched file. Remaining pre-existing errors, all in files not touched: `src/cli.ts`, `src/manifest/index.ts`, `src/manifest/wire-client.ts`, `src/manifest/wire-provider.ts`, `src/migrate/plan.ts` (lib + spec); spec also `src/lib/__tests__/remove-notes-keys.unit.test.ts`, `src/lib/__tests__/template-shell-drift.unit.test.ts`, `src/migrate/__tests__/migrate-e2e.unit.test.ts`, `src/migrate/__tests__/run.unit.test.ts`, `src/migrations/__tests__/build-registry.unit.test.ts`.

## Real smoke (jobs combo, install mode, no `--run`)

Rebuilt (`yarn nx build create-icore`, `node tools/create-icore/scripts/snapshot-templates.mjs`), then ran the brief's exact command in the background (log `/tmp/icore-final-fix-smoke.log`), exit 0. Doctor section, verbatim:

```
$ node /tmp/icore-smoke-7sfEqn/smoke-app/node_modules/nx/dist/bin/nx.js run-many -t build --projects=shared,firebase-admin,auth,upload,notes,jobs,payment,ai-orchestrator,api,client --skip-nx-cache  (cwd=/tmp/icore-smoke-7sfEqn/smoke-app)
(node:2586953) Warning: Failed to load the ES module: /tmp/icore-smoke-7sfEqn/smoke-app/apps/microservices/notes-e2e/jest.config.cts. Make sure to set "type": "module" in the nearest package.json file or use the .mjs extension.
(Use `node --trace-warnings ...` to show where the warning was created)

 NX   The following projects do not have a configuration for any of the provided targets ("build")

- client


 NX   10 tasks: 10 succeeded


Re-run with --output-style=static to inline logs.

  Run duration:      9.5s
  Cache:             Skipped (--skip-nx-cache)
  Critical path:     6.9s (3 tasks)
  Recoverable time:  2.5s (27% of the run)

$ node /tmp/icore-smoke-7sfEqn/smoke-app/node_modules/nx/dist/bin/nx.js run-many -t lint --projects=shared,firebase-admin,auth,upload,notes,jobs,payment,ai-orchestrator,api,client --skip-nx-cache  (cwd=/tmp/icore-smoke-7sfEqn/smoke-app)
(node:2588146) Warning: Failed to load the ES module: /tmp/icore-smoke-7sfEqn/smoke-app/apps/microservices/notes-e2e/jest.config.cts. Make sure to set "type": "module" in the nearest package.json file or use the .mjs extension.
(Use `node --trace-warnings ...` to show where the warning was created)

 NX   6 tasks: 6 succeeded


Re-run with --output-style=static to inline logs.

  Run duration:      2.4s
  Cache:             Skipped (--skip-nx-cache)
  Critical path:     1.4s (1 task)
  Recoverable time:  971ms (41% of the run)

$ node /tmp/icore-smoke-7sfEqn/smoke-app/node_modules/nx/dist/bin/nx.js run-many -t test --skip-nx-cache  (cwd=/tmp/icore-smoke-7sfEqn/smoke-app)
(node:2588902) Warning: Failed to load the ES module: /tmp/icore-smoke-7sfEqn/smoke-app/apps/microservices/notes-e2e/jest.config.cts. Make sure to set "type": "module" in the nearest package.json file or use the .mjs extension.
(Use `node --trace-warnings ...` to show where the warning was created)

 NX   12 tasks: 12 succeeded


Re-run with --output-style=static to inline logs.

  Run duration:      7.0s
  Cache:             Skipped (--skip-nx-cache)
  Critical path:     3.2s (1 task)
  Recoverable time:  3.8s (54% of the run)
✓ generated project's tests green (host=node auth=supabase db=supabase upload=none payment=none jobs=bullmq ai=none api=rest transport=tcp session=memory pm=yarn mode=install run=false)

--- create-icore doctor ---

$ node /home/vladimir-tkach/Projects/22/tools/create-icore/dist/cli.js doctor  (cwd=/tmp/icore-smoke-7sfEqn/smoke-app)
WARN  env: apps/microservices/auth/.env: 7 key(s) are empty or still placeholders: SUPABASE_URL, FB_ADMIN_PROJECT_ID, FB_ADMIN_PRIVATE_KEY_ID, FB_ADMIN_CLIENT_EMAIL, FB_ADMIN_CLIENT_ID and 2 more
      Set real values in apps/microservices/auth/.env for the features you use.
WARN  auth-secret: AUTH_TCP_SECRET is empty in apps/api/.env and apps/microservices/auth/.env; set it before production
      Generate a long random value and use the same AUTH_TCP_SECRET in both files.
WARN  ports: port 3001 (API_PORT) is already in use: it may be another process or this project's own dev server
      Stop whatever listens on 3001, or change API_PORT in the .env files.
WARN  ports: port 4001 (AUTH_PORT) is already in use: it may be another process or this project's own dev server
      Stop whatever listens on 4001, or change AUTH_PORT in the .env files.
WARN  redis: Redis is needed but no usable *_REDIS_URL was found in the .env files
      Set SESSION_REDIS_URL in apps/api/.env (for example redis://localhost:6379).
OK    node: Node.js 24.21.0
OK    dependencies: node_modules is present
OK    package-manager: yarn found on PATH
OK    env: apps/api/.env is filled in
OK    env: apps/microservices/jobs has no .env of its own and reads the root .env
OK    env: apps/microservices/notes/.env is filled in
OK    generator: no pending migrations

0 errors, 5 warnings

✓ smoke OK (host=node auth=supabase db=supabase upload=none payment=none jobs=bullmq ai=none api=rest transport=tcp session=memory pm=yarn mode=install run=false)
```

No error; the jobs line is `OK`. The 3001/4001 warnings come from the owner's unrelated `crawler-nx` holding those ports (not touched). The smoke script removed its own `/tmp/icore-smoke-*` directory; none is left.

Follow-up worth a look (not in this brief, not changed): the `redis` warning "Redis is needed but no usable *_REDIS_URL was found" on a fresh `--jobs=bullmq --session=memory` project. The check needs Redis because of `jobs=bullmq` but finds no non-empty `*_REDIS_URL` in any `.env` (jobs presumably configures Redis another way). It is a warning, so the smoke passes, but it is probably noise on every jobs project.

## Not done

Nothing from the brief was skipped. The deferred items were left alone, as was the scaffold generator.
