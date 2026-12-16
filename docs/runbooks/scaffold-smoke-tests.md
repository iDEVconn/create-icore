# Scaffold smoke tests

## Problem

Unit tests on the scaffolder (`scaffold.unit.test.ts`) only assert that the
**strip regexes produce the expected text**. They never compile or run the
generated project, so the whole class of "the output text doesn't actually
work" bugs slips through and is only discovered after publishing to npm:

- `TS2304: Cannot find name 'expect'` (test DSL leaking into the build surface)
- dangling `makeFirebase*` / `getFirebaseAdmin` references after pruning
- a missing dependency (`@nats-io/transport-node`), an out-of-date `yarn.lock`
- a service that **crashes at runtime** on a missing `.env` or a down broker
  instead of degrading to a banner + fake

The only real validation is: scaffold a project → install → build → **boot it**.

## Solution — two layers

Driven by `tools/create-icore/scripts/smoke-scaffold.mjs`, which calls the real
`scaffold()` against the committed `templates/` snapshot.

### Layer A — typecheck (cheap, every PR)

`pipeline.yml` → `scaffold-smoke` job. For each combo it builds the CLI,
regenerates the template snapshot from the **current** source, scaffolds into a
temp dir, symlinks this repo's `node_modules` (no install, no network) and runs
`tsc --noEmit` over the generated tsconfigs.

The four combos are a **covering set**: every value of every server-affecting
option appears at least once — `auth` {supabase, firebase}, `db`
{supabase, firebase}, `upload` {supabase, firebase, cloudinary, none},
`payment` {paypal, none}, `jobs` {bullmq, none}, `example` {notes, none},
`transport` {tcp, redis, nats}. Cheap enough (~seconds each, no install) to run
all four on every PR. The `client`/`ui` variants (shadcn/antd/mui) need a real
Vite build — `tsc` alone can't type the client (DOM lib + TanStack Router
codegen) — so they're covered in Layer B, not here.

- Catches the compile class (TS2304, dangling refs, bad pruning).
- Does **not** use `nx build`/`serve` — those executors validate
  `externalDependencies` against the workspace package graph, which a
  no-install symlink can't satisfy. Hence raw `tsc`.

Run locally:

```bash
yarn nx build create-icore
node tools/create-icore/scripts/snapshot-templates.mjs
node tools/create-icore/scripts/smoke-scaffold.mjs \
  --auth=supabase --db=supabase --upload=cloudinary --transport=tcp --mode=link
# or: cd tools/create-icore && npm run smoke
```

### Layer B — install + build + boot (full fidelity, nightly / on-demand)

`scaffold-smoke-matrix.yml` → `workflow_dispatch` + nightly. Matrix over
package-manager (`npm`/`pnpm`/`yarn`) × the same 4-combo covering set, but here
each combo also carries a `ui` (shadcn/antd/mui — covered across the four) and
builds `client`, so the real **Vite** build runs. Real install, real
`nx build`, then boots the services (`nx run-many -t serve`) for ~25s and
asserts each stays up without exiting or printing a crash marker. Services that
a combo doesn't generate are trimmed automatically.

- Catches lockfile / dependency-pruning / package-manager-runner breakage and
  **runtime** crashes.
- **Test phase** (install mode, on by default, `--test=false` skips): after build and
  lint it runs `nx run-many -t test` over the **whole generated workspace**, which is what a
  user's `yarn test` does. It must be green with no Redis and no network. This is the gate
  that caught `Cannot find package 'redis-memory-server'` in every fresh project (the
  maintainer-only Redis tests are now excluded from scaffolds in `manifest/resolve.ts`).
- **Doctor step** (install mode, after the test phase and before boot, whether or not `--run` is
  passed): runs the built `dist/cli.js doctor` in the generated project and prints the report.
  Exit 1 (any `ERROR`) fails the smoke; warnings are allowed because a fresh project has
  placeholder provider credentials. Needs `yarn nx build create-icore` first. It runs before the boot
  phase, so it also runs in an install run without `--run` (which needs no free ports).
