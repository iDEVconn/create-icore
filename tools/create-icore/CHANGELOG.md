# @idevconn/create-icore

## 0.24.1

### Patch Changes

- 73ac9a8: fix: `--upload=none` projects no longer list the `multer` ambient types in the api/monolith/worker tsconfigs. `@types/multer` is stripped from the dependencies in that mode, and the leftover `types` entry broke the build with `TS2688` as soon as a dependency update stopped hoisting the package by accident.

## 0.24.0

### Minor Changes

- b684f78: Generated projects get `docs/SETUP.md`: which credentials to fill in, in which `.env` file, and where to find each one (Supabase, Firebase, Cloudinary, R2, D1). Next steps point at it, and `doctor` prints the same location next to every empty or placeholder key (it now also recognises `eyJ...` and an elided private key as placeholders).
- 3d634f8: `--local` preset (and a first wizard question): postgres auth + db and MinIO uploads with no external account. Generated `.env` credentials now match docker-compose (Postgres `icore:icore`, MinIO password, random `JWT_SECRET`), compose publishes the MinIO S3 port and creates the bucket (`minio-bucket`), and next steps print the `docker compose up -d …` line for the chosen providers.
- 65cda67: Add `create-icore migrate --dry-run`, `migrate --agent=<id>` (hand `ai-prompt` migrations to a coding agent) and the read-only `create-icore doctor` health report.
- 3c5667c: Add `--architecture=monolith`: one Node process hosting the gateway and the auth, upload and notes microservices over the in-process transport, with `microservices` staying the default.
- 5ed18a9: Five-minute quickstart: `docs/QUICKSTART.md` in the repo (no external account, `--local`), linked from both READMEs, and a generated `docs/QUICKSTART.md` in every scaffold with the steps for the providers that project chose (install, SETUP.md, `docker compose up`, dev).

### Patch Changes

- ea69aae: deps: lockfile bump of `cross-spawn` (7.1.2) and `websocket-driver` (0.8.3) to clear two new critical advisories in the security audit.
- a7ff363: deps: resolve the `mongodb` driver pulled in by `mongodb-memory-server-core` (7.5.0) to the 7.9 line, clearing critical advisory GHSA-qmhq-mh7j-xr7c (SRV validation) in the security audit.
- 06064ed: Fail fast at boot when `AUTH_TCP_SECRET` is empty in production (gateway and auth MS) instead of rejecting every auth request at runtime.
- d2cc3e8: CI runs two `--auth=none` combos through a real install, build and test (`scaffold-smoke-install`), because link-mode smoke cannot see a file importing a dependency the generator dropped.
- 2bec4ee: fix: clear two CodeQL alerts: trim trailing slashes of `API_ORIGIN` in the gateway banner without a backtracking regex, and build the smoke probe's throw-away email from `crypto.randomUUID()` instead of `Math.random()`.
- 8c7e67d: Docs: add CONTRIBUTING.md, CODE_OF_CONDUCT.md (Contributor Covenant 2.1) and .github/CODEOWNERS.
- 4eae5ed: Compose ships a `notes` service (`Dockerfile.ms-notes`), so the gateway boots in `docker compose` (it crashed on missing `NOTES_*` transport env); the gateway startup banner no longer prints the port twice or a Swagger line in production.
- 5c596ee: Docs: add SECURITY.md, refresh the root README and the CLI README flag table (postgres auth, all transports, `--payment`/`--jobs`/`--ai`/`--example`).
- e2d4f99: doctor: on `--jobs=bullmq` projects probe the jobs default `redis://localhost:6379` when `JOBS_REDIS_URL` is unset instead of warning that no Redis URL exists.
- bbc6756: Fix first-run problems: `--yes`/`-y` and a clear error instead of a silent exit 0 when there is no TTY; generated antd/mui clients now serve on 4200 to match `CLIENT_ORIGIN`; generated projects no longer ship the Redis tests that need `redis-memory-server`; a wrong password (or an unreachable Supabase) is now 401 / 503 instead of a generic 500.
- 16361a9: Fix `--auth=none` projects failing to build (`TS2307: Cannot find module 'cookie-parser'` in `configure-gateway.ts`); they now share the full gateway's `main.ts` and setup minus the cookie parser. One `isMonolith` / `hostedServices` helper replaces the copies of the monolith rules in the generator.
- 2ac11cf: Scaffold smoke: the install mode now runs the generated project's own tests, and the boot phase probes the booted gateway with the first-user login journey (unknown user 401, register, login, session, wrong password 401) and fails fast when its port is already taken.
- 168ecc1: docs: add the support-tier table (what CI proves per option) and a soak policy; the nightly smoke matrix gets a `run-seconds` dispatch input.
- 3fe4ae3: Tests: run each create-icore test run inside one temp root that is removed afterwards, instead of leaving ~60 generated projects per run in /tmp.

## 0.23.2

### Patch Changes

- b4740c6: Update scaffold golden fixtures for yarn 4.19.0.
- c517c44: Bump minor/patch dependencies and resync template-shell and manifest pins.
- d14d7fe: Bump remaining workspace minor/patch dependencies (bullmq, ioredis, bull-board, openai, anthropic sdk, MUI, antd, wrangler).

## 0.23.1

### Patch Changes

- 90500a3: Dependabot no longer proposes graphql 17: @apollo/server 5 peers graphql 16.

## 0.23.0

### Minor Changes

- 70fbaf1: Add the `--api=rest|graphql|both` option: `graphql` serves notes, profile and storage as GraphQL on `/api/graphql` (and the client uses it), `both` adds `/api/graphql` next to REST; auth, uploads, webhooks and admin stay REST. `rest` (default) output is unchanged apart from the shared guard/service refactor.
- 2e00159: feat(api): `PATCH /api/profile {name}` and GraphQL `updateProfile(name:)` (plus `name` on `GET /api/profile` and `me`). The display name is stored at the identity provider through the new `AuthStrategy.getProfile/updateProfile` (Supabase `user_metadata`, Firebase `displayName`, MongoDB field, Postgres column added automatically). The client profile pages, REST and GraphQL queries now read and save it; `GraphQL` clients no longer fall back to a REST request for saving.

### Patch Changes

- 88b9915: fix(api): `--api=both` shares one notes/upload microservice client between the REST and GraphQL surfaces (`forRoot()` is memoized), and `NotesController` takes `NotesGatewayService` directly instead of the `@Optional()` shim.
- df3ef8b: Generated clients no longer call the non-existent `POST /api/auth/refresh` on a 401: `createIcoreApi` passes no refresh token, so a 401 goes straight to logout and the login redirect instead of a 404 first.
- 4d7272d: `--auth=none` shadcn projects no longer ship `routes/__tests__/auth.callback.unit.test.tsx`, which imported a route that auth=none already excludes.
- 16a6886: fix(create-icore): a `--auth=none` gateway now rate-limits. Its generated `app.module.ts` registers the gateway's `throttlerOptions` (the `default` 120/min floor plus the scoped `auth-burst`/`ai-burst`) and the global `ContextAwareThrottlerGuard` as `APP_GUARD`; the guard used to live only in the auth module, so `rest` + `auth=none` had `ThrottlerModule` and no enforcement.
- 0786bda: CI coverage for `--api=graphql|both`: scaffold-smoke combos for `--ui=none` and `--auth=none`, a nightly leg whose boot phase makes a real `/api/graphql` round trip (public `health`, and a 401 for an anonymous guarded query), and a `graphql-codegen` validation step in the generated project's `ci.yml`.
- e2b0aee: fix: storage handlers answer 400 (not a 500 TypeError) for a repeated or non-string `path`/`bucket`/`prefix` parameter, and `tools/remove-notes.mjs` no longer uses a backtracking regex to strip the notes i18n keys (the two CodeQL alerts raised on the dev to main PR).
- cc70484: ci: run the create-icore tests on every PR. Its golden/matrix tests scaffold from the repo's `apps/` and `libs/`, which the Nx graph does not link to `create-icore`, so `nx affected` skipped them and `dev` went red after #417 and #422 behind a green PR.
- 0cceba6: fix(client): generated shadcn/mui clients typecheck in every mode. MUI 9 system props (`mb`, `fontWeight`, `alignItems`, ...) on `Typography`/`Stack` moved into `sx` (they were silently ignored at runtime), `TextField` `inputProps` -> `slotProps.htmlInput`, `nav.config.ts` keeps the `aiUsage` icon name for shadcn, the shadcn spec tsconfig loads `vite-plugin-pwa/react`, and the `--auth=none` shadcn `PageLayout` accepts the CASL gate props. Link-mode scaffold smoke now typechecks the client.
- 52d4230: GraphQL: an unexpected resolver error (not an `HttpException`) now answers HTTP 500 `INTERNAL_SERVER_ERROR` and is logged, instead of HTTP 200 with `errors[]`.
- 88f0a73: `snapshot-templates` now copies only files git knows (tracked, or untracked and not ignored), so a local `apps/api/.env`, agent state (`.claude-flow`, `ruvector.db`) and similar can no longer end up in `templates/` and the published tarball. The stale tracked copies under `templates/` are untracked.
- d01c4ce: Fix storage path traversal: `assertOwnership` and the list `prefix` (REST and GraphQL) now reject `..`, `.`, empty segments, backslashes and control characters, so `uid/../other/x` can no longer reach another user's files.

## 0.22.1

### Patch Changes

- 353b3d0: Fix --transport=nats on Nest 12: install @nats-io/transport-node (NATS v3) instead of the retired nats package; guard test pins transport drivers against @nestjs/microservices peers.
- 35edc51: Fix the Redis microservice transport ignoring its URL: ${PREFIX}_REDIS_URL is resolved to host/port/credentials/db/TLS, so non-default hosts and ports (and docker service names) work.

## 0.22.0

### Minor Changes

- 7d0827e: Add `--ui=none` to generate an API-only project without the React client, plus a notice when every option is `none`.
- 9e19a27: Upgrade NestJS to 12: generated projects (and `nx g @icore/workspace-plugin:microservice`) use Nest 12 (`nodenext`, explicit `reflect-metadata`, vitest client libs).

### Patch Changes

- f3f9223: Fix generated docker-compose.yml: ship Dockerfile.ms-payment, and drop the payment service (depends_on, PAYMENT_* env, Dockerfile) when payment=none.
- cf27366: Correct the NestJS 12 notes: the @nx/nest peer range is advisory, only the Cloudflare Workers host blocks the upgrade.
- 744e6a7: Document the NestJS 12 migration probe (what blocks it, how to repeat it) in the runbooks.
- 63ee045: Bump Nx and all `@nx/*` packages to 24.0.6 (repo and generated-project root manifest).

## 0.21.3

### Patch Changes

- d6f4a5b: Reject `--example=notes` with `--db=none` (when auth is enabled) with a clear error instead of generating a project that fails to compile. Adds a blueprint options reference runbook.
- 56736d1: Pre-approve `esbuild` and `workerd` build scripts in the generated `pnpm-workspace.yaml` so `--host=cloudflare` + pnpm installs no longer fail with `ERR_PNPM_IGNORED_BUILDS`.

## 0.21.2

### Patch Changes

