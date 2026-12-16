# Task 3 report: `apps/monolith` host

Status: DONE_WITH_CONCERNS
Commit: f9cb419 feat(monolith): add the Node host for the in-process gateway and microservices (local only, not pushed)

## Implemented
- `apps/monolith/src/hosted-apps.ts`: `MICROSERVICES` (AUTH, UPLOAD, NOTES → each service's `AppModule`). The only file importing microservice sources.
- `apps/monolith/src/start.ts`: `startMonolith(): Promise<{ app, close }>`:
  1. `process.loadEnvFile(<cwd>/apps/monolith/.env)` only when the file exists (verified that it does not override preset vars on Node 24.21);
  2. `process.env[<PREFIX>_TRANSPORT] = 'local'` for every hosted prefix;
  3. `assertGatewayAuthSecret()`;
  4. `NestFactory.createMicroservice(module, { ...buildTransportMS(prefix), abortOnError: false })` + `listen()` per entry;
  5. `NestFactory.create(AppModule from apps/api, { abortOnError: false })`, `configureGateway(app)`, `listen(Number(API_PORT ?? 3001))`.
  `close()` closes the gateway, then the microservices in reverse order. If startup fails partway, whatever already started is closed before the error is rethrown. `abortOnError: false` lets a DI failure throw (to `main.ts`, which logs and exits 1, or to a test) instead of Nest calling `process.exit` itself. Also exports `DEFAULT_PORT` and `formatMonolithBanner(port)`, so `start.ts` stays the only importer of apps/api sources (`AppModule`, `configure-gateway`, `gateway-services`).
- `apps/monolith/src/main.ts`: `import 'reflect-metadata'`, then the same then/catch, banner and exit-1 pattern as apps/api/src/main.ts (logger `Monolith-Bootstrap`).
- `apps/monolith/.env.example`: the union of the auth/upload/notes `.env.example` keys (shared Supabase/Firebase keys appear once), plus API_PORT, CLIENT_ORIGIN, AUTH_TCP_SECRET, SESSION_STORE (and SESSION_REDIS_URL commented out). The hosted services' `*_TRANSPORT/HOST/PORT` keys are left out on purpose, because they are always `local`. See concern 1 for the PAYMENT_/AI_ keys.

## TDD evidence
- RED: `yarn nx test monolith` failed with `Cannot find module '../start'` (test file written first).
- Second RED during implementation: the gateway's `PaymentClientModule` threw a missing `PAYMENT_HOST` banner. The test runs with cwd `apps/monolith`, so `apps/api/.env` is not loaded. The test now sets the PAYMENT_/AI_ tcp vars, which also pins the mixed case the spec asks for.
- GREEN: 4/4 tests pass:
  1. `POST /api/auth/login` for an unknown user returns 401 `{message:'invalid_credentials'}`. Login is `@Public() @SkipCsrf()` in auth.controller.ts, so no CSRF token is needed, the same as `probeLogin`.
  2. `AUTH_TRANSPORT` and `NOTES_TRANSPORT` are `local` after start.
  3. `UPLOAD_TRANSPORT=tcp` set beforehand ends `local` (code wins).
  4. `PAYMENT_TRANSPORT` and `AI_TRANSPORT` stay `tcp`.
- There is no "public route answers 200" assertion, because apps/api has no public REST health route.

## Test results
- `yarn nx run-many -t lint test build -p monolith api`: green. api 322 tests, monolith 4 tests, 0 lint errors. The one lint warning (a non-null assertion in my test) was fixed and lint re-run clean.
- Manual boot: port 3001 is held by another project (crawler-nx, pid not ours, left alone), so I used `API_PORT=3099 SESSION_STORE=memory node dist/apps/monolith/main.js`. It booted, printed the banner, and curl login answered 401 invalid_credentials. Then I stopped it.
- Also checked: with only `apps/monolith/.env` present (a temp cwd holding API_PORT/SESSION_STORE/PAYMENT_*/AI_* copied from the .env.example) it boots, which shows the file is loaded. Without that file and without apps/api/.env, boot fails on `PAYMENT_HOST`.
- Pre-commit hook (lint-staged + nx affected lint test) passed.
- create-icore: ran `snapshot-templates.mjs` and then `yarn nx test create-icore`: 83 files and 903 tests pass, so no golden test fails. `snapshot-templates.mjs` uses an explicit app list (`apps/api`, ..., `apps/worker`), so `apps/monolith` is not in the snapshot yet. Task 4 must add it there.

## Generator command and tweaks
`yarn nx g @nx/nest:app --name=monolith --directory=apps/monolith --unitTestRunner=vitest --e2eTestRunner=none --linter=eslint --useProjectJson=true --no-interactive` (dry run first).

Tweaks after generation:
- deleted the sample `src/app/*` (controller, service, specs);
- `project.json`: added apps/api's explicit `build` target (`nx:run-commands webpack-cli build`, NODE_ENV production/development) and removed `readyWhen: signal` from serve, since the api serve has none and main.ts emits no ready signal;
- `webpack.config.js`: a copy of apps/api's (TsconfigPathsPlugin, externals that bundle `@icore/*` inline, mergeExternals), with output `dist/apps/monolith`;
- `vitest.config.mts`: a copy of apps/api's (`setupFiles: ['reflect-metadata']`, the `graphql` alias needed because the full gateway includes GraphQL), with name, cacheDir and coverage paths changed to monolith;
- `tsconfig.json`, `tsconfig.app.json`, `tsconfig.spec.json`: apps/api's stack (nodenext, rootDir `../..`, `multer` types, needed because tsc type-checks the imported api sources);
- `package.json`: real dependencies (`@icore/shared`, `@nestjs/{common,core,microservices,platform-express}`, reflect-metadata, rxjs) plus the build/test devDependencies at the repo's versions; `yarn install` added the workspace entry to `yarn.lock`.

The generator also edited `.vscode/launch.json` (a debug entry) and `.gitignore` (`.vitest`). I kept both and committed them.

## Banner finding
`formatGatewayBanner` prints the transport kind for anything that is not tcp/redis/nats/http/grpc. It reads env at call time, and the banner runs after `startMonolith` has set `local`, so hosted services print `auth → local` and so on. Non-hosted services print their real `tcp host:port`. The banner is accurate, so I did not change it. I only moved the call into `formatMonolithBanner` so that main.ts does not import apps/api.

## Service-main behaviours not replicated (deliberate)
- `bootstrapMicroservice` retry loop: it only exists to idle while a redis or nats broker is unreachable at boot. `local` has no broker, and its failure modes (DI errors) should fail fast, which they do (main.ts exits 1).
- The auth service's own `assertAuthTcpSecret('auth MS', ...)`: the same process runs `assertGatewayAuthSecret()` against the same `AUTH_TCP_SECRET` variable before anything starts, so the production fail-fast is preserved. `HmacAuthGuard` (APP_GUARD in the auth AppModule) still runs on `local`.
- The per-service `Logger` names and "listening" log lines: not replicated.

## Self-review
- Test checks behaviour (HTTP and env), not internals. No unused imports. Only `hosted-apps.ts` imports microservice sources, and only `start.ts` imports apps/api.
- `startMonolith` leaves the `<PREFIX>_TRANSPORT=local` values in `process.env`. That is by design, and the test restores env in `afterAll`.
- The tests and the manual boot both log ECONNREFUSED 127.0.0.1:6379 from `JobsClientService` (BullMQ, AdminModule). That is existing gateway behaviour without Redis and is not fatal.

## Concerns
1. **The gateway needs transport env for services that are not hosted.** apps/api's AppModule always builds clients for PAYMENT and AI, which need `*_HOST/PORT` for tcp. Without them boot fails. In the repo this works only because `apps/api/.env` is loaded from cwd. I added PAYMENT_/AI_ tcp keys (copied from apps/api/.env.example) to `apps/monolith/.env.example` under "Services NOT hosted here". That goes beyond the controller's key list, but the monolith cannot boot without them. Task 4 should generate these per chosen feature (none when payment and ai are off).
2. When the secret is empty, the HMAC warning banner (from the auth MS guard) says "Set real values in: apps/microservices/auth/.env". In the monolith the place is `apps/monolith/.env`. The text is cosmetic and comes from shared code I did not touch. It could be fixed in Task 8 or later.
3. `apps/monolith` is missing from `snapshot-templates.mjs`'s explicit list (Task 4).
4. Each hosted module's `ConfigModule` still reads `apps/microservices/<name>/.env` and root `.env` when they exist (first value wins after `apps/monolith/.env`). That matches the spec's env note; the doctor check is a later task.

## Files changed
- apps/monolith/{.env.example, eslint.config.mjs, package.json, project.json, tsconfig.json, tsconfig.app.json, tsconfig.spec.json, vitest.config.mts, webpack.config.js}
- apps/monolith/src/{main.ts, start.ts, hosted-apps.ts, assets/.gitkeep, __tests__/monolith.unit.test.ts}
- .gitignore, .vscode/launch.json (generator), yarn.lock (workspace entry)