- **Gateway probes** (`scripts/smoke-probes.mjs`, unit-tested in
  `smoke-probes.unit.test.mjs`): "the services stayed up" is not "the product works", so after
  the boot window the smoke talks to the booted gateway.
  - `api=graphql|both`: `{ health }` answers on `/api/graphql`, and with auth an anonymous
    `{ me }` is 401.
  - auth + `--session=memory`: the first-user login journey over REST. Login as an unknown user
    must be `401 invalid_credentials` (it was a generic 500: a plain `Error` from the strategy
    is scrubbed by Nest's RPC filter and the gateway cannot map it), then register, login (an
    `icore_sid` cookie), `GET /api/auth/session` with it (`200`: session store, `AuthGuard` and
    the auth MS round trip), and a wrong password (`401`). Services boot on the in-memory
    fake because the smoke has no provider keys, so this exercises the gateway, guards and
    session store, not a real provider. `--session=memory` only because the redis default needs
    a Redis service the job does not have. `auth-burst` allows 10 requests a minute and the
    journey sends 5, so after the first answer nothing is retried.
- Non-blocking — run it from the Actions tab before promoting `dev → main`.

Run locally:

```bash
cd tools/create-icore && npm run smoke:run            # default combo, npm
# or full control:
node scripts/smoke-scaffold.mjs --auth=firebase --db=firebase --upload=firebase \
  --pm=pnpm --mode=install --run --run-seconds=25
```

### Monolith legs

`--architecture=monolith` is supported by `smoke-scaffold.mjs`. It builds `monolith` too (added to
the project list) and, for the boot phase, replaces `api`, `auth`, `upload`, `notes` with the one
`monolith` service, keeping only the requested `payment`, `jobs`, `ai-orchestrator`. Only the
gateway port is checked for being free (auth is in-process). The probes run against the single
gateway port exactly as for the split project (login probe: auth + `--session=memory`).

- Layer A: `monolith-supabase` in `pipeline.yml` shard 1 (typecheck, includes `apps/monolith`).
- Nightly: `monolith-supabase-memory-shadcn` in `scaffold-smoke-matrix.yml`.
- Local install run without ports (build, lint, tests, doctor):
  `node tools/create-icore/scripts/smoke-scaffold.mjs --architecture=monolith --auth=supabase --db=supabase --upload=none --session=memory --pm=yarn --mode=install`
- Local boot run (needs only the gateway port 3001 free for a monolith, since auth is in-process; the client port too if `--ui` is not `none`): the same command plus `--run --run-seconds=90`.
- Manual check, not automated: in a scaffolded monolith project run `yarn dev`, edit a file under
  `apps/microservices/auth/src` and confirm the monolith rebuilds and restarts.

The install smoke found one real bug on its first run: a `--api=rest` monolith kept the
`graphql` alias in `apps/monolith/vitest.config.mts` and Nx could not load the project graph
(fixed in `wire-api.ts`, pinned in `scaffold-monolith.unit.test.ts`).

## Soak policy

"Soak" is how long the booted services are watched (`--run-seconds`) before the smoke calls them
healthy. What the window can and cannot prove:

- It catches a service that **exits or logs a crash marker** while building and starting: missing
  `.env` handling, a dependency the package manager did not hoist, a broker that is down. It does
  not measure leaks, throughput or message delivery, so a longer window does not buy those.
- A crash exits the run early, so a generous window only costs time on healthy legs.

| Where                                      | `--run-seconds` | Why                                                                                                        |
| ------------------------------------------ | --------------- | ---------------------------------------------------------------------------------------------------------- |
| Layer A (every PR)                         | no boot         | Typecheck only.                                                                                            |
| Nightly matrix (`main`, scheduled)         | 90              | 25 s was a false green on slow runners (services still building). A full nightly takes about 4.5 minutes.  |
| Manual dispatch before promoting `dev`     | 90 by default   | The nightly never sees `dev`; dispatch the workflow on the `dev` branch from the Actions tab first.        |
| After touching transport, sessions or jobs | 300             | Slow-start failures (reconnect loops, lock timeouts) need minutes, not seconds. Set the input at dispatch. |

Rules:

1. **Never shorten the window** to speed up a leg. If a leg is slow, fix the leg.
2. **Before `dev → main`**, run `Scaffold Smoke Matrix` on `dev` (Actions → Run workflow → branch `dev`).
   Promote only on green, or with every red leg explained.