- 694fbcb: Upgrade `tsup` to 9, `vite-plugin-pwa` to 2 (client-shadcn template), `@anthropic-ai/sdk` to 1.x (ai-orchestrator) and align `@types/node` with the Node 24 runtime. `postgres` 4 stays on 3.x: it is ESM-only and the CommonJS strategies cannot `require` it.
- 628d1bf: Bump minor/patch dependencies and upgrade Nx to 24 across the workspace and generated projects (nx 24.0.3 with its migrations, vitest 5.1, webpack 5.112, bullmq 6.5, bull-board 9.11, mongoose 9.11, and others); sync `_template-shell` and scaffold pins.
- 5f0c054: Add `.github/dependabot.yml` (PRs target `dev`, grouped security updates) and a weekly `security-audit` workflow running `yarn npm audit` (critical advisories block, high production advisories warn).
- ef82ac6: Pin `@bull-board/api`, `@bull-board/express` and `@bull-board/ui` to one exact version so generated `jobs=bullmq` projects no longer install two copies of `@bull-board/api` (TS2322 `ExpressAdapter` vs `IServerAdapter`).
- 6c2b488: Allow `argon2` build scripts in generated pnpm workspaces so `--auth=postgres` installs cleanly (pnpm 10+ failed with `ERR_PNPM_IGNORED_BUILDS`).
- cf17978: Upgrade `postgres` to 4 in the postgres auth and db strategies (ESM-only driver loaded via `require()` on Node 24; `PostgresAuthStrategyOptions.createSql` is a test seam).
- be95005: Fix 134 of 143 open Dependabot alerts (undici, axios, js-yaml, ip-address, fast-uri, brace-expansion and more) via lockfile bumps and root `resolutions`; bump `minimatch` to ^11 in create-icore. Remaining alerts documented in `docs/runbooks/dependency-upgrades.md`.

## 0.21.1

### Patch Changes

- 4ec5f20: Projects generated with `auth=none` no longer keep the `/reset-password` route, which imported the removed `components/auth` files, so the client's `vite build` succeeds.
- 4ec5f20: Projects generated without microservices no longer keep `libs/shared/src/local-transport.ts`, its tests, or its `index.ts` re-export, so they build after `@nestjs/microservices` is removed.

## 0.21.0

### Minor Changes

- 22142e0: Add Cloudflare D1 (`--db=d1`) and Cloudflare R2 (`--upload=r2`) providers.
- 680c24c: New `--host=cloudflare` option: generate a project that runs as one Cloudflare Worker (Durable Object sessions, D1, R2; Supabase for auth only).

### Patch Changes

- ba2c769: Bump `@idevconn/llm-router` to ^0.13.0 (ai-orchestrator + ai-client).
- fee0db2: Document the Cloudflare Workers G0 measurement: harness, live results and what they imply for the Workers phase.
- a30953d: D1 strategy can use a Workers D1 binding (`D1_DATABASE_BINDING`) instead of the REST API.
- fee3da2: Durable Object session store and throttler storage (inert until the Workers host lands).
- e88d911: Dockerfiles install python3/make/g++ in the builder stage so native addons (better-sqlite3) compile on Alpine.
- 0468ea4: Fix the repo lint that went red after the PnP dependency declarations: ignore peer-satisfying packages in `@nx/dependency-checks` and pin `@bull-board/ui` to the version of `@bull-board/api`, which removes the duplicate nested copy and the `as any` cast in `admin.module.ts`.

  Also drain antd's leaked 10 ms Form.Item debounce timers after every `client-antd` test, which was failing CI with `ReferenceError: window is not defined`.

- 0aff046: Restore generated-project `.yarnrc.yml` (node-modules linker), declare workspace-local build/runtime deps in every template manifest, and add ownership tests plus a migrate codemod for legacy projects. Validate CLI flag values (a typo like `--package-manager=yarn.` used to silently produce a PnP project), stop the `--` separator from swallowing the next flag, and prune the auth=none `@icore/shared` / `@icore/template-shared` barrels from the template instead of hardcoding them (fixes `api:build` TS2305 on the session-store exports).
- 0aff046: Ship template dotfiles with underscore prefix to prevent npm publish dropping .yarnrc.yml and forcing Yarn PnP mode.
- b7a80fa: Record the requester's decision on the Durable Object latency and that Smart Placement was not tested in the Workers G0 results.
- fd4a499: Add an in-process `local` microservice transport (`X_TRANSPORT=local`) to `@icore/shared`, the first building block for running the gateway and microservices in one Cloudflare Worker. Not offered by `create-icore` yet.
- dd30220: Session stores no longer put the session id (a secret) in the refresh-lock timeout error.
- cf87f53: The migration registry is written prettier-formatted, so regenerating it no longer fails the CI format check.
- 62ebfdf: Fix the gateway rate limiter: the named throttlers `auth-burst` and `ai-burst` (10 requests a minute) applied to every route, so profile, notes and storage were limited too. They now count only the routes that declare `@Throttle` for their name, `rag/query` declares its own, and a generous `default` limiter (120/min) keeps every other route limited.
- 88b6c40: Cloudflare Workers host app (`apps/worker`) with a workerd smoke test; inert until `--host=cloudflare`.
- cf2922d: `--host=cloudflare` projects serve the built client from the Worker (assets binding) and ship a deploy workflow.

## 0.20.0

### Minor Changes

- 0b3f8ae: Forgot password for Supabase and Firebase: login-page link, in-app /reset-password, POST /auth/password/forgot (always 200) and /password/reset (ends all other sessions), new VITE_AUTH_HAS_PASSWORD_RESET flag; AuthStrategy gains requestPasswordReset/confirmPasswordReset (third-party implementers must add them)
- 45448ca: New --session=redis|memory option: run login sessions in the gateway process (SESSION_STORE=memory) so small projects need no Redis service; the generated docker-compose drops Redis when nothing else uses it. Default stays redis. Gateway: SESSION_STORE switch, InMemorySessionStore with 30-day expiry, loud warning and a production acknowledgment (SESSION_STORE_ALLOW_MEMORY=true)

### Patch Changes

