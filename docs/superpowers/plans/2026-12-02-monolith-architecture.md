# `--architecture=monolith` Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** `create-icore --architecture=monolith` scaffolds a Node project whose `yarn dev` starts one process (gateway plus the `auth`, `upload`, `notes` microservices hosted in-process on the `local` transport), while the separate microservices stay generated so a service can be split out without code changes.

**Architecture:** A new `apps/monolith` Node host (modelled on `apps/worker`) starts each hosted microservice module on `local`, then the gateway `AppModule` from `apps/api`. The gateway's app-level setup moves out of `apps/api/src/main.ts` into a function both entry points call. A new `architecture` axis (`microservices` default | `monolith`) flows through flag, wizard, config, blueprint, manifest, scripts, compose and `doctor`.

**Tech Stack:** NestJS 12 (CJS projects, ESM Nest), Nx 24 generators, webpack (`@nx/webpack`), Vitest 5, the `create-icore` blueprint engine, yarn 4.

**Spec:** `docs/superpowers/specs/2026-12-02-monolith-architecture-design.md`. Where the spec says "libs/shared beside `bootstrap.ts`" for the gateway setup, this plan puts it in `apps/api/src/configure-gateway.ts` instead: `libs/shared` has no `cookie-parser`, `@nestjs/swagger` or `@nestjs/platform-express` dependency, and `apps/monolith` imports `apps/api` sources anyway (as `apps/worker/src/hosted-apps.ts` does). Record this as a ruling in the ledger.

## Global Constraints