3. **A red nightly on `main` is a release blocker for the next promotion**, not a flake to rerun until
   green: rerun once to tell an infrastructure blip from a defect, and open a bug branch for a
   defect the same day.
4. **Change the window in one place**: the `run-seconds` dispatch input of
   `scaffold-smoke-matrix.yml` (default 90). Do not hard-code another number in a step.

## Known findings

- **`npm ERESOLVE` for PayPal/payment + API Express** — If Layer B fails during
  `npm install` with `@idevconn/payment` requesting `express@^5.0.0`, check
  `apps/api/package.json` first. The generated API workspace must stay on
  Express 5 (`express@^5.2.1` and `@types/express@^5`) because
  `@idevconn/payment@1.2.x`, `@bull-board/express@7.x`, and Nest 12's
  `@nestjs/platform-express` stack are all Express-5-compatible. After changing
  the source package, run `yarn nx build create-icore` so the ignored template
  snapshot used by the smoke script is regenerated before reproducing the
  nightly job.
- **`@casl/ability` TS7016 under npm/pnpm** — Layer B surfaced that a
  generated project installed with `npm` fails `notes-client:build`:
  `Could not find a declaration file for module '@casl/ability'`. iCore itself
  (yarn node-modules linker) builds it fine — a yarn-vs-npm module-resolution
  gap (`moduleResolution: node10` not reading the package's `exports`/types).
  Tracked as a separate fix; Layer B is non-blocking until then.
- **`TS5103: Invalid value for '--ignoreDeprecations'`** — the 2026-08-25 NX
  migration bumped iCore's own `typescript` to `6.0.3` and added
  `"ignoreDeprecations": "6.0"` to every tsconfig, including the ones the
  blueprint engine copies into scaffolded projects. `_template-shell/package.json`
  still pinned `typescript@^5.9.3`, which doesn't recognize `"6.0"` as a valid
  `ignoreDeprecations` target — every `pm × combo` in the Layer B matrix failed
  identically on `shared:build`. Fix: keep the scaffold's `typescript` dep in
  lockstep with the root's whenever a future NX/TS migration bumps the root
  version and touches `ignoreDeprecations`.
- **`ai-orchestrator` boot crash on any `ai=llm-router` combo** — Layer B
  failed with `Error: Could not find apps/microservices/ai-orchestrator/dist/main.js`
  on every `ai=llm-router` matrix cell. `apps/microservices/ai-orchestrator/project.json`
  had no explicit `build` target (unlike `auth`/`upload`/`notes`/`payment`/`jobs`,
  which all declare one via `nx:run-commands` + `webpack-cli build`) — it relied
  on `@nx/webpack/plugin` inference instead. The explicit `serve` target
  (`@nx/js:node`) then resolved the wrong dist path for its `buildTarget`,
  looking for `apps/microservices/ai-orchestrator/dist/main.js` instead of the
  real `dist/apps/microservices/ai-orchestrator/main.js`. Fix: give
  `ai-orchestrator` the same explicit `build` target shape as its siblings.
  Reproduce: `node scripts/smoke-scaffold.mjs --ai=llm-router --payment=paypal
--jobs=bullmq --transport=mqtt --mode=install --run
--projects=shared,auth,upload,notes,payment,jobs,ai-orchestrator,api,template-shared
--services=api,auth,upload,notes,payment,jobs,ai-orchestrator`.
- **`api:lint` fails `@nx/dependency-checks` on `ai=none`** — every `ai=none`
  matrix cell failed lint with `The "@idevconn/ai-usage" package is not used
by "api" project`. `templates/apps/api/package.json` lists
  `@idevconn/ai-usage` unconditionally, but the gateway's `ai.module.ts`
  wiring that imports it is only generated when `ai !== 'none'` — no prune
  step dropped the now-unused dependency. Fix: `pruneUnusedAiUsageApiDep`
  (`scaffold-strip.ts`), called from `scaffold.ts` alongside
  `pruneApiExpressDep`/`pruneUnusedLibDeps`, strips `@idevconn/ai-usage` from
  `apps/api/package.json` when `ai === 'none'`.