- 07a1113: Fixes the CodeQL suppression comment added in a prior patch — GitHub's `// codeql[rule-id]` directive must sit immediately adjacent to the specific flagged argument, not just before the statement it's part of. The `oauth_state` cookie write's suppression is repositioned inside the `res.cookie(...)` argument list, directly before `state`, matching the pattern that actually worked for the equivalent (now-deleted) `icore_rt` cookie suppression.
- 13d65b9: Scaffolded docker-compose.yml now honors --transport (was hardcoded to redis); document that Redis is always required for BFF sessions
- 9283ac7: Bump patch/minor dependencies across the workspace (NestJS 11.2.7, @anthropic-ai/sdk 0.131, openai 7.27, firebase-admin 14.5, supabase-js 2.117, vitest 5.0.3, eslint 10.11, vite 8.3.2 and others); no majors
- d9a06fd: Logout and admin revoke-user now revoke the provider refresh token that was current at deletion (atomic GETDEL) instead of a possibly-rotated earlier read, and a refresh that loses to a concurrent logout revokes the token pair it just minted; SessionStore.update/delete now return whether/what they changed
- 28c5b9a: Wizard, generated README and docs said "MUI 6" while the client-mui template ships MUI 9
- 0551f10: pnpm projects boot: generated pnpm-workspace.yaml now sets shamefullyHoist so built microservices find firebase-admin/ioredis/etc. at the root node_modules (they crashed with "Cannot find module" under pnpm's strict isolation); nightly scaffold smoke waits 90 s instead of 25 s so such crashes are no longer false greens
- a36225b: Run the RedisSessionStore contract test locally without docker: falls back to a throw-away redis-memory-server when no Redis is reachable (test infrastructure only)
- 5c7a898: Fix a session-refresh race: a request that lost the refresh race no longer deletes the winner's fresh session, the in-lock auth RPCs (refresh/verify) time out after 8 s and the refresh lock TTL is 30 s so a hung auth MS fails fast with 503 instead of letting the lock expire, and RedisSessionStore.update no longer resurrects a deleted session
- 595450f: Signup with Supabase "Confirm email" no longer 500s: gateway answers 202 confirmation_required, clients show the check-email screen, emails link to CLIENT_ORIGIN, unconfirmed login is a clear 403; CLI prints the Supabase/Firebase URL setup notice
- d0e31d5: Generated projects now ship the same dependency versions as this repo (Nx 23, ESLint 10, vitest 5, jsdom 30, …) instead of a stale hand-maintained shell; a drift test + sync script keep them aligned

## 0.19.0

### Minor Changes

- c5458b0: Replaces the hybrid Bearer-access-token + httpOnly-refresh-cookie auth
  model with a full BFF (Backend-For-Frontend) pattern: the browser now
  holds only an opaque, httpOnly `icore_sid` session cookie. The gateway
  resolves identity from a new Redis-backed `SessionStore`, transparently
  refreshing the underlying provider (Supabase/Firebase/MongoDB/Postgres)
  token pair server-side under a distributed lock. CSRF protection is now a
  global guard covering every mutating route, not just `/auth/refresh`.
  Requires a new `SESSION_REDIS_URL` env var on the gateway. Breaking change:
  every existing session is invalidated on deploy (forced re-login).

  The role claim is resolved at session-creation time (and re-resolved on
  every server-side refresh) and stored on the session record, so CASL
  `@CheckAbility` gates, the admin revoke-user route and Bull Board keep
  working without a per-request `auth.verify`. Bull Board now authenticates
  from the session cookie instead of an `Authorization: Bearer` header, CSRF
  exemptions are declared with a `@SkipCsrf()` decorator instead of a
  hardcoded path allowlist, and `--client=antd|mui` scaffolds ship with
  `VITE_AUTH_HAS_OAUTH=false` until those templates get a session-bootstrap
  equivalent.

### Patch Changes

- d872dc1: Suppresses a CodeQL false positive flagging the `oauth_state` cookie write in `oauthStart` as clear-text storage of sensitive data — it's an httpOnly, Secure (in prod), SameSite cookie, the correct OWASP-recommended pattern for a short-lived anti-CSRF nonce, not a vulnerability.
- 935dba2: Fixes a real crash: the Kafka transport (`libs/shared/src/transport.ts`) relied on kafkajs's own default of 5 connection retries (~10s of backoff) before its connect promise rejects — unlike every other broker transport (Redis, NATS, MQTT, RabbitMQ), which already override their client's defaults for infinite retry. A Kafka broker that's merely slow to come up on boot (or genuinely down) crashed the gateway/microservice process instead of idling and reconnecting once reachable, caught by the nightly `Scaffold Smoke Matrix`'s `no-upload-kafka-shadcn` combo. Now sets `retry: { retries: Infinity }` on the Kafka client, matching the resilience behavior every other transport already has.
- 7625116: Closes the `client-antd` / `client-mui` OAuth session-bootstrap gap
  (GitHub issue #330) left open by the BFF session-auth migration. Both
  templates now ship an `AuthBootstrap` component (parity with
  `client-shadcn`'s) that resolves the logged-in user from the `icore_sid`
  session cookie via `GET /auth/session` on mount, wired into each
  template's `main.tsx` around `<RouterProvider>`. `writeClientEnv`
  (`tools/create-icore/src/lib/scaffold-env.ts`) no longer forces
  `VITE_AUTH_HAS_OAUTH=false` for `--client=antd|mui` — the OAuth button now
  follows the same auth-provider capability rule as every other UI
  template, since the OAuth redirect-to-`/dashboard`-with-cookies-only flow
  now works on all three.

## 0.18.0

### Minor Changes

- ba10459: Cross-checked a downstream project that already shipped the httpOnly-cookie-auth feature and ported three hardening fixes it found:

  - `verifyCsrf` now compares the CSRF cookie/header with `timingSafeEqual` instead of `===` (timing-attack surface).
  - The gateway now sets Express `trust proxy` (1 hop, production-only) so per-IP rate limiting keys on the real client IP behind a reverse proxy/load balancer, not the proxy's own IP.
  - Added `POST /auth/session/adopt` plus client-side hash-fragment detection in the magic-link and OAuth callback routes, for Supabase projects configured to use the implicit auth flow (a valid, per-project Supabase setting outside this scaffold's control) — without it, such a project's magic-link/OAuth login would silently discard a real, valid Supabase session sitting unused in the URL hash fragment.

  Also fixes a token-substitution vulnerability found while implementing the last item: `session/adopt` now cross-validates that the supplied access and refresh tokens actually belong to the same user (via a real `authClient.refresh()` call) before adopting either.

## 0.17.0

### Minor Changes

- b434707: Move the refresh token out of localStorage into an httpOnly cookie (XSS hardening); the access token now lives in memory only. Adds CSRF double-submit protection on `/auth/refresh`, fixes a cross-tab refresh-rotation race via the Web Locks API, and switches `POST /auth/logout` to read the refresh cookie instead of the request body. Also bumps the scaffolded `@idevconn/api-client` pin in `_template-shell` to match root.

  Final-review fix wave: fixes a critical dead mid-session refresh path (the gateway's `/auth/refresh` response was missing the sentinel `refreshToken` field the real `@idevconn/api-client` library hard-requires, silently logging every user out on access-token expiry); restores `client-mui`/`client-antd` to compiling and logging in after the shared auth store trim (no `AuthBootstrap` wiring for these two yet — that remains a follow-up); hardens `logout()` so a revoke failure no longer leaves the refresh cookie alive, now logged via `Logger.warn` for ops visibility; clears a stale persisted user on a failed silent refresh and skips that refresh call entirely on anonymous page loads; and documents `CLIENT_ORIGIN`.

  Adding `typecheck` to CI's `check` job matrix is a valuable follow-up recommended by the review, but is deliberately NOT included in this PR — `client-mui` currently has 18 pre-existing, unrelated MUI prop-type errors that would immediately turn that check red for every PR in the repo. Do this once those are fixed separately.

### Patch Changes

- 38a49bf: Suppress a CodeQL false positive (`js/clear-text-storage-of-sensitive-data`) on the httpOnly refresh-cookie write in `libs/shared/src/http/auth-cookies.ts` — the rule doesn't account for `httpOnly`/`Secure`/`SameSite` cookie attributes, which is the actual (OWASP-recommended) protection this code already applies.
- 95b28a5: Bump smoke-scaffold.mjs's serve-log crash tail from 40 to 200 lines so the actual crash line survives when a busy service (e.g. the api gateway) floods the tail before the failure is detected.

## 0.16.3

### Patch Changes

- 11ebda4: Fix `MongoDbDBStrategy` build failure against mongoose >=9.10.0: `getModel()` now casts the freshly-created `Model` before storing it in the `Map<string, Model<unknown>>` cache, matching the existing cast on the read path. Newer mongoose releases tightened `Model`'s generic variance, making the unqualified assignment a TS2345 error. A fresh `npm`/`pnpm`/`yarn install` in a scaffolded project resolves the `^9.9.5` range to the latest 9.x, so this broke every `db=mongodb` scaffold regardless of package manager.

## 0.16.2

### Patch Changes

- a5edb20: `create-icore` no longer reports "Project scaffolded / Done" when the post-scaffold package-manager install fails (e.g. npm's `EALLOWSCRIPTS` in project-scoped installs). The CLI now checks the install exit status and, on failure, warns and prints manual fallback install steps instead of the success/"next steps" block.

## 0.16.1

### Patch Changes

- cb110d7: Fix two scaffold bugs surfaced by the nightly Scaffold Smoke Matrix: `ai-orchestrator` crashed at boot on `ai=llm-router` combos (missing explicit `build` target caused the serve executor to resolve the wrong dist path), and `api:lint` failed `@nx/dependency-checks` on `ai=none` combos (unused `@idevconn/ai-usage` dependency was never pruned from `apps/api/package.json`).

## 0.16.0

### Minor Changes

- 0b0aacc: Add `@idevconn/ai-usage`-backed AI usage tracking: the ai-orchestrator MS records every LLM call through the same `DBStrategy` contract every other feature uses (supabase/firestore/mongodb/postgres, or an in-memory `FakeDBStrategy` when `DB_PROVIDER=none`) — not a Supabase-specific client — via its own `ai-usage-db.provider.ts`, wired independently of the notes demo's db axis so it works even with `example=none`. Exposes `ai.usage.summary`/`ai.usage.timeseries` message patterns; the gateway mounts `AiUsageModule` at `/api/admin/ai-usage/*`, guarded by `@CheckAbility('read', 'AiUsage')` (left ungated when `authProvider=none`, since there's no login at all in that mode). client-shadcn gets an admin-only `/admin/ai-usage` dashboard (stat cards, provider/operation/key-source/user breakdown tables, daily usage table). client-mui/client-antd parity and by-user email enrichment (needs a new `auth.getUser` RPC) are follow-ups, not included here.

### Patch Changes

- 0a29dc0: CI: bump `changesets/action` from the floating `v1` tag to a pinned `v2.1.2` commit in `.github/workflows/release.yml`. `v1` only supports `@changesets/cli` v2 (per the action's own README); this repo bumped `@changesets/cli` to `^3.0.1` in the same release that first regressed (0.14.0), and `v1`'s tag-push path silently stopped pushing git tags/GitHub Releases for every release since (0.14.0 through 0.15.0 all published to npm correctly, but got no tag or release — recovered manually). `v2` also defaults to pushing via the GitHub API instead of a local git push, the more likely actual fix. Renamed the action's `publish`/`version` inputs to `publish-script`/`version-script` and `outputs.hasChangesets` to `outputs.has-changesets` to match v2's renamed API.
- 6c6dbd2: Bump `@idevconn/llm-router` to `^0.12.1` (patch, published minutes after `0.12.0`) — fixes a real bug in `GeminiStrategy.generate()`: `maxTokens` was silently ignored, never wired into Gemini's `generationConfig.maxOutputTokens`. Gemini is this repo's default `AI_PROVIDER`, so `ai.generate`/`ai.orchestrate` calls against it were not honoring the caller's token cap before this fix. No type/API surface change — runtime-only diff (`dist/gemini.js`).
- ee065d1: Bump `@idevconn/llm-router` to `^0.12.0` (from `^0.10.0`) — additive-only release (multi-turn `messages` support alongside `prompt`, new `withRetry`/`withCircuitBreaker`/`withRateLimit` strategy wrappers, corrected dual ESM/CJS `exports` typing). No breaking changes to the `LlmRegistry`/`Orchestrator`/`TaskRouter`/provider-strategy surface this repo uses. Fixed one real fallout: `FakeLlmStrategy.generate()` assumed `opts.prompt` was always a string — it's optional now that `messages` is a valid alternative — so it falls back to the last message's content.

## 0.15.0

### Minor Changes

- cb3f111: `ai: 'llm-router' | 'none'` CLI/generator option — the AI orchestrator microservice (added in a prior PR) is now optional and removable exactly like `payment`/`jobs`. `ai=none` (the default) strips `apps/microservices/ai-orchestrator`, `apps/microservices/ai-orchestrator-e2e`, `libs/ai-client`, `apps/api/src/app/ai`, `Dockerfile.ms-ai`, the docker-compose `ai` service, and the corresponding deps/tsconfig-paths/blueprint entries. Verified with real end-to-end scaffolds (`smoke-scaffold.mjs --ai=llm-router`, typecheck-clean) in addition to the fixture-based unit tests. CI's scaffold-smoke matrix and the docker-build matrix now cover the `ai` axis too.
- ae2816c: Add `apps/microservices/ai-orchestrator`, a new microservice wrapping `@idevconn/llm-router` (provider-agnostic LLM registry + orchestrator/task-router + RAG via `PgVectorStore`) behind the gateway↔MS RPC pattern. New `libs/ai-client` (gateway-side client), `apps/api/src/app/ai` (`POST /api/ai/{generate,orchestrate,rag/query}` + `GET /api/ai/providers`, guarded by `AuthGuard` + a named `ai-burst` throttle), `Dockerfile.ms-ai`, and a `docker-compose.yml` `ai` service. Closes the "no AI Orchestrator" architecture gap flagged by the third-party iCore infrastructure audit. CLI/generator optionality (`ai: 'llm-router' | 'none'`) ships in a follow-up PR — this PR always includes the feature.
- 8f713b6: `PostgresAuthStrategy` now hashes new passwords with argon2id instead of bcrypt (OWASP's current recommendation). Backward-compatible by design: existing bcrypt hashes (`$2a$`/`$2b$`/`$2y$` prefix) still verify — `signIn` picks bcrypt or argon2id based on the stored hash's format — and get lazily rewritten to argon2id in `_icore_users.password_hash` right after a successful bcrypt login. No forced password reset, no downtime, no separate migration job; a live deployment will hold a mix of both hash formats indefinitely, which is expected. P2 item #11 from the third-party iCore infrastructure audit.
- 840db37: Added a MinIO storage provider (`upload: minio` at scaffold time) — a self-hosted, S3-compatible `StorageStrategy` with no mandatory external SaaS dependency, also compatible with Backblaze B2, Cloudflare R2, and Amazon S3 by pointing `MINIO_ENDPOINT` at that provider's endpoint. Bucket creation is lazy (on first upload), matching the "no dashboard step" self-hosted use case. Added a `minio` service to `docker-compose.yml` (idle unless `STORAGE_PROVIDER=minio`) with a persistent volume and admin console bound to `127.0.0.1:9001`. P2 item #9 from the third-party iCore infrastructure audit.
- f0d5f5d: `client-shadcn` is now a PWA, not just an SPA: `vite-plugin-pwa` generates a manifest + service worker (`registerType: 'autoUpdate'`), with a strict cache policy — `/api/*` is `NetworkOnly` (auth/session/business data must never be served stale or offline), static assets get `StaleWhileRevalidate`/`CacheFirst`. Added `UpdatePrompt` (reload toast when a new version is available) and `OfflineBanner` (shown while `navigator.onLine` is false). Placeholder icons are generated flat-color PNGs — see the new `apps/templates/client-shadcn/README.md` for what to replace before shipping. P2 item #10 from the third-party iCore infrastructure audit; `client-antd`/`client-mui` are not covered by this PR.

### Patch Changes

- 4825c91: Aligned `.nvmrc` and `.github/actions/setup/action.yml`'s `setup-node` step to Node 24, matching all 5 Dockerfiles (`Dockerfile.gateway`, `.ms-auth`, `.ms-jobs`, `.ms-payment`, `.ms-upload`) and the release workflow, which already ran Node 24 — previously `.nvmrc` (22) and the PR pipeline's setup action (22) were out of step with what Docker/release actually run, an untested version skew between local dev and the shipped runtime. P1 item #6 from the third-party iCore infrastructure audit.

  Note: `Dockerfile.ms-payment` is not currently copied into generated projects by `tools/create-icore/scripts/snapshot-templates.mjs`'s `PATHS_TO_COPY` list (unlike the other 4 Dockerfiles) — a separate pre-existing scaffold gap, out of scope for this patch.

- 1357c51: Docs: record the rationale behind the P0/P1 fixes from the third-party iCore infrastructure audit (PR #275–282) — Bull Board auth, Swagger production gate, Postgres refresh-token hardening, RabbitMQ durability, docker-compose volumes/port binding, Node 24 alignment, generated-project CI workflow, and the client Dockerfile. New runbook `docs/runbooks/third-party-infra-audit-fixes.md`; updated `AGENTS.md` and `docs/runbooks/local-docker.md` to match current behavior.
- 7af9b34: Gate the Bull Board admin UI (`/api/admin/queues`) behind a bearer-token + admin-role check, since it was previously mounted as raw Express middleware and never passed through the global AuthGuard.
- 6445450: Added `Dockerfile.client` — a production Dockerfile for the React client, which previously had no Docker path at all (only the gateway and 4 microservices did). Multi-stage: `node:24-alpine` builder runs `vite:build` (the actual Nx target name for the client app — not `build`), then an `nginx:1.27-alpine` runtime serves the static output with SPA fallback (`nginx.client.conf`, `try_files ... /index.html`). VITE_-prefixed env vars are build-time only for a static SPA (no runtime `.env`), so they're accepted as build ARGs defaulting to `apps/client/.env.example`'s values. Wired into `snapshot-templates.mjs`'s `PATHS_TO_COPY` so generated projects receive both files. P1 item #8 from the third-party iCore infrastructure audit.

  Verified end-to-end (not just typechecked): scaffolded a real project, ran `docker build -f Dockerfile.client`, started the resulting container, and confirmed both `/` and an arbitrary deep route return the SPA shell (200), proving the nginx fallback works — this path had never been exercised by any existing test or CI job (`client` isn't in the `scaffold-smoke` matrix's `--projects` list).

- 1e94eb7: `docker-compose.yml`: added named volumes (`icore_postgres_data`, `icore_redis_data`) for the postgres and redis data directories, since neither had a persistent volume and `docker compose down` silently discarded all data. Bound the postgres port to `127.0.0.1:5432:5432` instead of `5432:5432` — local `psql`/tooling on the host keeps working, but the port is no longer reachable from outside the host by default. P1 item #5 from the third-party iCore infrastructure audit.
- 576e565: Docs: add the missing "MinIO / S3-compatible" provider section to `AGENTS.md` (env vars, setup, docker-compose service — PR #284 shipped the code but not this doc), and update `docs/runbooks/third-party-infra-audit-fixes.md`'s P2 section from "backlog, not yet shipped" to a solved table with PR links (#284–286), matching the P0/P1 sections.
- 5c14867: Harden `PostgresAuthStrategy` refresh-token handling: tokens are now stored as a SHA-256 hash (never plaintext) in `_icore_sessions`, and replaying an already-rotated refresh token now revokes the entire session lineage (reuse detection) instead of just failing the single request. Note: this changes the `_icore_sessions` schema (`refresh_token` → `token_hash`, `family_id`, `revoked_at`) — existing deployments must drop/recreate the table or add these columns manually before upgrading, since this strategy has no formal migration tooling.
- 46b6062: RabbitMQ transport now declares queues with `durable: true` instead of `durable: false`, so queued messages survive a broker restart instead of being dropped.
- 4287643: Generated projects now ship a `.github/workflows/ci.yml`. Previously `tools/create-icore`'s `snapshot-templates.mjs` never copied `.github` from the root repo (which wouldn't have made sense anyway — this repo's own `pipeline.yml` publishes the `create-icore` package itself and runs scaffold smoke tests against every provider combo, none of which applies to a generated project), so every scaffolded project came out with zero CI/CD. Added a thin, package-manager-agnostic Nx-affected pipeline (`tools/create-icore/_template-shell/.github/workflows/ci.yml`, wired in via `SHELL_OVERRIDES`) that runs `nx affected -t lint test build` on every PR and on push to `main`/`dev` — no deploy step, that's left to the product. P1 item #7 from the third-party iCore infrastructure audit.
- f192783: Disable the Swagger UI/JSON (`/api/docs`) when `NODE_ENV=production`, since it previously had no production restriction and exposed the full API contract publicly.

## 0.14.2

### Patch Changes

- 2df7587: Bump scaffolded projects' `typescript` dependency to `^6.0.3` — every generated tsconfig sets `ignoreDeprecations: "6.0"` (added by the Aug 25 NX migration), which TypeScript 5.9 rejects with `TS5103: Invalid value for '--ignoreDeprecations'`, failing `shared:build` in every pm × provider combo of the nightly scaffold smoke matrix.

## 0.14.1

### Patch Changes

- f07d0d7: Add a CI route-integrity check (`tools/create-icore/scripts/check-route-integrity.mjs`) guarding against `@tanstack/router-generator` silently overwriting an emptied route file with its default `Hello` scaffold — catches empty routes, `Hello` scaffolds, and layout routes missing `<Outlet />` in `apps/templates/client-*` before they ship. Documented the risk and the route-file protection rule in `AGENTS.md`.

## 0.14.0

### Minor Changes

- 48139f8: Bump `bullmq` (^5.81.3 → ^6.2.1) and `@bull-board/api`/`@bull-board/express` (^7.2.1 → ^9.4.0). Checked against usage: no reliance on bullmq's removed repeat/legacy-repeatable APIs, `Queue#client`/`redisVersion`, `Worker#resume()`, debounce, or paused job-state filtering; `ioredis` is already an explicit dependency, not relying on bullmq's bundled one. bull-board's only breaking change (7→8, `dateFormats` shape) isn't used here.
- be73d4f: Bump `@changesets/cli` (^2.31.1 → ^3.0.1), `@changesets/parse` (^0.4.3 → ^1.0.0), `ioredis` (^5.11.1 → ^6.0.0), `js-yaml` (^4.3.1 → ^5.4.0), `jsdom` (~29.1.1 → ~30.0.1), `prettier` (~3.8.5 → ~3.9.6), and `webpack-dev-server` (5.2.6 → 6.0.0).

  Notes:
  - `js-yaml` v5 dropped `@types/js-yaml` (types are now bundled) — removed from `tools/create-icore`'s devDependencies.
  - `ioredis` v6 defaults to the RESP3 wire protocol; pinned `protocol: 2` in both IORedis connection sites (`apps/microservices/jobs/src/app/redis-connection.ts`, `libs/jobs-client/src/lib/jobs-client.service.ts`) since bullmq's Lua-script reply parsing is only verified against RESP2.
  - `@changesets/cli` v3's `changeset tag` → `changeset git-tag` rename and the "exit 1 on no unreleased changesets" change don't affect our workflow — `.github/workflows/release.yml` never calls the CLI directly for those cases; `changesets/action@v1` orchestrates both. That action/CLI-v3 interaction is otherwise unverifiable outside a real push to `main`.
  - `webpack-dev-server` v6 requires webpack `^5.101.0` (we're on `5.109.2`) and drops CLI flags/sockjs/`bypass`/`internalIP` — none used here.

### Patch Changes

- 30c9db4: Bump @nestjs/* dependencies from ^11.2.2 to ^11.2.3 (patch release) across the gateway, microservices, and generated scaffold templates.
- c13711e: Payment MS no longer crash-loops in production when PayPal credentials are missing. The `PaymentRegistry` factory now always registers a strategy for the configured provider — a real one when creds are present, otherwise `FakePaymentStrategy`, which rejects payment calls with a 503 until creds are set.

## 0.13.0

### Minor Changes

- 5e67c23: Add the `create-icore migrate [--to=<version>] [--continue]` CLI subcommand — consumes the `registry.json` shipped by the migration-registry pipeline (a separate, already-merged plan) to walk an already-scaffolded project through pending migrations. Mechanical fixes apply and commit automatically; fixes needing judgment print a description and the real diff, then pause for the user's own coding agent to apply and commit (marker convention: `migrate: <id>`). Progress is tracked entirely via git-log commit-message markers — no state file, so re-running the same command always resumes correctly. No real migration entries or codemods are authored yet; this ships only the mechanism.

### Patch Changes

- ef03f7c: Two small antd client-template cleanups flagged in PR7's review: renamed all 13 uses of the deprecated `Space` `direction` prop to `orientation` (antd 6.x, same values, no behavior change) across the auth components; promoted the `window.matchMedia` jsdom polyfill from being localized to `LoginForm.spec.tsx` into a shared `src/test-setup.ts` wired via vitest's `setupFiles`, so future antd-responsive-component tests in this template get it automatically instead of needing their own copy.
- a501213: Archive the "Scaffold Generator Gaps" plan's execution record (task briefs/reports from its 6-task subagent-driven-development run, previously only gitignored local scratch, never committed) plus the 3 remaining plan docs (PR3 auth MS security, PR4 shadcn UI gaps, PR5 dependency plumbing) from the ongoing postgres+shadcn blueprint gap-closing series. Docs only, no code changes.
- 5b5e3f7: Add the data pipeline for a future `create-icore migrate` command (sub-project 1 of 2; the CLI itself is a separate, later piece of work). `blueprint.json` now records a `generatorVersion` field. Migration metadata for a future generator fix can be authored as an optional `.changeset/<slug>.migration.yml` sibling file (never inside the changeset's own frontmatter — `@changesets/parse` can't tolerate non-string frontmatter values). A new `nx build create-icore` step (`build-migration-registry`, alongside the existing `snapshot-templates` step) bakes any authored `.migration.yml` files into a versioned `tools/create-icore/migrations/registry.json`, computing the target version from the batch's pending changesets and validating each entry (duplicate id, orphaned migration file, zero-file glob match, missing codemod file — all release-blocking). No real migration entries are authored yet and no `migrate` CLI exists yet; this PR only ships the plumbing.
- 336161f: Bump the mui client template's `@mui/material`/`@mui/icons-material` from v6.5.0 to v9.2.0 (MUI skipped v8 entirely — the published sequence jumps straight from 7.3.11 to 9.0.0). The template has no `Grid`/`slotProps`/`componentsProps` usage, so the only required change was renaming 3 icon imports whose un-suffixed "Outline" aliases were removed as duplicates of the "Outlined" versions: `CheckCircleOutline`→`CheckCircleOutlined`, `PersonOutline`→`PersonOutlined`, `MailOutline`→`MailOutlined`. React 19/TypeScript 5.9/Emotion 11.14 already exceed v9's peer-dependency floor.
- 95982e8: Fix two auth contract gaps in generated projects: the auth MS now re-mints the session after assigning a user's initial role, so the first JWT a client receives already carries it (previously only visible after the next login/refresh); the client's create-api.ts now overrides @idevconn/api-client's snake_case token-field defaults to match the gateway's camelCase AuthSession contract, so automatic token refresh actually works instead of silently no-op'ing and force-logging-out users at JWT_EXPIRES_IN.
- 4d4596b: Fix two TCP RPC boundary bugs in the generated auth stack: auth.setRole/auth.magicLink.send now return {ok:true} instead of bare void (an empty TCP response crashes the gateway's firstValueFrom() with "no elements in sequence"), and PostgresAuthStrategy now throws RpcException instead of plain Error so domain error codes (invalid_credentials, user_already_exists, invalid_refresh_token) survive the TCP hop and map to the correct HTTP status at the gateway instead of a generic 500.
- 803beb2: Close two auth MS security gaps: add an opt-in HMAC transport guard (AUTH_TCP_SECRET) so the auth MS's TCP port rejects unsigned requests once configured, closing an admin-role-escalation hole where any process reaching the port could call auth.setRole directly; add AuthStrategy.revoke() (postgres/mongodb/fake implemented, supabase/firebase throw not_implemented pending their own session-tracking design) wired to a new POST /auth/logout route, so a leaked or stolen refresh token — or a shared-machine logout — can actually end that session instead of living until its natural 7-day expiry.
- 4b7aa6a: Fix two shadcn client UI gaps: LoginForm now gates the OAuth buttons and magic-link toggle behind VITE_AUTH_HAS_OAUTH/VITE_AUTH_HAS_MAGIC_LINK (written by the generator based on --auth=<provider>) instead of always rendering them, since postgres and mongodb don't implement either and clicking guaranteed a request failure; globals.css now defines the --color-popover and --color-accent tokens that dropdown-menu.tsx and dialog.tsx already reference, which previously compiled to a no-op (transparent background) since the tokens didn't exist. Also fixes `writeClientEnv` appending a second, contradictory VITE_AUTH_HAS_OAUTH/VITE_AUTH_HAS_MAGIC_LINK line onto the generated `apps/client/.env` instead of replacing the `.env.example` placeholder in place — the generated file no longer has each key defined twice with opposite values.
- 7cabf31: Fix two dependency-wiring gaps: the root package.json's @types/bcrypt + @types/jsonwebtoken pnpm-hoisting workaround now also applies to authProvider=postgres (previously mongodb-only, even though the postgres strategy imports the same two packages); writeProvider() now merges the chosen auth/storage/db provider's own workspace alias + raw deps into the microservice's package.json instead of only ever removing the unchosen providers' entries — previously a fresh postgres (or any non-hardcoded-default) generation had zero declared dependency on its own provider package, working only by yarn's node_modules hoisting and breaking under pnpm/npm's stricter isolation.
- 112c0d9: Implement AuthStrategy.revoke() for supabase and firebase (previously not_implemented stubs from PR3). Supabase: exchanges the refresh token via refreshSession() then calls admin.signOut(accessToken, 'local'), ending exactly that one session. Firebase: exchanges via identityToolkit.refresh() + verifyIdToken() to derive the uid, then calls adminAuth.revokeRefreshTokens(uid) — Firebase has no per-session revoke primitive, so this ends every session for that user (documented SDK limitation, covered by a dedicated contract-test variant rather than silently treated as equivalent to per-session revoke). The shared AuthStrategy contract gains a revokeIsUserWide flag so both revoke shapes are correctly tested.
- 14d9e26: Fix the same OAuth/magic-link gating gap PR4 closed for client-shadcn, now for client-mui and client-antd: LoginForm was rendering the Google/GitHub buttons and magic-link toggle unconditionally even though postgres/mongodb don't implement either. Also fixes a related generator bug found during this work — client-mui's and client-antd's .env.example files were missing the VITE_AUTH_HAS_OAUTH/VITE_AUTH_HAS_MAGIC_LINK placeholder lines entirely (only client-shadcn had them), so writeClientEnv's regex-replace silently never wrote either var for --ui=mui/--ui=antd scaffolds.
- 811504d: Three polish fixes for error handling and replay protection: (1) wire-provider.ts's mergeJsonDeps/stripJsonKeys/stripTsconfigKeys now only swallow ENOENT (file legitimately absent in partial fixtures) instead of every error, so a malformed JSON or write failure surfaces instead of silently reproducing a missing-dep bug; (2) scaffold-strip.ts and scaffold-auth-none.ts's stripTsconfigPath functions now clean up trailing commas left by regex-based path stripping, preventing invalid JSON in tsconfig.base.json when the next function tries to parse it; (3) the auth MS's opt-in HMAC transport guard now includes a signed timestamp with a 30s clock-skew tolerance, so a captured valid signed request can no longer be replayed indefinitely — only within that window. Changes the wire format of signed TCP payloads (adds \_ts alongside \_sig); safe since gateway and auth MS are always scaffolded and deployed together.

## 0.12.2

### Patch Changes

- 3840e61: Bump nx to 23.0.1, fix webpack-cli 7 --node-env removal in auth/notes/payment/jobs/upload, generate POSTGRES_URL/JWT_SECRET for postgres auth/db provider, ship components.json and wire up dialog/dropdown-menu in the shadcn client template.
- e971374: Fix snapshot-templates.mjs silently reverting the PM-agnostic (npx) husky pre-commit hook back to the repo's own yarn-based one on every build.

## 0.12.1

### Patch Changes

- a7bf43e: Fix webpack-cli --node-env flag (removed in v7), use env object instead; fix husky hooks to use npx for PM-agnostic execution; fix lint-staged --config package.json to avoid picking up node_modules linter configs

## 0.12.0

### Minor Changes

- 3289ca0: Add PostgreSQL auth strategy (@icore/auth-postgres): bcrypt + JWT, users and sessions stored in auto-created \_icore_users / \_icore_sessions tables, selectable via --auth=postgres

## 0.11.0

### Minor Changes

- e2882fb: Add PostgreSQL direct DB strategy (`--db=postgres`) using postgres.js with JSONB document storage and auto-created GIN indexes.

### Patch Changes

- d6fc6f5: Use environment variable substitution for postgres credentials in docker-compose

## 0.10.2

### Patch Changes

- c09ce95: Fix landing page: tailwindcss version now resolves from app package.json when absent from root; iCore scaffold version embedded via build-time constant; RTL aside toggle button and border use logical CSS properties.
- 874dbb7: fix: replace window.location.reload with i18next.changeLanguage in LayoutHeader
- 31c34e6: fix: generate CASL-free PageLayout when auth=none

## 0.10.1

### Patch Changes

- 16f955a: Migrate firebase-admin to v14 modular API (firebase-admin/app, firebase-admin/auth, firebase-admin/storage, firebase-admin/firestore).
- 16f955a: Write .npmrc with legacy-peer-deps=true for npm scaffolds to fix peer dep resolution failures with @nx/\* micro-version skew.

## 0.10.0

### Minor Changes

- 8502ed9: feat(scaffold): replace removeAuthStack regex with blueprint-driven auth=none

  New `scaffold-auth-none.ts` handles auth=none via additive overlay rather than regex
  source-surgery: auth-only paths are deleted, auth-none file variants (14 files across
  3 UI templates) are written directly — no string replacement, no pattern matching.
  Gateway .env AUTH\_\* filtering moved to writeGatewayEnv. removeAuthStack deleted.

### Patch Changes

- 2b82ef5: Bump all safe dependencies to latest minor/patch versions
- 87feb3b: Remove orphaned test files when source modules are deleted by the generator

## 0.9.3

### Patch Changes

- ceff2e4: fix: repair all-none scaffold mode — remove empty dirs, prune dead strategy libs/deps/workspace globs, fix /login 404 in client header and routes, and add test coverage for all new stripping logic
- b0bf41d: fix: strip abilities re-export from libs/shared/src/client.ts when auth=none to prevent Vite import resolution error at dev-server startup
- a0f08ca: fix: strip cookie-parser dep and usage from gateway when auth=none

## 0.9.2

### Patch Changes

- 19dd74a: fix: point @icore/shared package.json exports to .ts source to resolve Windows exportsNotFound error

## 0.9.1

### Patch Changes

- a3b63fa: feat: add Dockerfile.ms-payment, wire payment service in docker-compose, add to CI build matrix

## 0.9.0

### Minor Changes

- d1dd77a: Add `--config <path>` flag for non-interactive / CI scaffolding from a JSON file
- e72c2e3: Add `authProvider: 'none'` option — scaffolds a minimal Nx monorepo (gateway + React client) with no auth microservice, no AuthGuard, and no login routes.

### Patch Changes

- fac7ae8: fix(mongodb): add missing @types/bcrypt/@types/jsonwebtoken; approve native builds for pnpm; suppress smoke cleanup ENOTEMPTY

## 0.8.0

### Minor Changes

- e667112: The scaffold smoke (`smoke-scaffold.mjs`, run on every PR via Layer A + nightly via the matrix) now runs `auditProject` right after generation: it reads the project's `blueprint.json`, derives the forbidden raw-SDK set (a provider's SDK is forbidden when that provider is unchosen), and fails the smoke if any package.json keeps one — plus the existing import-of-absent-@icore-lib check. A permanent orphan-regression gate.

  The scaffold now also prunes the raw SDK of any unchosen provider from the generated **root** `package.json` via `pruneRootProviderDeps` (wired into `scaffold()` after the provider/feature cleanups, before `writeBlueprintJson`): `@supabase/supabase-js`, `cloudinary`, `mongoose`, and `firebase-admin` are each removed unless their provider appears in `{ authProvider, dbProvider, upload }`. This closes the orphan the new gate surfaced — e.g. a supabase-only or mongodb-only project no longer ships an unused `cloudinary`/`@supabase/supabase-js` at the root. Transport driver deps (nats/mqtt/amqplib/kafkajs) and `@nestjs/mongoose`/bcrypt/jsonwebtoken are left untouched.

- 408beea: Client sidebar nav is now config-driven: each LayoutSider (shadcn/antd/mui) renders a shared nav.config.ts via a per-UI icon map, and the generator writes nav.config.ts from a base + chosen features' clientNav (notes). The regex removeNotesClientTail is deleted (the last sidebar source-surgery / StickyNote bug class); notes i18n keys are kept unconditionally (harmless unused strings). This also unifies the notes nav label on `nav.notes` across all three UIs.
- 990e7e5: Features (notes/payment/jobs) gateway composition is now additive: the gateway app.module + main.ts are static and import a generated features.module.ts + gateway-services.ts assembled from the chosen feature set. The regex removePaymentStack/removeJobsStack are deleted and removeNotesStack is reduced to its client-only tail (LayoutSider + i18n, pending the client phase). Unchosen feature dirs/deps/tsconfig/transport/docker are pruned via the manifest — no gateway source-surgery.
- cd4f2ca: Generated projects now include a `blueprint.json` at the root recording the scaffold selection (auth/db/upload/payment/jobs/example/ui/transport/packageManager + schemaVersion). Provenance + a future audit input; deterministic (no timestamp).
- e6e28d9: Add the blueprint manifest engine (Phase 1): typed Unit/Manifest, resolveUnits, assemble merge helpers, and a generated-project audit. Standalone — not yet wired into generation; the existing strip path is unchanged.
- 35ac2ef: Auth axis now uses the additive blueprint: the auth microservice app.module is static and imports a generated auth.provider.ts wiring the one chosen XAuthModule.forRoot. The regex removeUnusedAuthStrategies is deleted; unchosen auth libs/deps/tsconfig-paths/controller-tests are pruned via the manifest. Kills the auth orphan-bug classes by construction.
- 4a0ca65: Phase 2a: each auth strategy template lib (supabase/firebase/mongodb) now ships a self-contained NestJS DynamicModule (`forRoot`) that owns its construction, required-env, and dev-fake/prod-fail fallback via the new shared `buildStrategyWithFallback`. Additive — strategy classes, contract tests, and the generator are unchanged.
- f38e25a: Storage axis now uses the additive blueprint: the upload microservice app.module is static and imports a generated storage.provider.ts wiring the one chosen XStorageModule.forRoot. The regex removeUnusedStorageStrategies is deleted; unchosen storage libs/tsconfig-paths/workspace+raw deps are pruned via the manifest (also fixing the previously-orphaned cloudinary/@supabase/supabase-js deps in the upload package.json). Skipped entirely when upload=none.
- 7eeee69: Phase 2b: each storage strategy template lib (supabase/firebase/cloudinary/mongodb) now ships a self-contained NestJS DynamicModule (`forRoot`) owning its construction, required-env, and dev-fake/prod-fail fallback via the shared buildStrategyWithFallback. Additive — strategy classes, contract tests, and the generator are unchanged.
- daef011: DB axis now uses the additive blueprint: the notes microservice app.module is static and imports a generated db.provider.ts wiring the one chosen XDbModule.forRoot. The regex removeUnusedDbStrategies is deleted; unchosen db libs/tsconfig-paths/workspace+raw deps are pruned via the manifest. Skipped entirely when example=none (notes MS removed). This completes the provider-axis migration — all of auth/storage/db are now blueprint-driven.
- 7de2922: Phase 2c: each DB strategy template lib (supabase/firestore/mongodb) now ships a self-contained NestJS DynamicModule (`forRoot`) owning its construction, required-env, and dev-fake/prod-fail fallback via the shared buildStrategyWithFallback. Additive — strategy classes, contract tests, and the generator are unchanged.
- 42fb74d: Each generated microservice/app (auth, upload, notes, payment, jobs, api, client) now also gets its own `blueprint.json` recording the selection relevant to it (component-level provenance), alongside the root project blueprint.json. Optional services that are off get no file.

### Patch Changes

- c1b154f: Refactor: consolidate wire-auth/wire-storage/wire-db into a single generic wire-provider (writeProvider + cleanupUnusedAxis). Removes triplicated helpers. Side effect: the auth axis now also strips unchosen providers' raw SDK deps from the auth package.json (fixes an orphaned @supabase/supabase-js left in non-supabase auth scaffolds).
- 3e2d12a: Exclude the gitignored `tools/create-icore/templates` snapshot from `tsconfig.base.json`. The snapshot duplicates the root `libs/`/`apps/` sources, so the IDE/tsserver saw every symbol twice (e.g. `IdentityToolkitSignUpResponse`) and flagged false "duplicate" errors. Templates are a build artifact (like `dist`), not compiled here.
- daec1b6: Fix `npm install` failing with `EUNSUPPORTEDPROTOCOL Unsupported URL Type "workspace:"` in generated projects. The root template shell (`@icore/vite-plugins`) and the three mongodb strategy libs (`@icore/shared`) hardcoded `"workspace:*"`, which npm rejects. They now use `"*"` (the documented invariant: templates use `*`; the pnpm rewrite adds the `workspace:` prefix for pnpm only). npm/yarn resolve `*` via the workspaces field; pnpm still gets `workspace:*` — all three package managers install cleanly.

## 0.7.2

### Patch Changes

- 2ec8463: Fix npm scaffold installs for PayPal/payment projects by keeping the generated API on Express 5.

## 0.7.1

### Patch Changes

- 3918b5d: Fix client-shadcn build: move Google Fonts @import before @import 'tailwindcss' to satisfy PostCSS @import ordering rule.

## 0.7.0

### Minor Changes

- 7fc97d7: Enterprise antd + MUI templates: add signup + confirm-email flow, enterprise green theme, split-panel login layout, @/main alias standardization across all templates.
- 33e9cdb: Enterprise shadcn UI template: fix i18n namespace wrapping, add ru/he translations, add signup + confirm-email flow, OLED dark theme (Plus Jakarta Sans, green accent), enterprise split-panel login, collapsed sidebar with active highlights.

### Patch Changes

- 2c29eac: Fix ESLint issues, update dependencies, and add MongoDB configuration examples to .env templates.
- af27cae: Fix MongoDB review bugs and wire GridFS download: guard model re-registration, fix expiresIn calculation, escape regex in list(), replace `as never` cast, drop non-existent uuid v14 dep. Add downloadBuffer to StorageStrategy interface + MongoDbStorageStrategy impl + upload MS handler + UploadClientService method + GET /api/storage/file gateway endpoint so MongoDB storage downloads actually work.
- 5ad7911: Add MongoDB scaffold smoke combos (Layer A typecheck in `pipeline.yml` and Layer B install+boot in `scaffold-smoke-matrix.yml`) and fix the `MongooseModule.forRootAsync` strip regex so non-MongoDB combos no longer emit broken `app.module.ts` (the non-greedy `}),` match stopped at the inner `useFactory` return).

## 0.6.3

### Patch Changes

- 5c0a90f: test: scaffold stubs with real UI deps; assert selected UI deps present in output; add mandatory prettier rule to AGENTS.md

## 0.6.2

### Patch Changes

- 07b7c53: fix(deps): isolate optional app deps into workspace package.json files

  Each optional app (jobs, notes, payment MSes; antd/mui/shadcn client templates) now
  declares only its own runtime deps in a dedicated package.json. Removed 24 orphaned deps
  from the root package.json that were always installed regardless of user choices.
  Also adds missing workspace globs for apps/microservices/_, apps/templates/_,
  libs/db-strategies/\* and fixes GATEWAY_SERVICES baseline.

## 0.6.1

### Patch Changes

- 1736a3b: Fix pnpm and yarn install failures in generated projects.
  - **pnpm:** `pnpm 9+` no longer reads `"workspaces"` from `package.json` (requires `pnpm-workspace.yaml`) and ignores the `"pnpm"` key (settings moved to `pnpm-workspace.yaml`). Scaffold now creates `pnpm-workspace.yaml` with the workspace `packages` list and `onlyBuiltDependencies`, and removes the dead `"pnpm"` key from the generated `package.json`.
  - **yarn:** `packageManager` was pinned to `yarn@4.5.0` in the template. Scaffold now reads the actual `yarnPath` from `.yarnrc.yml` and writes the matching version (e.g. `yarn@4.15.0`), keeping them in sync automatically.
  - **Smoke test:** yarn 4 auto-enables `--immutable` in CI environments, but a freshly scaffolded project has an empty `yarn.lock`. The Layer B smoke now passes `--no-immutable` for the first install so the lockfile can be populated.

## 0.6.0

### Minor Changes

- 6aecc38: Add MQTT, RabbitMQ (rmq) and Kafka as microservice transport options, alongside the existing tcp / redis / nats.
  - `--transport=mqtt|rmq|kafka` (and the interactive picker) now scaffold the matching `*_TRANSPORT` value, uncomment the right broker vars in every `.env` (`*_MQTT_URL`; `*_RMQ_URL` + `*_RMQ_QUEUE`; `*_KAFKA_BROKERS` + `*_KAFKA_CLIENT_ID`), and add the driver dep (`mqtt`; `amqplib` + `amqp-connection-manager`; `kafkajs`) to the generated `package.json`.
  - `buildTransport()` gained the three cases with the same crash-resilience contract as redis/nats: the broker driver reconnects in the background and a broker that's down on boot is caught by `bootstrapMicroservice()` (banner + retry in dev, fail-fast in prod) instead of exiting.
  - All six are message-pattern transports, so `@MessagePattern` controllers and `ClientProxy.send/emit` work unchanged. **gRPC is intentionally not offered** — it requires `.proto` contracts + `@GrpcMethod` + `ClientGrpc`, which is incompatible with the message-based gateway↔MS layer (tracked as a separate epic).

### Patch Changes

- b5ced31: Fix the generated client failing to typecheck: `TS2304: Cannot find name 'window'`/`'document'` and wrong route link targets.
  - **DOM lib:** the client `tsconfig.json` (all three UI variants) set no `lib`, so it inherited the base `["ES2022"]` — no DOM. `window`/`document`/DOM types were undefined under `tsc`/IDE (Vite's build masked it). Added `lib: ["ES2022", "DOM", "DOM.Iterable"]`.
  - **Route paths:** links and `navigate({ to })` used `/_dashboard/<x>`, but `_dashboard` is a pathless layout — the real URL (and the generated route union) is `/<x>`. Fixed every `to="/_dashboard/…"`, `navigate({ to: '/_dashboard/dashboard' })`, and the e2e `page.goto('/_dashboard/…')` to the correct `/dashboard` · `/notes` · `/profile`, across shadcn/antd/mui. This was both a type error and broken navigation.

  All three client templates now `tsc --noEmit` clean.

- 3929a72: Fix dangling client-nav icon after `--example=none`. `removeNotesStack` stripped the notes nav from `LayoutSider` using hardcoded `to="/_dashboard/notes"` matches, so once the link targets moved to the pathless `/notes` the prune missed the nav block while still removing the icon import — leaving a dangling `FileTextOutlined` (antd), `StickyNote` (shadcn) or `NoteOutlinedIcon` (mui). The matches are now path-agnostic (`/_dashboard/notes` or `/notes`) and the antd entry is matched by a regex rather than a brittle exact string, so the icon import and the nav block are removed together across all three UI variants.
- 8873fd0: Replace deprecated `FormEvent` with `SyntheticEvent<HTMLFormElement>` in all generated client templates.

  `React.FormEvent` (and its parameterized form `React.FormEvent<HTMLFormElement>`) are deprecated in React 19 — "FormEvent doesn't actually exist" per the React type declarations. The generated client had four occurrences across shadcn (bare `FormEvent` imported from react) and mui (`React.FormEvent<HTMLFormElement>`) in form submit handlers.

  Replaced with `SyntheticEvent<HTMLFormElement>` (named import from react), which is not deprecated, carries `preventDefault()`, and types the form element correctly.

- dedb01e: Fix `TS2792: Cannot find module 'vitest'` (and `TS5070`) when typechecking the generated gateway/microservice **test** configs.

  The app `tsconfig.json` (the base that `tsconfig.spec.json` extends) set no `module`/`moduleResolution`, so the spec config fell back to classic resolution — which can't read vitest's `exports`-only type declarations, and is missing `experimentalDecorators` for the NestJS source the specs pull in. `tsc -p tsconfig.spec.json` (and the IDE) failed across `apps/api`, `apps/microservices/auth`, `apps/microservices/upload`; `nx test` masked it because vitest runs via esbuild, not `tsc`.

  Each app `tsconfig.json` now carries the same NestJS compiler options as its build config (`module`/`moduleResolution: node16`, `experimentalDecorators`, `emitDecoratorMetadata`, `target: es2021`), so the spec config inherits a working setup and resolves vitest.

  The scaffold smoke (Layer A) now also typechecks each app's `tsconfig.spec.json`, so this class of regression is caught before publish.

## 0.5.2

### Patch Changes

- 225c840: Fix `notes-client` / `jobs-client` / `payment-client` / `firebase-admin` failing to build in a generated project under npm/pnpm.

  These libs were generated with `module: commonjs` and no explicit `moduleResolution`, so TypeScript defaulted to classic `node10`, which cannot read a package's `exports` map. `@casl/ability@7` (and other modern packages) expose their type declarations only via `exports`, so compiling `@icore/shared`'s `ability.ts` through one of these libs failed with `TS7016: Could not find a declaration file for module '@casl/ability'`.

  iCore's own `nx build` masked it (nx resolves `@icore/shared` to its built `.d.ts`), but a freshly scaffolded project — and a raw `tsc` — compiles the source and broke.

  Aligned the four libs to `module: node16` + `moduleResolution: node16`, matching `shared` and the other client/strategy libs that were already correct. No runtime change; emit stays CommonJS.

- 6880ff7: Move the strategy contract-test harness out of the production `@icore/shared` surface so generated projects build under any tsconfig.

  The `runAuthContract` / `runStorageContract` / `runDBContract` harness used Vitest globals (`describe`/`it`/`expect`) but lived in `strategies/contract/*.ts` as ordinary source, re-exported from the prod `index.ts`. Any build or typecheck without `vitest/globals` in `types` failed with `TS2304: Cannot find name 'expect'/'it'` — `nx build shared` only passed because its `tsconfig.lib.json` injected `vitest/globals`, a fragile hack.
  - Harness moved to `strategies/__tests__/*.contract.unit.test.ts` (project test-naming convention) → excluded from the library build like any test file; the `vitest/globals` hack is removed from `tsconfig.lib.json`.
  - It is no longer exported from the prod `index.ts`; tests import it from a new `@icore/shared/testing` subpath (mirrors `@icore/shared/client`).
  - Vitest is configured not to run the pure-harness files (they only export suites, no top-level tests); the concrete `fake-*` and per-provider contract tests invoke them.

  Result: the shipped `@icore/shared` carries zero test DSL, and the generated workspace compiles regardless of which tsconfig builds it.

## 0.5.1

### Patch Changes

- 064a89a: Unify Firebase Admin initialization and consume the full service-account env contract.
  - New `@icore/firebase-admin` lib exports a single `getFirebaseAdmin(cfg)` that initialises the default Admin app exactly once (guarded on `admin.apps`) and feeds the **complete** `FB_ADMIN_*` service-account JSON to `cert()` — the full set Firebase emits in its console config, not just project_id/client_email/private_key.
  - The auth, upload (Firebase storage) and notes (Firestore) microservices now call `getFirebaseAdmin(cfg)` instead of each duplicating an `initializeApp({ credential: cert(...) })` block — one init, no drift.
  - `REQUIRED_ENV` for every Firebase consumer now lists all 11 `FB_ADMIN_*` keys (shared `FIREBASE_ADMIN_REQUIRED_ENV`), so a missing field surfaces the boxed banner instead of a partial credential.
  - Scaffold prunes `libs/firebase-admin` (and its alias/deps) when no provider uses Firebase, and strips the `@icore/firebase-admin` import + `firebase`/`firestore` REQUIRED_ENV entries from each microservice that doesn't.

- 53a210a: Generated projects now build and run out of the box:
  - `pmRun()` — npm needs the `run` prefix for custom scripts (`npm run dev`, not `npm dev`); yarn/pnpm don't. Fixes wrong run hints across all package-manager paths.
  - Strategy pruning rewritten: auth/upload/notes modules use a uniform function-pair shape (`makeSupabaseAuth`/`makeFirebaseAuth`, `makeSupabase/Firebase/CloudinaryStorage`, `makeSupabaseDB`/`makeFirestoreDB`) and the pruner drops the unchosen factory functions + collapses the provider branch to a single `return make<Chosen>(cfg);`. Eliminates `TS2304: Cannot find name 'makeFirebaseStrategy' / admin / FirestoreDBStrategy` dangling references in scaffolded microservices.
  - `.gitignore` shipped so git no longer stages `node_modules` / the vendored yarn binary for npm/pnpm projects.
  - Microservices no longer crash on missing `.env` / infra: payment shows a boxed banner instead of throwing on absent PayPal creds, jobs survives a down Redis (ioredis `error` handler + retry), and the gateway no longer crashes on missing PAYMENT/NOTES transport env.

- fe17469: Generated projects survive a redis/nats microservice transport whose broker isn't up — only `tcp` was self-contained before.
  - **NATS dependency:** scaffold now adds the `nats` driver to the root `package.json` when the NATS transport is chosen. It's an optional peer dep of `@nestjs/microservices`, so without it a nats-transport project crashed on boot with "the nats package is missing".
  - **No crash on a down broker:** microservice bootstraps now go through a shared `bootstrapMicroservice()` helper. NestJS rejects `app.listen()` on the _initial_ broker connect failure (the ioredis/nats retry only covers reconnect-after-connect), which previously `process.exit(1)`'d the service. The helper instead logs a boxed banner and retries `listen()` until the broker appears (dev), while keeping fail-fast `exit(1)` for `tcp` and `NODE_ENV=production`.
  - **Reconnect after drop:** the redis transport now sets `retryAttempts`/`retryDelay` and nats sets `reconnect`/`maxReconnectAttempts: -1`, so a broker that drops mid-run is re-attached instead of giving up.

## 0.5.0

### Minor Changes

- b7a156c: feat+fix: runtime DX overhaul and AI-ready scaffold

  **Runtime fixes**
  - _Circular DI import_: all `*-client` libs move their injection token to a
    dedicated `*.tokens.ts` leaf file — webpack bundling no longer causes
    `UndefinedDependencyException` at gateway startup.
  - _Env banner_: MS factories collect **all** missing provider vars and print a
    boxed banner (`formatEnvBanner` + `missingEnv` in `@icore/shared`). Dev →
    warn + fake strategy; prod (`NODE_ENV=production`) → fail-fast.
  - _Invalid placeholder values_ (e.g. `https://<your-project-ref>.supabase.co`)
    are caught by a try/catch around the SDK constructor and shown in the same
    banner with the SDK error as the reason.
  - _Gateway startup banner_: `formatGatewayBanner` prints a boxed table of MS
    transport targets on boot.
  - _Transport env banner_: `buildTransport` validates all required vars for the
    chosen transport kind and throws a readable banner instead of a cryptic error.
  - _Dev API proxy_: all 3 client templates proxy `/api → http://localhost:3001`
    via `commonServer(port)` so the default `VITE_API_URL=/api` works in dev.
  - _Client env_: `.env.example` added to all 3 templates; `writeClientEnv`
    copies it on scaffold.
  - _`@icore/vite-plugins` additions_: `commonServer`, `apiInfoPlugin`,
    `commonManualChunks`, `commonTestConfig` — shared utilities reduce duplication
    across templates.
  - _Payment MS_ env banner added (PAYPAL_CLIENT_ID / PAYPAL_CLIENT_SECRET).
  - _Unique debug ports_: each MS serve target gets its own inspect port
    (9229–9234) to avoid address-in-use warnings.
  - _`apps/api/.env` loaded_: `ConfigModule.forRoot` in the gateway now sets
    `envFilePath` so transport vars are actually read.

  **AI-ready scaffold**

  Every generated project now includes:
  - `CLAUDE.md` → `@AGENTS.md` (Claude Code entry point)
  - `AGENTS.md` — generated with stack snapshot, mandatory workflow rules, architecture, key patterns, commands, `.env` map — all interpolated from the chosen providers and package manager
  - `.claude/settings.json` — `@nx/mcp` always; `@supabase/mcp` / firebase MCP when the matching provider is chosen; permissions for nx, dev, prettier, git
  - `README.md` — stack table, quick-start, reference to iCore

## 0.4.1

### Patch Changes

- 65cdc16: fix: corepack PnP crash on yarn create + upgrade pinned yarn to 4.15.0

  `yarn create @idevconn/icore` ran the CLI inside a PnP dlx context where
  `spawnSync('yarn', ['install'])` triggered corepack, which could not resolve
  itself in the PnP virtual FS. Fix: `runInstall()` now reads `yarnPath` from
  the generated project's `.yarnrc.yml` and calls `node <path> install`
  directly, bypassing corepack entirely.

  Pinned yarn in generated projects upgraded from 4.5.0 to 4.15.0.

## 0.4.0

### Minor Changes

- 694c458: feat: @icore/vite-plugins, cross-boundary guards, no-crash on missing .env

  **@icore/vite-plugins** — new workspace lib shared by all client templates:
  `noServerModulesPlugin`, `injectAppVersionPlugin`, `commonDefines`,
  `commonManualChunks`, `commonTestConfig`. Replaces deprecated
  `TanStackRouterVite` with `tanstackRouter`.

  **No crash on missing .env** — MS factories wrap provider creation in
  try/catch; `new Logger().warn()` + `Fake*Strategy` returned so all ports
  bind without credentials. `writeNotesEnv` added to scaffold so the notes MS
  `.env` is written at generate time (fixes `NOTES_HOST` crash on first `yarn dev`).

  **Cross-boundary dependency guards** — Vitest static test catches `@nestjs/*`
  in client-side source and `react/*` in server-side source. Vite
  `no-server-modules` plugin in all 3 client templates fails the build if a
  server-only module is accidentally imported in client code.

  **`@icore/shared/client` sub-path** — browser-safe entry (abilities + types
  only) so `@nestjs/microservices` never reaches the Vite bundle.
  `ability-provider.tsx` updated to import from the sub-path.

## 0.3.1

### Patch Changes

- c127a23: fix: three runtime bugs in generated projects
  1. node:crypto in browser — FakeAuthStrategy/FakeStorageStrategy now use
     globalThis.crypto.randomUUID() which works in both Node 20+ and browsers
  2. Cryptic crash on empty env vars — MS factories now call requireEnv() which
     throws a human-readable error naming the .env file to fix
  3. Unused strategy builds — scaffold now removes non-selected auth/storage/db
     strategy libs and strips their imports from MS modules (e.g. --auth=supabase
     removes libs/auth-strategies/firebase and firebase-admin import from auth MS)

## 0.3.0

### Minor Changes

- 4d37ae4: feat: --example=notes|none flag and yarn remove-notes post-generate script

  Pass `--example=none` at generate time to skip the notes CRUD sample entirely.
  For existing projects, run `yarn remove-notes` to strip the notes MS, gateway
  module, client routes/queries/components, nav item, and i18n keys in one pass.
  The post-generate script uses `nx g @nx/workspace:remove` for Nx project
  removal (handles tsconfig paths) and custom logic for the remaining UI files.

## 0.2.3

### Patch Changes

- b117fd5: fix: ship complete templates — yarn releases, notes/payment/jobs MSes, Dockerfiles, .gitignore

  `prepublishOnly` previously ran only `tsup`, skipping `snapshot-templates`. Published 0.2.x packages
  were missing `templates/.yarn/releases/yarn-4.5.0.cjs` (causing ENOENT on `yarn install` in the
  generated project), the notes/payment/jobs microservices, Dockerfiles, docker-compose.yml, and
  `.gitignore`. Snapshot now runs as the first step in `prepublishOnly` and is converted to plain
  `.mjs` so it needs no TypeScript tooling to execute.

- 5089b72: Scaffolded projects are now runnable out of the box. v0.2.2 shipped the source tree but the scaffolded `package.json` was empty + the client template kept `../../../`-anchored paths that pointed one level above the project root.

  Fixes:
  - `_template-shell/package.json` now ships the full devDeps (`nx`, plugins, eslint, prettier, vitest, etc.) + runtime deps consumers need. `yarn install` actually installs nx so `yarn nx build api` works.
  - Scaffolder writes an empty `yarn.lock` at the project root. Anchors yarn 4 to the new directory so it stops walking up into the user's `$HOME` (where a stray `package.json`/`yarn.lock` would otherwise confuse the workspace boundary).
  - After copying the chosen client template to `apps/client`, the scaffolder rewrites the four files that hard-coded the old depth: `vite.config.mts`, `tsconfig*.json`, `project.json`, `eslint.config.mjs`. `../../../` → `../../`, `client-shadcn|antd|mui` → `client`.
  - `removePaymentStack` / `removeJobsStack` / `removeUploadStack` now also strip their deps from `apps/api/package.json` so yarn doesn't try to resolve `@icore/jobs-client`, `@idevconn/payment`, `@icore/upload-client`, `@bull-board/*`, `@types/multer` after opting out.
  - CLI prints its own version in the intro banner and warns when a newer version is on npm: `Re-run with @latest to refresh`.

## 0.2.2

### Patch Changes

- 057cf59: Disable npm provenance attestation in release workflow. Provenance triggers npm's quarantine flag on the `latest` tag, which yarn 4 strictly enforces — making `yarn create @idevconn/icore` fail for 30-60 min after every publish until npm's transparency log replicates. Without provenance there is no quarantine, so all package managers (npm / yarn / pnpm / bunx) work immediately after release. Re-enable when npm + yarn align on quarantine UX.

## 0.2.1

### Patch Changes

- 78007e7: Ship yarn 4.5.0 runtime + new Dockerfiles + payment/notes/jobs microservices in the CLI template snapshot. v0.2.0 missed:
  - `.yarn/releases/yarn-4.5.0.cjs` → scaffolded projects failed `yarn install` with `ENOENT: .yarn/releases/yarn-4.5.0.cjs`.
  - `apps/microservices/{payment,notes,jobs}` directories.
  - `Dockerfile.{gateway,ms-auth,ms-upload,ms-jobs}`, `docker-compose.yml`, `.env.docker.example`, `.dockerignore`.

  README now lists yarn / pnpm / bunx invocations alongside the npm one.

## 0.2.0

### Minor Changes

- 79dd249: Add the Ant Design 6 client template. `--ui=antd` no longer falls back to shadcn; it scaffolds a real antd SPA with the same route tree (`/`, `/login`, `/_dashboard/dashboard`, `/_dashboard/profile`), `setNotifier` host wired to antd's `notification`, and the `PageLayout` / `AccessDeniedPage` / `MainLayout` shape mirroring `ui-main/apps/client/src/layouts/`. MUI still falls back to shadcn until Plan 6.2 lands.
- 251819f: `DBStrategy` lib promotes the `--db` flag from cosmetic record to a real runtime dimension. Two concrete implementations ship: `@icore/db-supabase` (Postgres-table-backed JSONB documents) and `@icore/db-firestore` (firebase-admin Firestore). The CLI now writes `DB_PROVIDER` to the generated workspace root `.env`, so consumers can wire their own data microservices over the chosen backend independently of `AUTH_PROVIDER`. Mix-and-match combos like `--auth=firebase --db=supabase` are now first-class.
- c4fb0c3: `docker compose up` local dev stack. Three new Dockerfiles (`Dockerfile.gateway`, `Dockerfile.ms-auth`, `Dockerfile.ms-upload`) using Node 24 alpine multi-stage builds with corepack + yarn 4 immutable installs. `docker-compose.yml` orchestrates the three services + a Redis broker (transport=redis); gateway publishes `3001:3001`, MSes stay internal. `.env.docker.example` documents the credentials block; `docs/runbooks/local-docker.md` walks through the boot sequence. CI gains a `docker-build` matrix job that builds all three Dockerfiles on every push via buildx with GitHub Actions cache.
- 36181ef: Optional BullMQ-based jobs subsystem. CLI gains `--jobs=bullmq|none` (default `none`). When enabled, the scaffold ships `apps/microservices/jobs` (3 worker stubs: email / image-process / cleanup), `libs/jobs-client` (`@icore/jobs-client`) with typed `enqueue<K extends keyof JobsMap>(name, data)`, and a bull-board admin dashboard mounted at `/api/admin/queues`. New `JOBS_REDIS_URL` env, `Dockerfile.ms-jobs`, docker-compose `jobs` service, and CI matrix build entry. Hard-couples to Redis when enabled. **Caveat:** bull-board sits behind raw Express middleware, not Nest's AuthGuard — consumers must front it with reverse-proxy auth before exposing publicly.
- 7397e05: Passwordless email sign-in (magic link) across all auth providers + UI templates.
  - `AuthStrategy` gains `sendMagicLink({ email, callbackUrl })` and `verifyMagicLink(token)`.
  - Supabase implements via `signInWithOtp` + `verifyOtp({ type: 'magiclink' })`.
  - Firebase implements via Identity Toolkit `sendOobCode` + `signInWithEmailLink`, with the strategy serialising the email + `oobCode` as a single opaque token (`base64(email):oobCode`) so the contract stays single-string.
  - Auth MS handles `auth.magicLink.send` + `auth.magicLink.verify` patterns; the verify path reuses the existing `ADMINS_LIST` role hook so magic-link signups land in the same role assignment flow as password signups.
  - Gateway exposes `POST /api/auth/magic-link` + `POST /api/auth/magic-link/verify`, both `@Public()` and rate-limited by the existing `auth-burst` throttle (`CLIENT_ORIGIN` env drives the callback URL).
  - Every client template ships a Password / Magic-link mode switch on `/login` + a new `/auth/callback` route that exchanges the link's token for a session.
  - Each template's `vite.config.mts` now splits `node_modules` into library-specific vendor chunks (`vendor-react`, `vendor-tanstack`, `vendor-mui`/`vendor-antd`/`vendor-ui`, etc.) for cacheability and faster repeat loads.

- 0d82550: Add the MUI 6 client template. `--ui=mui` no longer falls back to shadcn; it scaffolds a real MUI SPA with the same route tree (`/`, `/login`, `/_dashboard/dashboard`, `/_dashboard/profile`), `setNotifier` wired to a custom MUI Snackbar host (Zustand-backed queue + stacked Alert toasts), and the `PageLayout` / `AccessDeniedPage` / `MainLayout` shape mirroring the shadcn and antd templates. All three UI dimensions of the CLI are now first-class — no UI choice falls back any more.
- 2124e6c: Notes sample feature demonstrating the full icore stack end-to-end: a notes microservice (single `DBStrategy`-backed collection), gateway CRUD with CASL ownership rules, and a `/_dashboard/notes` route in all three client templates with TanStack Query mutations + per-template UI (shadcn: custom Table/Dialog; antd: Table/Modal/Popconfirm; MUI: Table/Dialog/TablePagination). New `Note` type + ownership-scoped CASL rules in `@icore/shared`. Consumers boot the scaffold and immediately have a working CRUD demo to verify their auth/db wiring.
- 7b6bcd4: Server-mediated OAuth sign-in (Google + GitHub) across all auth providers + templates. `AuthStrategy` gains `startOAuth(provider, callbackUrl)` + `completeOAuth(provider, code, state)`. Supabase routes through `signInWithOAuth` + `exchangeCodeForSession`; Firebase builds the provider authorize URL itself and exchanges the code via Identity Toolkit `signInWithIdp` (new `HttpOAuthTokenClient` handles the provider's `/token` endpoint). Gateway exposes `GET /api/auth/oauth/:provider` (302 → provider, sets `HttpOnly` state cookie) and `GET /api/auth/oauth/:provider/callback` (verifies CSRF state cookie, then redirects to `${CLIENT_ORIGIN}/auth/oauth/callback#…tokens…`). Every client template ships "Continue with Google/GitHub" buttons on `/login` + an `/auth/oauth/callback` route that pulls the session from the URL fragment.
- 7820ccf: Optional payment microservice wrapping `@idevconn/payment`'s strategy registry. CLI gains `--payment=paypal|none` (defaults to `none`). When enabled, the scaffold ships `apps/microservices/payment` (PaypalStrategy by default, sandbox env), `libs/payment-client` (`@icore/payment-client`), and gateway routes `POST /api/payment/orders`, `POST /api/payment/orders/:id/capture`, `GET /api/payment/providers`. The gateway forwards an HTTP `Idempotency-Key` header as `RequestOptions.idempotencyKey`. Webhook + `getOrder` are deferred until `@idevconn/payment` exposes them.
- b6dbb78: Unified light/dark theme switching across all three UI templates (shadcn, antd, mui). A single Zustand store in `@icore/template-shared` (`useTheme()` / `useThemeStore`) drives each template's library-specific theming primitives — Tailwind `html.dark` class for shadcn, `ConfigProvider.theme.algorithm` for antd, `createTheme({ palette: { mode } })` for MUI. First load detects `prefers-color-scheme: dark`; subsequent loads restore from localStorage (`icore-theme`). Every template's LayoutHeader ships a `<ThemeToggle />` button.

### Patch Changes

- 09ee502: Re-enable sigstore provenance attestation on the npm publish workflow now that the GitHub repo is public. Published versions from this changeset onward carry a verifiable provenance bundle linked to the GitHub Actions run that produced them.
- e7947ad: Stabilise the npm publish flow:
  - `bin` is back to the explicit object form `{ create-icore: ./dist/cli.js }` so npm doesn't auto-rename it to a scoped key and then reject the path.
  - `release.yml` passes `--access public` to `npx changeset publish` and turns off provenance attestation for now (the GitHub repo is private; npm requires a public source repo for sigstore provenance verification and returns E422 otherwise). Flip `NPM_CONFIG_PROVENANCE` back to `'true'` once the repo is public.

## 0.1.1

### Patch Changes

- d01ae72: Fix the `bin` field shape and the build output so the published tarball actually has a working CLI:
  - `bin` is now an explicit object `{ "create-icore": "./dist/cli.js" }`. The old singleton-string form let npm rewrite the key into the scoped package name and then reject the path as an invalid script, breaking the publish.
  - Build emits both ESM (`dist/*.js`) and CJS (`dist/*.cjs`) via `tsup --format esm,cjs`, exposed through a proper `exports` map mirroring `@idevconn/use-draft`.
  - `package.json` picks up `keywords`, `bugs`, `homepage`, and a `prepublishOnly` guard (`typecheck && test && build`).

## 0.2.0

### Minor Changes

- fe00191: Initial release: bootstrap CLI that scaffolds an icore monorepo with the chosen auth provider (Supabase / Firebase), db provider (mirrors auth in v0.1.0), upload provider (Supabase / Firebase / Cloudinary / none), microservice transport (TCP / Redis / NATS), and UI library (shadcn for v0.1.0; antd + MUI fall back to shadcn until 6.1 / 6.2 ship).