- Default architecture stays `microservices`; a project scaffolded without `--architecture` must produce byte-identical output to today (golden file lists unchanged, no `apps/monolith`).
- Hosted in-process: `auth` (prefix `AUTH`), `upload` (`UPLOAD`), `notes` (`NOTES`) only. `payment`, `jobs`, `ai-orchestrator` stay separate processes on the project's `--transport`.
- `apps/monolith/src/main.ts` sets `process.env['<PREFIX>_TRANSPORT'] = 'local'` in code for the hosted prefixes; no env file or compose value says `local`.
- Request signing is unchanged: `HmacAuthGuard` and `assertAuthTcpSecret` behave as in the split project (empty secret outside production = one warning, production = required).
- Conflicts warn, ask for confirmation and ignore. Without a TTY: error naming `--yes`; with `--yes`: print the warning and continue.
- `--transport=local` stays `--host=cloudflare`-only; `--host=cloudflare` with `--architecture=monolith` ignores the architecture and stores `microservices`.
- Compose in a monolith project runs only `monolith` (plus Redis/Postgres as needed); the gateway and every microservice service sit behind compose profile `services`. The microservices architecture's compose is unchanged.
- New Nx apps come from `yarn nx g @nx/nest:app`, never a hand-written `project.json`.
- Subagents commit locally (one commit per task, message in the task's last step) and never push; the controller pushes and opens the PR. Run `npx prettier --write <files>` before every commit. Every PR needs `.changeset/<slug>.md` (`@idevconn/create-icore`: `minor`).
- `tools/create-icore/templates/` is a build artifact: after changing anything under `apps/`, `libs/`, `tools/` run `node tools/create-icore/scripts/snapshot-templates.mjs` before the generator tests, and update golden fixtures only when a file list really changes.

## Review Focus

1. `--architecture=monolith` with nothing to host (`--auth=none`, or no `auth`/`upload`/`notes`): there is no service to run in-process. Expected: a conflict (warn, confirm, ignore), architecture stored as `microservices`.
2. Monolith plus `--jobs=bullmq`, `--payment=paypal` or `--ai=llm-router`: `yarn dev` must still start those separate services, and the gateway must hold `local` clients for the hosted three and broker/tcp clients for these side by side.
3. Shared env keys (`SUPABASE_URL`) differ between `apps/monolith/.env` and a microservice `.env`: the monolith's value must win and `doctor` must warn.
4. A project scaffolded without the flag (and with `--host=cloudflare`) must be unchanged: no `apps/monolith`, no `dev:services`, compose untouched.
5. `--api=graphql|both`, `--ui=none`, `--session=memory` with the monolith: same single gateway port, no new failure.

---

### Task 1: Extract the gateway setup from `apps/api/src/main.ts`

**Files:**
- Create: `apps/api/src/configure-gateway.ts`
- Create: `apps/api/src/__tests__/configure-gateway.unit.test.ts`
- Modify: `apps/api/src/main.ts`

**Interfaces:**
- Produces: `configureGateway(app: NestExpressApplication): void` (global prefix `api`, `trust proxy` = `1` in production else `false`, `cookieParser()`, CORS from `CLIENT_ORIGIN` default `http://localhost:4200` with credentials, Swagger at `api/docs` gated by `shouldEnableSwagger`), and `assertGatewayAuthSecret(): void` (the `GATEWAY_SERVICES.some(name === 'auth')` check calling `assertAuthTcpSecret('gateway', 'apps/api/.env')`). `main.ts` calls both; behaviour of `apps/api` is unchanged.
- Consumes: `shouldEnableSwagger`, `GATEWAY_SERVICES`, `assertAuthTcpSecret`, `@icore/package.json`.

- [ ] **Step 1: Write the failing test** `configure-gateway.unit.test.ts` with a fake app recording calls (`setGlobalPrefix`, `set`, `use`, `enableCors`): sets prefix `'api'`; `trust proxy` is `1` when `NODE_ENV=production` and `false` otherwise; `enableCors` receives `{ origin: process.env.CLIENT_ORIGIN, credentials: true }` and defaults to `http://localhost:4200`; with `NODE_ENV=production` Swagger is not set up (no `SwaggerModule` call needed in the fake).
- [ ] **Step 2: Run** `yarn nx test api -- configure-gateway` and see it fail (module missing).
- [ ] **Step 3: Implement** `configure-gateway.ts` by moving the code out of `bootstrap()` in `main.ts`; `main.ts` becomes `assertGatewayAuthSecret(); const app = await NestFactory.create(AppModule); configureGateway(app); await app.listen(port)`. Keep the banner and error handling in `main.ts`.
- [ ] **Step 4: Run** `yarn nx run-many -t lint test build -p api` and see it pass; run `yarn nx run api:graphql-schema` and confirm `apps/api/schema.gql` is unchanged.
- [ ] **Step 5: Commit** `refactor(api): extract the gateway setup into configureGateway`.

### Task 2: The `architecture` option (flag, wizard, config, blueprint, conflicts)

**Files:**
- Modify: `tools/create-icore/src/lib/options.ts`, `tools/create-icore/src/lib/prompts.ts`, `tools/create-icore/src/lib/config.ts`, `tools/create-icore/src/cli.ts` (flag parsing if it lives there), `tools/create-icore/src/manifest/blueprint.ts`
- Test: `tools/create-icore/src/lib/__tests__/architecture-option.unit.test.ts`, extend `prompts-noninteractive` coverage

**Interfaces:**
- Produces: `type ArchitectureKind = 'microservices' | 'monolith'`; `CreateIcoreOptions.architecture?: ArchitectureKind`; `architectureOf(opts): ArchitectureKind` (missing = `microservices`); `OptionsValidation.conflicts: string[]` (warnings that need confirmation); `BlueprintJson.architecture?: string`; config key `architecture`; flag `--architecture=<microservices|monolith>`; wizard question asked only on `--host=node`.
- `validateOptions` conflicts, each also correcting the options: (a) `host=cloudflare` + `architecture=monolith` → corrected architecture `microservices`; (b) monolith with none of `auth`/`upload`/`example=notes` → corrected `microservices`; (c) monolith + `transport` in `nats|mqtt|rmq|kafka|redis`, only when none of `payment`/`jobs`/`ai` is chosen → value kept, message says the transport crosses no boundary until a service is split.
- Prompt flow: interactive asks to confirm each conflict (decline = stop with exit 1); non-interactive without `--yes` errors naming `--yes`; with `--yes` prints the conflicts and continues.

- [ ] **Step 1: Write failing tests**: `architectureOf` default; (a), (b), (c) each yield one conflict and the stated correction; no conflict for `--architecture=monolith --auth=supabase --upload=supabase`; flag parse accepts both values and rejects `--architecture=foo` with a message listing the allowed values; config round trip keeps `architecture`; non-interactive without `--yes` and with a conflict fails mentioning `--yes`, with `--yes` succeeds.
- [ ] **Step 2: Run** `yarn nx test create-icore -- architecture-option prompts-noninteractive` and see them fail.
- [ ] **Step 3: Implement** the option, validation, flag, wizard question (host=node only), config enum (mirror `HOSTS` in `config.ts`) and `architecture` in `writeBlueprintJson` (written as `architectureOf(opts)`).
- [ ] **Step 4: Run** `yarn nx run-many -t lint test build -p create-icore`; all green, existing fixtures untouched.
- [ ] **Step 5: Commit** `feat(create-icore): add the --architecture option`.

### Task 3: `apps/monolith` host

**Files:**
- Create via generator: `apps/monolith` (`yarn nx g @nx/nest:app --name=monolith --directory=apps/monolith`, matching `apps/api`'s bundler, test runner and tsconfig stack; then align `webpack.config.js` with `apps/api/webpack.config.js`)
- Create: `apps/monolith/src/hosted-apps.ts`, `apps/monolith/src/main.ts`, `apps/monolith/src/start.ts`, `apps/monolith/.env.example`
- Test: `apps/monolith/src/__tests__/monolith.unit.test.ts`

**Interfaces:**
- `hosted-apps.ts` exports `MICROSERVICES: { prefix: string; module: Type<unknown> }[]` (AUTH, UPLOAD, NOTES), the only file importing other apps' sources besides `start.ts`'s import of `AppModule` from `apps/api`.
- `start.ts` exports `startMonolith(): Promise<{ app: NestExpressApplication; close(): Promise<void> }>`: (1) `process.loadEnvFile('apps/monolith/.env')` when the file exists (does not override variables already set), (2) set `<PREFIX>_TRANSPORT=local` for every hosted prefix, (3) `assertGatewayAuthSecret()`, (4) for each entry `NestFactory.createMicroservice(module, buildTransportMS(prefix))` then `listen()`, (5) `NestFactory.create(AppModule)` from `apps/api`, `configureGateway(app)`, `listen(API_PORT ?? 3001)`. `main.ts` calls it with the error handling and banner pattern of `apps/api/src/main.ts`.
- Consumes: `configureGateway`, `assertGatewayAuthSecret` (Task 1).

- [ ] **Step 1: Write the failing test**: `startMonolith()` with `API_PORT=0`, `SESSION_STORE=memory`, no provider env, `NODE_ENV=test`: `POST /api/auth/login` for an unknown user answers `401` with `message: 'invalid_credentials'`; `GET /api/health`-style public route answers 200; `process.env.AUTH_TRANSPORT === 'local'` after start; and a second case with `UPLOAD_TRANSPORT=tcp` set beforehand still ends `local` (code wins). Close the app in `afterAll`.
- [ ] **Step 2: Run** `yarn nx test monolith` and see it fail.
- [ ] **Step 3: Implement** `hosted-apps.ts`, `start.ts`, `main.ts`; `.env.example` holds the union of the hosted services' `.env.example` keys (shared keys once) plus `API_PORT`, `CLIENT_ORIGIN`, `AUTH_TCP_SECRET`, `SESSION_STORE`. Check that the gateway banner (`GATEWAY_SERVICES`) does not print tcp ports for hosted services; adjust the banner input if it does.
- [ ] **Step 4: Run** `yarn nx run-many -t lint test build -p monolith api`; `node dist/apps/monolith/main.js` boots (Ctrl-C after the banner), then re-run `snapshot-templates.mjs`.
- [ ] **Step 5: Commit** `feat(monolith): add the Node host for the in-process gateway and microservices`.

### Task 4: Generator wiring: manifest unit, hosted list, golden fixtures

**Files:**
- Modify: `tools/create-icore/src/manifest/index.ts` (`host.monolith` unit `{ libDirs: ['apps/monolith'], deps: {}, tsPaths: {} }`), `tools/create-icore/src/manifest/resolve.ts` (push the unit when `architectureOf(opts) === 'monolith'`; add to `allCandidateUnits`), `tools/create-icore/src/manifest/wire-host.ts` (`renderMonolithHostedApps(opts)` for the monolith, called from `writeHostWiring` only for the monolith)
- Create: golden fixtures for two feature sets under `tools/create-icore/src/lib/__tests__/fixtures/` (same mechanism and naming style as the existing `rest-*baseline*.txt`, see CONTRIBUTING "Things that bite")
- Test: `tools/create-icore/src/lib/__tests__/scaffold-monolith.unit.test.ts`

**Interfaces:**
- `renderMonolithHostedApps(opts): string` renders only the `MICROSERVICES` list for the chosen features (`auth`→AUTH, `upload`→UPLOAD, `example=notes`→NOTES), with the same import lines as the Worker's `renderHostedApps` for those services.
- Consumes: `architectureOf` (Task 2), `apps/monolith` (Task 3).

- [ ] **Step 1: Write failing tests**: a monolith scaffold contains `apps/monolith/src/main.ts` and `apps/api`, plus `apps/microservices/{auth,upload,notes}`; `hosted-apps.ts` lists exactly the chosen features (`--auth=supabase --upload=none --example=none` → only AUTH, no UPLOAD/NOTES import); a default scaffold and a `--host=cloudflare` scaffold contain no `apps/monolith`; the two monolith file lists equal their new golden fixtures; existing golden fixtures still pass.
- [ ] **Step 2: Run** `node tools/create-icore/scripts/snapshot-templates.mjs && yarn nx test create-icore -- scaffold-monolith` and see them fail.
- [ ] **Step 3: Implement** the unit, resolution and rendering; generate the two fixtures with the project's own update mechanism and review the diff by eye.
- [ ] **Step 4: Run** `yarn nx run-many -t lint test build -p create-icore`; every pre-existing fixture passes unchanged.
- [ ] **Step 5: Commit** `feat(create-icore): scaffold apps/monolith for --architecture=monolith`.

### Task 5: Env file, `dev` scripts and AI/README text for the monolith

**Files:**
- Modify: `tools/create-icore/src/lib/scaffold-env.ts` (write `apps/monolith/.env` and `.env.example` from the hosted services' env, shared keys once, hosted-feature keys only), `tools/create-icore/src/lib/scaffold-pkg.ts` (root `dev` / `dev:services` scripts, `writeAiFiles` text), `tools/create-icore/src/lib/scaffold.ts` (call order)
- Test: `tools/create-icore/src/lib/__tests__/scaffold-monolith-env.unit.test.ts`

**Interfaces:**
- Root `package.json` scripts for a monolith project: `dev` = `NX_DAEMON=false NX_ISOLATE_PLUGINS=false nx run-many -t serve -p monolith,<client if ui≠none>,<payment|jobs|ai-orchestrator that exist>`; `dev:services` = today's `nx run-many -t serve --exclude=monolith`. Microservices projects keep the current `dev` and gain no new script.
- `apps/monolith/.env.example` lists each shared key once; the monolith env writer reuses the per-provider writers already in `scaffold-env.ts` rather than duplicating key lists.

- [ ] **Step 1: Write failing tests**: `dev` for `--ui=shadcn --jobs=bullmq` names `monolith,client,jobs` and not `api`, `auth`, `upload`, `notes`; `dev:services` excludes `monolith`; default scaffold's scripts are byte-identical to today's; monolith `.env.example` contains `SUPABASE_URL` exactly once for `--auth=supabase --upload=supabase`; README/AGENTS text for a monolith project mentions one process and `dev:services`, and does not list auth/upload/notes ports as separate processes.
- [ ] **Step 2: Run** the new test and see it fail.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `yarn nx run-many -t lint test build -p create-icore`.
- [ ] **Step 5: Commit** `feat(create-icore): monolith env file and dev scripts`.

### Task 6: Compose profile and `Dockerfile.monolith`

**Files:**
- Create: `Dockerfile.monolith` (same stages as `Dockerfile.gateway`, build target `monolith:build`)
- Modify: `tools/create-icore/src/lib/scaffold-env.ts` (`rewriteComposeArchitecture(targetDir, opts)`), `tools/create-icore/src/lib/scaffold.ts` (call after `rewriteComposeTransport` / `rewriteComposeSession`), docker-compose handling of Dockerfiles for non-monolith projects (exclude `Dockerfile.monolith` unless monolith)
- Test: `tools/create-icore/src/lib/__tests__/scaffold-monolith-compose.unit.test.ts`

**Interfaces:**
- `rewriteComposeArchitecture(targetDir, opts): Promise<void>`: no-op unless monolith; adds a `monolith` service (build `Dockerfile.monolith`, `env_file: .env.docker`, port `3001`, depends on redis unless `--session=memory`) and adds `profiles: [services]` to the gateway and each microservice service block; leaves postgres/redis/minio untouched. Valid YAML afterwards.

- [ ] **Step 1: Write failing tests**: monolith compose parses as YAML; `monolith` has no `profiles`; every other app service has `profiles: [services]`; `postgres` and `redis` have none; with `--session=memory --jobs=none --transport=tcp` the `monolith` block has no redis dependency (no bare `depends_on:`); a default scaffold's `docker-compose.yml` is byte-identical to today's and contains no `Dockerfile.monolith`.
- [ ] **Step 2: Run** the new test and see it fail.
- [ ] **Step 3: Implement** `Dockerfile.monolith` and the rewrite; add the `monolith` image to the `docker-build` matrix in `.github/workflows/pipeline.yml` the way `Dockerfile.gateway` is listed (check the matrix and the `manual-deploy.yml` pairing rule in `AGENTS.md`).
- [ ] **Step 4: Run** `yarn nx run-many -t lint test build -p create-icore`; `docker build -f Dockerfile.monolith .` if Docker is available, else say so in the report.
- [ ] **Step 5: Commit** `feat(create-icore): compose profile and Dockerfile for the monolith`.

### Task 7: `doctor` for the monolith

**Files:**
- Modify: `tools/create-icore/src/doctor/checks/ports.ts`, `tools/create-icore/src/doctor/checks/env.ts` (or a new `checks/monolith-env.ts` registered in `DEFAULT_CHECKS` in `doctor/run.ts`), `tools/create-icore/src/manifest/blueprint.ts` consumers
- Test: `tools/create-icore/src/doctor/__tests__/monolith.unit.test.ts`

**Interfaces:**
- Ports: in a monolith project the check reads `apps/monolith/.env` (`API_PORT`) and ignores the hosted services' `*_PORT` keys. Env consistency: for every key present in `apps/monolith/.env` and in a hosted microservice's `.env` with a different non-empty value, one `warn` naming the key and both file paths, never the values.

- [ ] **Step 1: Write failing tests**: monolith blueprint with `AUTH_PORT=4001` in the auth `.env` produces no port probe for 4001; a differing `SUPABASE_URL` yields one warn without leaking either value; identical values yield no warn; a microservices blueprint behaves exactly as before.
- [ ] **Step 2: Run** and see them fail. **Step 3: Implement.**
- [ ] **Step 4: Run** `yarn nx run-many -t lint test build -p create-icore`.
- [ ] **Step 5: Commit** `feat(create-icore): doctor knows the monolith layout`.

### Task 8: Smoke legs, docs, changeset

**Files:**
- Modify: `tools/create-icore/scripts/smoke-scaffold.mjs` (`--architecture`, boot only `monolith` plus the out-of-process services, probes unchanged), `.github/workflows/pipeline.yml` (one monolith combo in a Layer A shard), `.github/workflows/scaffold-smoke-matrix.yml` (one monolith leg with `--session=memory` so the login probe runs)
- Create: `docs/runbooks/monolith-architecture.md` (how to run, how to split a service, what is and is not hosted, the secret and env rules), `.changeset/monolith-architecture.md` (`minor`)
- Modify: `AGENTS.md` (one bullet), `docs/runbooks/support-tiers.md` (row for `--architecture`), `docs/runbooks/create-icore-blueprint-options.md`, `tools/create-icore/README.md` and `README.md` option tables, `docs/runbooks/scaffold-smoke-tests.md`

**Interfaces:**
- The smoke's service list for a monolith project is `monolith` plus any of `payment`, `jobs`, `ai-orchestrator`; the login probe runs against the single gateway port exactly as for the split project.

- [ ] **Step 1:** Run a real install smoke: `node tools/create-icore/scripts/smoke-scaffold.mjs --architecture=monolith --auth=supabase --db=supabase --upload=none --session=memory --pm=yarn --mode=install --run --run-seconds=90` after freeing ports 3001 and 4001 (check with `isPortInUse`; if busy, stop and ask). Expect `✓ smoke OK` including the login probe.
- [ ] **Step 2:** Manual check, recorded in the PR: in the scaffolded project run `yarn dev`, edit a file in `apps/microservices/auth/src`, and confirm the monolith rebuilds and restarts. If it does not, report it as a finding instead of fixing silently.
- [ ] **Step 3:** Add the Layer A combo and the nightly leg; extend `smoke-scaffold.mjs` for `--architecture`; update every doc listed above; update `support-tiers.md` honestly (the new value starts in Tier 2 until a nightly run has passed).
- [ ] **Step 4:** Run `npx prettier --write` on touched files and `yarn nx run-many -t lint test build -p create-icore api monolith`; remove any `/tmp/icore-*` left by the smoke.
- [ ] **Step 5: Commit** `docs: monolith architecture runbook and smoke legs`.
