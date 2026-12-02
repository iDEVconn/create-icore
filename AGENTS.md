# iCore — Agent Instructions

iCore is a bootstrap scaffold for Nx + NestJS + React projects. It ships infrastructure only — auth (password + magic-link + OAuth Google/GitHub), storage, authorization, optional payment (PayPal via `@idevconn/payment`), optional jobs (BullMQ + bull-board), all wired through strategy interfaces so the underlying provider is swappable via env. Includes a notes sample feature to verify the wiring end-to-end. No business domain beyond the demo.

## 🚀 Workflow & Verification

- **MANDATORY — CHECK PR STATUS BEFORE ANY ACTION:** Before pushing to a branch, updating a PR, or creating a new PR, ALWAYS run `gh pr list --state all --limit 10` to see the current state. A PR may already be MERGED or CLOSED. Pushing to a merged branch orphans commits (they don't reach the target). Creating a duplicate PR wastes cycles and confuses history. **No exceptions — check first, act second.**
- **MANDATORY — NEVER MERGE A PR AUTONOMOUSLY:** Do NOT run `gh pr merge` (or merge via the UI) on your own — not into `dev`, not anywhere. Your job ends at: push the branch, open the PR, and **wait for CI to go green**. The human reviews the green PR and performs every merge by hand. Merging before the user has looked robs them of review and has burned us before. Open the PR, report the CI result + the PR link, and stop. No exceptions — even when the change is "obviously correct" and CI is green.
- **MANDATORY — BRANCH STRATEGY:** Default working branch is `dev`, never `main`. `main` is the deploy target — pushing to it triggers a production rollout, so it stays untouched while a feature is in flight. Every new feature lives on its own `feature/<name>` branch cut from `dev`; every bug fix on `bug/<name>` cut from `dev`. PRs only target `dev`; the merge from `dev → main` is performed manually by the user when a batch of work is ready to ship. Hotfixes still follow the same path (`bug/<name>` → PR → `dev` → manual promote). Never open a PR against `main`. Never push commits directly to `main` (the merge happens by hand). After landing on `dev`, the same CI checks run but the deploy job is gated on `github.ref == 'refs/heads/main'` and stays idle.
- **MANDATORY — PR BASE IS ALWAYS DEV:** Every `gh pr create` call MUST include `--base dev`. No exceptions. Omitting `--base` defaults to the repo's default branch (`main`), which triggers a production deploy on merge. Burned before: PR accidentally targeted main. Always: `gh pr create --base dev --title "..." --body "..."`.
- **MANDATORY — NO CODE CHANGES WITHOUT APPROVAL:** Never edit, create, or delete source code files without the user's explicit approval. Always propose the change first, explain what will be modified, and wait for a go-ahead before writing any code.
- **MANDATORY — SKILLS FIRST:** At session start, invoke `superpowers:using-superpowers` (or the platform's discovery equivalent). For ANY UI/UX decision — component design, color, typography, layout, chart type, etc. — invoke the `ui-ux-pro-max` skill **before** writing code. If the skill isn't installed in the current environment, surface a one-line install hint to the user and proceed with sensible defaults — never silently skip this gate.
- **MANDATORY — USE NX GENERATORS, NOT HAND-CRAFTED PROJECT FILES:** Never hand-write `project.json` / tsconfig stacks for a new app or lib. Always create projects via `yarn nx g @nx/<plugin>:<schematic>` (`@nx/js:lib`, `@nx/nest:app`, `@nx/react:app`, etc.). Hand-rolled targets bypass plugin inference, break `nx graph`, weaken cache I/O metadata, and block `nx migrate`. If the generator's defaults don't match what you need, tweak post-generation — do not skip the generator.
- **MANDATORY — CI PIPELINES COME IN PAIRS:** When adding or renaming a frontend env var that the prod bundle needs (`VITE_*`), update **both** `.github/workflows/pipeline.yml` (the auto release-on-push pipeline) **and** `.github/workflows/manual-deploy.yml` (the hotfix / on-demand rebuild). Each workflow has its own `build-frontend-secrets` job — the manual one runs in isolation, so a missing var there silently ships a bundle without the flag/key until the next push to `main`. Same applies to API env vars: the VPS `.env` block lives in both workflows' deploy step. If you touched one, grep the other for the same var name before pushing.
- **MANDATORY — GITHUB ACTIONS ON NODE 24:** Every `uses:` entry in `.github/workflows/*.yml` and `.github/actions/**/action.yml` must pin a version that runs on Node.js 24. GitHub deprecated Node 20 runners (forced Node 24 from 2026-06-02, removed 2026-09-16). Current safe pins: `actions/checkout@v5`, `actions/setup-node@v5`, `actions/cache@v5`, `actions/upload-artifact@v5`, `nrwl/nx-set-shas@v5`, `docker/setup-buildx-action@v4`, `docker/build-push-action@v7`, `changesets/action@v1`. When adding a new action, check its latest release supports Node 24 (`curl -s https://api.github.com/repos/<owner>/<repo>/releases/latest | grep tag_name`) and pin that major. Never accept a Node-20 deprecation warning in CI — bump the action the same commit.
- **MANDATORY — REACT 19 EVENT TYPES:** Never use `FormEvent` or `FormEventHandler` from React — both are deprecated in React 19 ("FormEvent doesn't actually exist"). Use `SyntheticEvent<HTMLFormElement>` for form submit handlers: `import { SyntheticEvent } from 'react'` and type as `(e: SyntheticEvent<HTMLFormElement>)`. For `onChange` input handlers, let TypeScript infer the type from JSX context (no annotation needed) or use `ChangeEvent<HTMLInputElement>` (not deprecated). This applies to every React component in `apps/client/` and `apps/templates/client-*/`.
- **MANDATORY — TANSTACK ROUTE FILES ARE PROTECTED SOURCE:** `@tanstack/router-generator` (invoked via `tanstackRouter()` in every `apps/templates/client-*/vite.config.mts`) silently overwrites an _existing but empty_ route file with a default `Hello "<path>"!` scaffold on the next dev/build/test run that loads that Vite config. It cannot tell an intentionally-new empty file from a real implementation another process accidentally truncated — it just masks the loss. Never leave a route file under `src/routes/**` empty between edits (write the full replacement in one pass); if you find a route file already empty or containing that `Hello` scaffold, stop and flag it as corruption instead of letting the next `nx serve`/`nx build`/`nx test` silently regenerate it. CI runs `node tools/create-icore/scripts/check-route-integrity.mjs` (see `check` job in `pipeline.yml`) to catch empty routes, `Hello` scaffolds, and layout routes missing `<Outlet />` before this can happen unnoticed.
- **MANDATORY — ONE COMPONENT PER FILE:** Each React component lives in its own `.tsx` file under `components/<area>/<name>.tsx`. **Do NOT stack helper components, subcomponents, modal bodies, stat cards, breakdown tables, etc. inside a single module — even small ones.** Route files (`routes/_dashboard/.../page.tsx`) MAY define a thin `Route = createFileRoute(...)` plus a tiny page wrapper that composes already-extracted children; everything else (forms, modals, tables, charts, stat cards, empty states, skeletons, range selectors, …) belongs in `components/`. Pure helper functions can co-locate with their single consumer or move to `lib/`. Tests sit in a sibling `__tests__/` folder next to the component. **If you find yourself adding a second `function FooSomething()` to an existing file, stop and extract first.**
- **MANDATORY — CHANGESET FOR EVERY PR:** Every PR that targets `dev` MUST include a `.changeset/<slug>.md` file. No exceptions — not for test-only changes, not for docs, not for "trivial" fixes. Without a changeset the Release workflow sees nothing to publish and skips the version bump silently. Burned before: changesets added as emergency follow-up PRs after the fact. Correct flow: create the changeset file on the feature branch before opening the PR. Use `patch` for fixes/tests/docs, `minor` for new features, `major` for breaking changes. File format: `.changeset/<kebab-slug>.md` with frontmatter `--- "@idevconn/create-icore": patch ---` followed by a one-line description.
- **MANDATORY — CHECK PR MERGED STATE BEFORE GIVING ADVICE:** Before telling the user "merge X before Y" or "do A then B", ALWAYS run `gh pr list --state all --limit 10` and verify the current merged/open state of every PR you reference. Giving sequencing advice about a PR that is already MERGED is useless and wastes cycles. Burned before: told user to merge #125 before #123 after #123 was already merged. Check first, advise second. No exceptions.
- **MANDATORY — PRETTIER BEFORE EVERY COMMIT:** Run `npx prettier --write <touched files>` on ALL modified files before staging them. No exceptions — not for "one-line fixes", not for test files, not for config files. CI runs `prettier --check` and will fail if you skip this. Burned before: CI red on every PR that skipped this step.
- **MANDATORY — POST-CODING ROUTINE:** After EVERY coding task, run these four steps in order before committing — `prettier + lint + build + update docs`:
  1. `npx prettier --write <touched files>` — **ALWAYS. No exceptions. Run this first.**
  2. `nx lint <project>` — 0 errors. Pre-existing warnings unrelated to the touched files are tolerable.
  3. `nx build <project>` — green.
  4. Update the relevant `.md` files in `docs/` (or `AGENTS.md`). Describe problem + solution + test plan. New runbooks go in `docs/runbooks/`, plans in `docs/superpowers/plans/`.
     No commit lands with a red lint, red build, or undocumented behavior change. The pre-commit hook backstops 1–3; step 4 is on you.
- **Clean Code:** Actively remove unused imports, duplicated code, and deprecated APIs.
- **MANDATORY — NX IN-PROCESS EXECUTION & DAEMON CONTROL:** In Nx 23+ (the repo is on Nx 24), isolated plugin worker processes create Unix domain sockets under `/tmp/.nx/` which get refused (`connect EPERM`) in sandboxed shells and restricted terminals. Always maintain `"useDaemonProcess": false` in `nx.json`, and ensure `NX_DAEMON=false NX_ISOLATE_PLUGINS=false` is set in root `.env` and `package.json` scripts (`build`, `lint`, `test`). This runs plugin inference in-process and avoids 30-second worker socket connection timeouts.
- **MANDATORY — TEMPLATE DOTFILES SHIP AS UNDERSCORES:** npm pack / publish drops leading dotfiles (`.yarnrc.yml`, `.gitignore`, `.github/`, `.husky/`). In `tools/create-icore/templates/`, all top-level dotfiles must be snapshotted with underscore prefixes (`_yarnrc.yml`, `_gitignore`, `_github/`, `_husky/`). The CLI's `copyTree` restores them to their dotfile names upon project scaffolding, and falls back to generating a minimal `.yarnrc.yml` (`nodeLinker: node-modules`) if missing. Never check in dotfiles under `tools/create-icore/templates/` directly (the whole directory is a gitignored build artifact; nothing in it is tracked). The snapshot copies only files git knows (`git ls-files --cached --others --exclude-standard`, `scripts/snapshot-files.mjs`), so a local `.env` or agent state never reaches the tarball; always run `node tools/create-icore/scripts/snapshot-templates.mjs` and verify with `node tools/create-icore/scripts/check-tarball-dotfiles.mjs`.

## Architecture

Nx monorepo. Yarn 4 (node-modules linker — NOT PnP). Plugins active via `nx.json`: `@nx/js`, `@nx/vite/plugin`, `@nx/webpack/plugin`, `@nx/jest/plugin`, `@nx/eslint/plugin`, `@nx/vitest`. Generators always.

```
apps/
├── api/                  # NestJS gateway — all client traffic enters here
├── microservices/
│   ├── auth/             # AuthStrategy consumer
│   └── upload/           # StorageStrategy consumer
└── client/               # Vite + React 19 + shadcn + Tailwind
libs/
├── shared/               # types, CASL defineAbilitiesFor, strategy contracts, transport helper
├── auth-strategies/
│   ├── supabase/
│   ├── firebase/
│   └── mongodb/
├── storage-strategies/
│   ├── supabase/
│   ├── firebase/
│   ├── cloudinary/
│   ├── minio/
│   ├── r2/
│   └── mongodb/
├── db-strategies/
│   ├── supabase/
│   ├── firebase/
│   ├── d1/
│   └── mongodb/
├── auth-client/          # gateway → auth MS client (NestJS module)
└── upload-client/        # gateway → upload MS client (NestJS module)
tools/
└── create-icore/         # npx CLI source (scaffold new projects; `create-icore migrate` upgrades existing ones)
```

Frontend never imports a provider SDK directly. All auth + storage traffic goes through `apps/api` → microservice → strategy.

## Key Patterns

- **Strategy-pattern auth + storage:** `libs/shared/src/strategies/{auth,storage,db}.ts` defines the `AuthStrategy`, `StorageStrategy`, and `DBStrategy` interfaces. Each MS module wires a factory provider that reads `AUTH_PROVIDER` / `STORAGE_PROVIDER` / `DB_PROVIDER` env and returns the concrete implementation. The contract test suite `runAuthContract(name, factory)` / `runStorageContract(name, factory)` runs against every concrete strategy and the in-memory `FakeAuthStrategy` / `FakeStorageStrategy`.
- **Env layering (3 layers):**
  - **Transport wiring** (gateway ↔ MS): `${PREFIX}_TRANSPORT` (`tcp` default | `redis` | `nats` | `mqtt` | `rmq` | `kafka`) + the matching host/port/url vars; read by `buildTransport(prefix)` in `libs/shared/src/transport.ts`. For `redis` the `${PREFIX}_REDIS_URL` (`redis://[user:password@]host[:port][/db]`, `rediss://` for TLS) is resolved into ioredis `host`/`port`/`username`/`password`/`db`/`tls`: ioredis ignores a `url` key in an options object, so passing the raw URL to Nest silently connected to `localhost:6379`. All six are message-pattern transports (work with `@MessagePattern` + `ClientProxy.send/emit`). gRPC is intentionally NOT offered — it needs `.proto` contracts + `@GrpcMethod` controllers + `ClientGrpc`, incompatible with the message-based gateway↔MS layer. Each broker transport's driver (`@nats-io/transport-node` (NATS v3: Nest 12 no longer imports the old `nats` package), `mqtt`, `amqplib`+`amqp-connection-manager`, `kafkajs`) is an optional peer dep of `@nestjs/microservices`; `rewriteRootPackageJson` adds it to the generated `package.json` for the chosen transport. A seventh value, `local`, is an in-process transport (`LocalServer` + `LocalClientProxy` in `libs/shared/src/local-transport.ts`): the gateway's `ClientProxy` calls the microservice's `@MessagePattern` / `@EventPattern` handlers directly, so it only works when the gateway and the microservices run in the SAME process (the Cloudflare Workers host of the Workers phase, see `docs/superpowers/specs/2026-10-20-cloudflare-workers-design.md`). `create-icore` does not offer it yet; it needs no host/port/url vars, only `${PREFIX}_TRANSPORT=local` on both sides. Errors reach the client in the same `{ status: 'error', message }` shape as over TCP, and a microservice's global `APP_GUARD` still runs.
  - **Provider selection** (per MS): `AUTH_PROVIDER`, `STORAGE_PROVIDER`; read by the MS `useFactory`.
  - **Provider credentials** (per concrete strategy): `SUPABASE_*`, `FB_ADMIN_*`, `CLOUDINARY_*`; injected via `ConfigService`.

  Each MS loads its own `.env` from `apps/microservices/<name>/.env` via `ConfigModule.forRoot({envFilePath: ...})`. `libs/shared` is env-free.

- **Auth flow:** Client sends credentials to `POST /api/auth/{login,register,refresh}` on the gateway. Gateway calls the auth MS over the chosen transport. Auth MS delegates to the configured `AuthStrategy`. Subsequent requests carry `Authorization: Bearer <token>`. Global `AuthGuard` on the gateway extracts and verifies the token by round-tripping to the auth MS (`auth.verify`). `@Public()` decorator exempts routes from the guard.
- **Data fetching:** React Query hooks in `apps/client/src/queries/`. API client `apps/client/src/api/client.ts` wires the external `@idevconn/api-client` pkg (`libs/template-shared` `createIcoreApi`) — cookie session, no client-side refresh (`getRefreshToken` is `null`, a 401 goes straight to `onUnauthorized`/login), typed `ApiError(status, body)`, and an `onError` hook for centralized error reporting.
- **Global state:** Zustand store `apps/client/src/stores/auth.ts` (persist middleware). Draft/dirty-form tracking lives in `@idevconn/use-draft`.
- **Routing:** TanStack Router file-based routes. `_dashboard.tsx` is the protected layout with `beforeLoad` auth check.
- **i18n:** `i18next` + `react-i18next`. 3 languages: English, Russian, Hebrew (RTL). Translations in `apps/client/src/i18n/locales/{en,ru,he}.json`. Language saved in localStorage (`icore-lang`).
- **Styling:** Tailwind CSS 4 with `@tailwindcss/vite` plugin. Dark mode by default. shadcn/ui components.
- **CASL Authorization:** `libs/shared/src/abilities/defineAbilitiesFor(user)` is the single source of truth for ability rules. Backend: `AbilityFactory.forUser` + `AbilityGuard` + `@CheckAbility(action, subject)` on admin endpoints. Frontend: `<AbilityProvider>` in `main.tsx` + declarative `<Can I="action" a="Subject">` gates. Never use `if (!ability.can(...)) return <denied>` in components.
- **Shared Logic:** Common types and CASL rules live in `libs/shared`, exported via the `@icore/shared` alias.
- **API style (`create-icore --api=rest|graphql|both`):** `rest` (default) ships no GraphQL artefact. `graphql` serves notes (CRUD), profile (`me`, `updateProfile`) and storage (list, signed-url, remove) as resolvers on `POST /api/graphql` (`apps/api/src/app/graphql/graphql.module.ts` + `<feature>/graphql/`) and the client's `queries/notes.ts`/`profile.ts` call it; `both` adds `/api/graphql` next to REST and the client stays REST. Always REST in every mode: auth (cookies/redirects), webhooks, admin, storage upload/download, Swagger. Feature surfaces exist only with their feature; the public `health` query always exists (so `--api=graphql --auth=none` is valid, health only). Resolvers run behind the same global guards as controllers (`requestOf`, `@Public()`, `@SkipCsrf()`, `@CheckAbility()`, `@CurrentUser()`); the client sends every operation as a POST, so `X-CSRF-Token` is required on queries too; a GET query runs only with Apollo's preflight header and a session, and mutations over GET are rejected. The per-resolver throttler guard counts each root field separately. Any app importing `ApiGraphqlModule` must register a global `ThrottlerModule` with a `default` throttler. Not on `--host=cloudflare`. See `docs/runbooks/graphql-api.md`.
- **Profile (display name):** `PATCH /api/profile {name}` / GraphQL `updateProfile(name:)` (`apps/api/src/app/profile/`, `ProfileGatewayService` shared by the controller and the resolver; `parseProfileName` = trimmed, 1-100 chars, no control chars, else 400 `invalid_name`; the uid is always the session's). The name lives at the provider behind `AuthStrategy.getProfile/updateProfile` (auth MS `auth.profile.get|update`): Supabase `user_metadata.name` (merged, GoTrue replaces user_metadata whole), Firebase `displayName`, MongoDB `name` field, Postgres `name` column (added with `ADD COLUMN IF NOT EXISTS`). Not stored in the session record: read on demand. A new `AuthStrategy` must implement both methods (the shared contract suite checks them).
- **Storage refs:** `StorageStrategy.upload()` returns `{ bucket, path }`. Frontend resolves these via `GET /api/storage/signed-url?bucket=...&path=...`. Signed URL TTL defaults to 15 min. `assertOwnership(ref, userId)` parses the path's leading segment and throws `Forbidden` when it does not match `req.user.id`. It also rejects traversal (`.`/`..`/empty segments, backslash, control chars), and `GET /api/storage/list?prefix=` / GraphQL `files(prefix:)` answer 400 `invalid_storage_prefix` for the same shapes (`apps/api/src/app/storage/assert-ownership.ts`).

## Provider-specific Setup

The strategy pattern abstracts the provider at runtime, but each concrete strategy has its own setup quirks. Document each provider you ship.

### Supabase (auth + storage)

**Env vars (per MS that uses it):**

```
AUTH_PROVIDER=supabase               # or STORAGE_PROVIDER=supabase
SUPABASE_URL=https://<ref>.supabase.co
SUPABASE_ANON_KEY=eyJ...
SUPABASE_SERVICE_ROLE_KEY=eyJ...     # admin client; bypasses RLS — keep secret
SUPABASE_STORAGE_BUCKET=uploads      # storage MS only
```

**Setup:**

1. Create a project at https://app.supabase.com.
2. Copy URL + anon key + service role key into the MS `.env`.
3. For storage: create the bucket in the Supabase dashboard. Set it private (`public: false`). MIME allowlist and ownership prefix are enforced by the `SupabaseStorageStrategy`, not by Supabase RLS — the strategy uses the service-role client to bypass RLS and applies ownership in code.

**Migrations (Supabase Postgres):**

- All schema lives in `supabase/migrations/<TIMESTAMP>_<name>.sql`, checked in.
- CI runs `supabase db push` to apply pending migrations on deploy.

**Supabase MCP migration gotcha:** NEVER use `mcp__plugin_supabase_supabase__apply_migration` for changes that have a local file in `supabase/migrations/`. The MCP tool inserts a row into `supabase_migrations.schema_migrations` with its own auto-generated timestamp, which won't match your local file's timestamp — the next `supabase db push` in CI fails with "Remote migration versions not found in local migrations directory". Correct workflow:

1. Write the migration file under `supabase/migrations/<TIMESTAMP>_<name>.sql`.
2. Apply the DDL via `mcp__plugin_supabase_supabase__execute_sql` (NOT `apply_migration`).
3. **Immediately** insert the matching registry row so CI's `supabase db push` skips the file:
   ```sql
   insert into supabase_migrations.schema_migrations (version, name)
   values ('<TIMESTAMP>', '<name_without_prefix>');
   ```
4. Commit the local file.

Recovery if you forgot step 3 and CI failed: run the INSERT above via `execute_sql`, re-run the failed CI job.

### Firebase (auth + storage)

**Env vars (per MS that uses it):**

```
AUTH_PROVIDER=firebase               # or STORAGE_PROVIDER=firebase
FB_ADMIN_TYPE=service_account
FB_ADMIN_PROJECT_ID=<your-project-id>
FB_ADMIN_PRIVATE_KEY_ID=<id>
FB_ADMIN_PRIVATE_KEY='-----BEGIN PRIVATE KEY-----\n...\n-----END PRIVATE KEY-----\n'
FB_ADMIN_CLIENT_EMAIL=firebase-adminsdk-<hash>@<project-id>.iam.gserviceaccount.com
FB_ADMIN_CLIENT_ID=<id>
FB_ADMIN_AUTH_URI=https://accounts.google.com/o/oauth2/auth
FB_ADMIN_TOKEN_URI=https://oauth2.googleapis.com/token
FB_ADMIN_AUTH_PROVIDER_X509_CERT_URL=https://www.googleapis.com/oauth2/v1/certs
FB_ADMIN_CLIENT_X509_CERT_URL=https://www.googleapis.com/robot/v1/metadata/x509/firebase-adminsdk-<hash>%40<project-id>.iam.gserviceaccount.com
FB_ADMIN_UNIVERSE_DOMAIN=googleapis.com
FIREBASE_STORAGE_BUCKET=<project-id>.appspot.com  # storage MS only
```

**Setup:**

1. Create a Firebase project at https://console.firebase.google.com.
2. Project Settings → Service accounts → Generate new private key. Download the JSON.
3. Copy the JSON fields into the MS `.env` as `FB_ADMIN_*` variables. The private key must keep its `\n` newline escapes — quote it with single quotes in the .env file.
4. For storage: enable Cloud Storage in the Firebase console. Note the default bucket name (`<project-id>.appspot.com`).
5. Auth: enable the Email/Password provider in Firebase Auth (or other providers via `AuthStrategy.signIn` extensions).

**`firebase-admin` initialization gotcha:** The Firebase Admin SDK is initialized in the strategy constructor using `admin.initializeApp({ credential: admin.credential.cert({...}) })`. Re-initialization in the same process throws "default app already exists" — guard with `admin.apps.length` or use a named app instance for tests.

**Firestore rules / Storage rules deploy:** If the project uses Firestore for any data, the rules live in `firestore.rules` / `storage.rules` at the repo root. Deploy via `firebase deploy --only firestore:rules,storage:rules`. The Firebase CLI must be authenticated with an account that has Editor role on the project. CI deploys rules via the same command using a service-account token stored as `FIREBASE_TOKEN` secret.

**Firestore MCP equivalent of the Supabase migration gotcha:** Firestore is schemaless, so there are no migration files. Schema changes are application code. The closest parallel is rules drift — if you edit rules in the console without committing the file change, the next `firebase deploy --only firestore:rules` will silently overwrite the console-edited rules. Always edit rules in `firestore.rules` and deploy via CLI, never directly in the console.

### MongoDB (auth + storage + db)

**Env vars:**

```
AUTH_PROVIDER=mongodb
STORAGE_PROVIDER=mongodb
DB_PROVIDER=mongodb
MONGODB_URI=mongodb://localhost:27017/icore
JWT_SECRET=your-secret
```

**Setup:**

1. Install MongoDB or use a managed service (e.g., MongoDB Atlas).
2. Set `MONGODB_URI` in your `.env`.
3. Storage uses GridFS. No additional setup required beyond the connection string.
4. Auth is a custom implementation storing users and sessions in MongoDB collections.

### PostgreSQL (db + auth)

**Env vars (db strategy):**

```
DB_PROVIDER=postgres
POSTGRES_URL=postgresql://user:pass@host:5432/dbname
```

**Env vars (auth strategy):**

```
AUTH_PROVIDER=postgres
POSTGRES_URL=postgresql://user:pass@host:5432/dbname
JWT_SECRET=your-secret
JWT_EXPIRES_IN=15m # optional, default 15m
JWT_REFRESH_EXPIRES_IN=7d # optional, default 7d
```

**Setup:**

1. Any PostgreSQL >= 14 instance works: Docker (`docker-compose up postgres`), Neon, Railway, AWS RDS, self-hosted.
2. No schema setup required — tables auto-created on first write per collection (db) or first auth call (auth).
3. Auth tables: `_icore_users`, `_icore_sessions` (prefixed to avoid conflict with your schema).
4. `last_logged_in` column on `_icore_users` updated on every `signIn` and `refresh`.

**Schema (db):** Each collection maps to one table: `id TEXT PRIMARY KEY, data JSONB NOT NULL`.

**Schema (auth):**

```sql
_icore_users  (id, email, password_hash, role, last_logged_in, created_at)
_icore_sessions (id, user_id, family_id, token_hash, revoked_at, expires_at)
```

**Note:** `POSTGRES_URL` must include credentials. For SSL, append `?sslmode=require` to the URL. Both `--auth=postgres` and `--db=postgres` use the same `POSTGRES_URL` — single instance covers both.

**Refresh token hardening (PR #277):** `_icore_sessions.token_hash` stores a SHA-256 hash of the refresh token, never the plaintext. `family_id` groups all tokens issued from one login; replaying a token that was already rotated out (`revoked_at` set) revokes the entire family, not just that row — this is reuse detection for a stolen refresh token. No formal migration exists for this strategy: an existing deployment on the old `refresh_token` column must add/rename columns manually before upgrading.

**`postgres` 4 is ESM-only:** both strategies (`libs/auth-strategies/postgres`, `libs/db-strategies/postgres`) are CommonJS, so they `require('postgres')` (Node 22.12+/24, same interop as `@idevconn/llm-router` in `ai-orchestrator`) and keep a type-only `import type postgres from 'postgres' with { 'resolution-mode': 'import' }` for `postgres.Sql` etc. `vi.mock('postgres')` cannot intercept that `require()`, so `PostgresAuthStrategyOptions.createSql` is a test seam (see `password-rehash.unit.test.ts`). Verified live against `postgres:16` (db CRUD/list/json, auth sign-up/in/verify/refresh with reuse detection). `argon2` is in `create-icore`'s pnpm `allowBuilds`, otherwise `--auth=postgres` + pnpm fails with `ERR_PNPM_IGNORED_BUILDS`.

**Password hashing:** new passwords (`signUp`, and any future change-password flow) hash with argon2id (`libs/auth-strategies/postgres/src/lib/password-hashing.ts`), OWASP's current recommendation. Existing bcrypt hashes (`$2a$`/`$2b$`/`$2y$` prefix) keep verifying — `signIn` detects the hash format and picks bcrypt or argon2id accordingly — and get lazily rewritten to argon2id in `_icore_users.password_hash` right after a successful bcrypt login. No forced password reset, no downtime, no separate migration job. Expect `_icore_users` to hold a mix of `$2b$...` and `$argon2id$...` hashes indefinitely on a live deployment; that's the intended steady state, not corruption.

### Cloudinary (storage only)

**Env vars:**

```
STORAGE_PROVIDER=cloudinary
CLOUDINARY_CLOUD_NAME=<name>
CLOUDINARY_API_KEY=<key>
CLOUDINARY_API_SECRET=<secret>
```

**Setup:**

1. Create an account at https://cloudinary.com.
2. Copy cloud name + API key + API secret from the dashboard.
3. The `CloudinaryStorageStrategy` calls `cloudinary.config({...})` on first upload; no global init is required.

**Signed URLs:** Cloudinary signed delivery URLs are generated via `cloudinary.utils.private_download_url()`. The TTL is encoded in the URL itself; do not cache the URL longer than the chosen TTL.

### MinIO / S3-compatible (storage only)

**Env vars:**

```
STORAGE_PROVIDER=minio
MINIO_ENDPOINT=<host>            # e.g. localhost, minio.internal, s3.amazonaws.com
MINIO_PORT=9000                  # optional, default 9000
MINIO_USE_SSL=false              # optional, default false — set true for anything but local dev
MINIO_ACCESS_KEY=<key>
MINIO_SECRET_KEY=<secret>
MINIO_BUCKET=uploads
```

**Setup:**

1. Self-hosted: run the `minio` service already added to `docker-compose.yml` (and the generated project's copy). Cloud: any S3-compatible provider works the same way — MinIO, Backblaze B2, Cloudflare R2, Amazon S3 — point `MINIO_ENDPOINT`/`MINIO_PORT`/`MINIO_USE_SSL` at it (or use the dedicated `STORAGE_PROVIDER=r2`, see the R2 section).
2. Create the bucket (`MINIO_BUCKET`) before first upload — the strategy does not auto-create it.
3. `MinioStorageStrategy` (`libs/storage-strategies/minio`) applies the ownership-prefix convention in code — not relying on bucket policy. No storage strategy enforces a MIME allowlist today.
4. This is the only storage strategy with zero mandatory external SaaS dependency — pick it when "no vendor lock-in" matters more than managed convenience.

### Cloudflare D1 (db only)

**Env vars:**

```
DB_PROVIDER=d1
D1_ACCOUNT_ID=<account id>
D1_DATABASE_ID=<database uuid>
D1_API_TOKEN=<token with D1 Edit permission>
```

**Setup:**

1. Create a D1 database in the Cloudflare dashboard; note the account id and database id.
2. Create a custom API token with **Account → D1 → Edit**.
3. `D1DBStrategy` (`libs/db-strategies/d1`, `@icore/db-d1`) talks to the D1 REST API (`POST /client/v4/accounts/{account}/d1/database/{db}/query`). Schema is `id TEXT PRIMARY KEY, data TEXT` (JSON), tables auto-created lazily per collection.

**Gotchas:** each call is an HTTPS round trip (slower than local SQLite); 10 s timeout, 429/503 + pre-response network errors retried max 2 (a timeout is NOT retried — a write may have been applied); subject to Cloudflare's global API limit of 1,200 req/5 min (429; `Retry-After` > 30 s fails fast) — see the runbook; max 100 bound params per statement (`too_many_params`); 2 MB per row. Numeric/boolean `==`/`!=`/`in` filters use `CAST(... AS NUMERIC)`, so `== 0` also matches non-numeric strings. With `ai` enabled, the `D1_*` vars reach `ai-orchestrator` via the root `.env` — no manual step. `--auth=supabase --db=d1 --upload=r2` keeps Supabase for identities only. Inside a Worker, a `D1_DATABASE_BINDING` provider (`env.DB`) makes `D1DbModule` use the binding (`createD1BindingClient`) instead of REST — no env, no REST rate limit; binding wins over REST env. See `docs/runbooks/cloudflare-d1-r2.md` (also lists what is deferred: Workers hosting, `--host=cloudflare`).

### Cloudflare R2 (storage only)

**Env vars:**

```
STORAGE_PROVIDER=r2
R2_ACCOUNT_ID=<account id>
R2_ACCESS_KEY_ID=<key>
R2_SECRET_ACCESS_KEY=<secret>
R2_BUCKET=<bucket>
```

**Setup:**

1. Create the bucket yourself — the strategy never creates buckets (missing bucket = `NoSuchBucket` on first upload).
2. Create an R2 API token (Object Read & Write) to get the S3 key pair.
3. `R2StorageStrategy` (`libs/storage-strategies/r2`, `@icore/storage-r2`) uses the AWS SDK v3 S3 client against `https://<R2_ACCOUNT_ID>.r2.cloudflarestorage.com`, region `auto`. Does not use the `minio` package.

**Gotchas:** presigned GET URLs only work on the `*.r2.cloudflarestorage.com` domain (not custom domains); default TTL 900 s, max 7 days (clamped), invalid TTL throws `invalid_ttl`. Keys are `<userId>/<uuid>-<filename>` with `/`, `\` and control chars in filenames replaced by `_`. No MIME allowlist (same as MinIO). See `docs/runbooks/cloudflare-d1-r2.md`.

### AI Orchestrator (LLM routing, optional feature)

`apps/microservices/ai-orchestrator` wraps `@idevconn/llm-router` — a provider-agnostic `LlmRegistry` + `Orchestrator`/`TaskRouter` (decompose → route → critique/retry → synthesize) — behind the same gateway↔MS RPC pattern as `payment`/`jobs`. `libs/ai-client` is the gateway-side client (`AiClientModule.forRoot()`); `apps/api/src/app/ai` exposes `POST /api/ai/{generate,orchestrate,rag/query}` + `GET /api/ai/providers`, guarded by the default `AuthGuard` and a named `ai-burst` throttle.

**Env vars (`apps/microservices/ai-orchestrator/.env`):**

```
AI_TRANSPORT=tcp
AI_PROVIDER=gemini            # platform default; BYOK (per-call apiKey) works regardless
GEMINI_API_KEY=
ANTHROPIC_API_KEY=
OPENAI_API_KEY=
```

**Setup:** all three platform keys are optional — `LlmRegistry`'s own env audit logs a warning per missing key and the registry falls back to BYOK-only for that provider, never crashes on boot. `withInstrumentation`/`withBudget` (llm-router) wrap every strategy: instrumentation always logs provider/model/tokens/latency; budget enforcement only activates when `AI_PRICING_JSON` (a JSON `PricingTable`) is set alongside `AI_MAX_COST_PER_CALL`/`AI_MAX_COST_TOTAL` — pricing is never hardcoded, since a stale baked-in table would silently mis-enforce a budget.

**RAG (opt-in):** needs its own `AI_RAG_POSTGRES_URL` (Postgres + `pgvector` extension) and `OPENAI_API_KEY` (embeddings) — independent of whatever `dbProvider` the rest of the project uses, since RAG must not assume Postgres is the primary database. `RagService` runs the `CREATE EXTENSION`/`CREATE TABLE`/`CREATE INDEX` DDL itself on boot (mirrors `PostgresAuthStrategy.ensureTables()`) — `PgVectorStore` deliberately never runs DDL. Every retrieved chunk is sanitized via llm-router's `sanitizeUntrustedContent` before it reaches a prompt (retrieved content is a classic prompt-injection vector).

**ESM/CJS interop:** `@idevconn/llm-router` ships ESM-only (`"type": "module"`), but this repo's microservices are strict CommonJS (see NestJS tsconfig note below). `apps/microservices/ai-orchestrator/src/app/*.ts` uses `require('@idevconn/llm-router')` (not `import`) for runtime values — Node 22.12+/24 supports synchronous `require()` of an ESM module natively, and `.nvmrc`/every Dockerfile pin Node 24. Type-only imports use `with { 'resolution-mode': 'import' }`. `apps/api`'s gateway code never imports `@idevconn/llm-router` directly — `libs/ai-client` re-exports plain DTOs instead, sidestepping the interop entirely on the gateway side.

**AI usage tracking (opt-in, `@idevconn/ai-usage`):** `AiUsageService` (`apps/microservices/ai-orchestrator/src/app/ai-usage.service.ts`) records one row per LLM call into an `ai_usage_records` collection through the **same `DBStrategy` contract every other feature in this repo uses** — never a Supabase-specific client directly. Storage is wired via `ai-usage-db.provider.ts` (generated the same way as notes' `db.provider.ts`, `tools/create-icore/src/manifest/wire-ai-usage-db.ts`), but **independent of the notes demo's own db axis** — the `ai` feature can be chosen with `example=none`, so this file is always generated whenever `ai !== 'none'`, regardless of `example`. It provides the real `DBStrategy` for whatever `DB_PROVIDER` the project picked (supabase/firestore/mongodb/postgres — this repo's own committed default is supabase, migration: `supabase/migrations/20260908090835_create_ai_usage_records.sql`, generic `id text primary key, data jsonb not null` shape, same as every other Supabase-backed collection), or a `FakeDBStrategy`-backed `NullDbModule` (in-memory, lost on restart, never crashes) when `DB_PROVIDER=none`. `AiUsageService` never needs to know which one it got.

Since `LlmCallEvent` (llm-router's `onCall`/`onCost` payload) has no notion of _which_ gateway request or user triggered it — strategies are wrapped once at registry construction and shared across every call — `AiController` opens an `AsyncLocalStorage` context (`ai-usage.context.ts`) per `@MessagePattern` handler (`operation`/`userId`/`keySource`), and `app.module.ts`'s `onCall` hook reads it back to tag each recorded row; a call made outside any context is tagged `'unknown'` rather than silently dropped. `AiController` also exposes `ai.usage.summary`/`ai.usage.timeseries` message patterns. The gateway (`apps/api/src/app/ai/ai.module.ts`) mounts `AiUsageModule.forRoot()` from `@idevconn/ai-usage/server` — its `AdminAiUsageController` is registered by the package itself, so `@CheckAbility('read', 'AiUsage')` is applied **imperatively** (`CheckAbility(...)(AdminAiUsageController)`) rather than as a decorator, per the package's own README; `GatewayAiUsageDataSource` just forwards to the MS over `AiClientService.getUsageSummary`/`getUsageTimeseries` — the gateway never talks to any db provider directly. When `authProvider=none`, `create-icore` overlays an auth-none variant of `ai.module.ts` (`scaffold-auth-none.ts`'s `AI_MODULE_NO_AUTH_TS`) that drops the `CheckAbility` wiring entirely — `apps/api/src/app/abilities` doesn't exist in that mode (no login at all), so the dashboard is simply left ungated, same as every other route in an auth=none project. `by_user[].email` is `null` for every row (no `auth.getUser` RPC exists yet to enrich it) — a documented follow-up, not a bug. Client dashboard shipped for `client-shadcn` only (`/admin/ai-usage`, admin-only nav item + route, no chart library yet so the timeseries renders as a table) — `client-mui`/`client-antd` parity is a follow-up.

## Commands

- `yarn install` — install all dependencies (root + workspaces)
- `yarn nx run-many -t serve` — start all servable projects
- `yarn nx build <project>` — build a single project
- `yarn nx test <project>` — run unit tests for a project
- `yarn nx run-many -t lint test build` — full pre-merge check across affected projects
- `yarn nx graph` — open the dependency graph in the browser
- `yarn nx g @icore/workspace-plugin:microservice <name>` — scaffold a new NestJS microservice (`apps/microservices/<name>`), its `@icore/<name>-client` library (`libs/<name>-client`), and AST-wire it into `apps/api` (`features.module.ts`, `gateway-services.ts`, `package.json`, `.env.example`). Optional flags: `--transport=<tcp|redis|nats|mqtt|rmq|kafka>`, `--port=<number>`, `--inspectPort=<number>`, `--withDb`, `--withDocker`, `--skipBff`, `--tags=<csv>`.

## Testing

- **Philosophy:** Test behavior, not implementation.
- **Unit Tests:** Vitest. Files named `*.unit.test.ts(x)` co-located in `__tests__/` next to the source.
- **Strategy contract tests:** Every concrete strategy (Supabase, Firebase, Cloudinary) runs `runAuthContract(name, factory)` / `runStorageContract(name, factory)` from `@icore/shared`. A passing contract is the gate for "this strategy is interchangeable with the others".
- **E2E Tests:** Playwright in `apps/client/e2e/`. Files named `*.spec.ts`. The smoke suite spawns the gateway + both microservices with `FakeAuthStrategy` + `FakeStorageStrategy` (no real provider calls in CI).
- **Redis contract test (`libs/shared`):** `redis-session-store.contract.integration.test.ts` needs a REAL Redis (distributed-lock correctness cannot be faked). It uses `REDIS_TEST_URL` / `localhost:6379` when reachable (CI's service container) and otherwise starts a throw-away local server via `redis-memory-server` (devDependency, `dependenciesMeta.built=false` so installs never compile Redis). The first local run compiles Redis once (~3-5 min on a loaded machine; cached under `node_modules/.cache/redis-memory-server`). Have `redis-server` installed? Set `REDISMS_SYSTEM_BINARY=$(which redis-server)` to skip the compile. An explicit but unreachable `REDIS_TEST_URL` fails loudly instead of falling back.
- **Temp dirs in `create-icore` tests:** the scaffold tests create ~60 directories per run with `mkdtemp(join(tmpdir(), ...))`. `vitest.global-setup.mjs` (`scripts/test-tmp-root.mjs`) points `TMPDIR` at one `icore-vitest-*` root per run and removes it afterwards (a run killed before cleanup is pruned by the next one after 24 h), so new tests need no `afterAll(rm)`. Before it, thousands of generated projects piled up in `/tmp`. A test that spawns a process with its own env must pass `TMPDIR` through if it also creates temp dirs.
- **Run:** `yarn nx test <project>` or `yarn nx run-many -t test` for all.

## NestJS tsconfig

API + microservice tsconfigs use `module: nodenext` and `moduleResolution: nodenext`. Nest 12 is ESM-only (`"type": "module"` on every `@nestjs/*` package); the projects stay `"type": "commonjs"` and Node 24 `require()`s the ESM Nest packages (`node16` cannot: `TS1479`). `tsconfig.base.json` does NOT set `module` or `moduleResolution` — each project tsconfig picks what it needs (Vite client uses `bundler`, NestJS uses `nodenext`). The `@icore/shared` path alias resolves from `tsconfig.base.json` `paths`.

Nest 12 no longer imports `reflect-metadata` itself: every Nest entry (`apps/api` and each microservice `src/main.ts`, `apps/worker/src/index.ts`) starts with `import 'reflect-metadata';` and every Nest project's vitest config has `setupFiles: ['reflect-metadata']` (pinned by `nest-reflect-metadata.unit.test.ts`; the microservice generator templates carry both). jest cannot load ESM Nest, so the client libs (`libs/*-client`) are vitest projects, as is what `nx g @icore/workspace-plugin:microservice` generates; only the `*-e2e` projects still use jest. `@nx/nest@24.0.6` peers `@nestjs/core|common` `<12`: yarn prints `YN0060` for it, harmless (we use `@nx/nest` for generators only; `packageExtensions` cannot override an existing peer range). The Cloudflare Worker needs `"define": {"import.meta.url": ...}` in `wrangler.jsonc` (`@nestjs/swagger` 12 calls `createRequire(import.meta.url)` at import time) and alias stubs for `@nats-io/transport-node` and `@fastify/static`. See `docs/runbooks/nest-12-migration-probe.md`.

## Important

- Signup may not yield a session: with Supabase "Confirm email" on, `AuthStrategy.signUp` throws `EmailConfirmationRequiredError`, the auth MS answers `{status:'confirmation_required'}` and `POST /api/auth/register` returns **202** (no cookies); the clients then show the check-email screen. Login before confirming is **403** `email_not_confirmed`. Provider emails link to `CLIENT_ORIGIN` (gateway env) — Supabase's own Site URL must match it or links point at `localhost:3000`. See `docs/runbooks/auth-email-setup.md`.
- Forgot password (Supabase + Firebase): `AuthStrategy.requestPasswordReset/confirmPasswordReset` → MS `auth.password.forgot|reset` → `POST /api/auth/password/forgot` (always 200, no enumeration, tighter 5/min throttle) and `/password/reset` (400 `password_too_short`/`invalid_reset_token`/`weak_password`; deletes the user's Redis sessions, starts a new one). **Session-kill semantics live in the strategies, not the gateway:** Supabase relies on GoTrue's admin password update deleting every session atomically (an explicit `signOut` afterwards 403s with `session_not_found` — don't add one back); Firebase's password change already invalidates refresh tokens and the explicit uid-wide `revokeRefreshTokens` is best-effort and must run BEFORE the new session is minted (it is uid-wide). Clients are gated by `VITE_AUTH_HAS_PASSWORD_RESET` (set by `create-icore` for supabase/firebase); `/reset-password` redirects to `/login` when off, forwards Firebase `mode=signIn` links to `/auth/callback` (the Firebase action URL is project-wide) and strips the token from the URL. See `docs/runbooks/auth-email-setup.md`.
- **Auth strategy errors must be `RpcException(code)`, never a plain `Error`.** Nest's RPC filter scrubs a plain `Error` to `{status:'error', message:'Internal server error'}` before it crosses the gateway↔MS transport, so `AuthClientService.mapRpcErrors` (`RPC_ERROR_MAP`) cannot recognise it and the gateway answers 500 (a wrong password returned 500 on Supabase, MongoDB and the fake). Codes the gateway maps: `invalid_credentials` → 401, `email_not_confirmed` → 403, `user_already_exists` → 409, `auth_provider_unavailable` → 503 (Supabase `signIn` classifies GoTrue status 0 / 401 / 403 / 5xx that way via `classifySignInError`). Anything unrecognised stays a plain `Error` on purpose — a genuine 500. Without provider env the auth MS boots on a working in-memory fake, so an unregistered user's login is a correct 401, not a 503.
- **`AUTH_TCP_SECRET` is fail-fast in production.** `assertAuthTcpSecret` (`libs/shared/src/env.ts`) runs from `apps/microservices/auth/src/main.ts` (inside the `bootstrapMicroservice` createApp callback, so it logs and exits 1) and `apps/api/src/main.ts` (only when the gateway proxies an `auth` service): with `NODE_ENV=production` and an empty secret the process refuses to start instead of rejecting every request at runtime. Deliberately in the process entry, not a module `onModuleInit`: the Cloudflare Worker host injects env per request, so module init would see it empty. `HmacAuthGuard` keeps its per-request throw as the backstop for that host. Outside production nothing changes (one warning, unsigned traffic allowed).
- **`migrate --agent` and `doctor`:** `create-icore migrate --agent=<claude-code|codex|opencode|copilot|false>` hands an `ai-prompt` migration to an installed coding agent. The agent never commits: `create-icore` shows `git status --short` + `git diff HEAD --stat`, asks the user to confirm and commits `migrate: <id>` itself; an agent that commits on its own, switches branch, exits non-zero or changes nothing, a declined confirmation, or a failing commit (hook) all leave the run paused with the next step logged, the next run needs a clean tree, and an entry counts as applied only for a commit subject exactly `migrate: <id>` (see `docs/runbooks/authoring-a-migration.md`). `create-icore doctor` is read-only (no writes, no provider calls) and never prints secrets; it exits 1 only on an error. Where-to-find texts for provider credentials live in `tools/create-icore/src/lib/credential-hints.ts` and feed both the generated `docs/SETUP.md` and doctor's hints. The scaffold smoke runs it in install mode. See `tools/create-icore/README.md`.
- **`--architecture=monolith` (`apps/monolith`, Node host only):** `create-icore --architecture=monolith` (default `microservices`; wizard asks on `--host=node` only) adds `apps/monolith`, one process hosting the gateway (`apps/api`, set up by the shared `configureGateway` in `apps/api/src/configure-gateway.ts`) plus the auth/upload/notes microservices the features generate, over `local` set in code (`start.ts`), never in an env file, so splitting is needs no code edit (stop the monolith, run `yarn dev:services`; booted by hand once, not covered by CI; keeping the monolith while moving one service out is unsupported). One env file `apps/monolith/.env` (loaded first, first value wins across files, so per-service `MONGODB_URI` names collapse; `doctor` warns on diverging shared keys); signing and the production `AUTH_TCP_SECRET` fail-fast are unchanged. payment/jobs/ai-orchestrator stay separate processes on `--transport`. Compose runs `monolith`; gateway/auth/upload/notes sit behind profile `services` (both gateway and monolith publish 3001; payment/jobs/ai keep theirs without a profile); both compose layouts were booted by hand once. Conflicts (cloudflare, nothing to host, broker transport crossing no boundary) warn and ask, `--yes` continues. Run from the project root (env paths are cwd-relative). `yarn dev` hot reload is absent (existing `NX_DAEMON=false` behaviour). See `docs/runbooks/monolith-architecture.md`.
- `@Public()` decorator exempts routes from `AuthGuard` (login, register, refresh, webhooks).
- `@Public()` does NOT exempt a route from `CsrfGuard` — add `@SkipCsrf()` (`apps/api/src/app/http/skip-csrf.decorator.ts`) too if the route is genuinely CSRF-exempt (it issues the CSRF cookie itself, or it's a provider webhook with no browser cookie jar). They are separate metadata keys on purpose: making a route public must never silently drop CSRF protection.
- **Named throttlers are scoped, with a fail-closed floor.** `@nestjs/throttler` applies every named throttler to every route; `@Throttle({ '<name>': … })` only overrides its numbers. `apps/api/src/app/http/throttler.config.ts` therefore gives `auth-burst` and `ai-burst` `skipUnlessDeclared('<name>')` (a route is counted only when it, or its controller, declares that name) and adds a `default` throttler (120 requests/minute, no `skipIf`) so a route without a decorator is still limited, never unlimited. Every new LLM-backed or other costly route must declare its own `@Throttle`; any new named throttler must use `skipUnlessDeclared`; a webhook that must not be limited opts out with `@SkipThrottle({ default: true })`. Pinned by `throttler.config.unit.test.ts`.
- `@CheckAbility(action, subject)` enforces CASL rules on admin endpoints — server is the source of truth, the client `<Can>` is UX only.
- Build artifacts (`dist/`, `.vite/`, `.nx/`) are gitignored — do not commit them.
- `.env` files are gitignored. Each MS ships a `.env.example` committed alongside its `.env`.
- The `.husky/pre-commit` hook runs lint-staged + `nx affected -t lint test` on every commit. Never bypass with `--no-verify` — fix the underlying issue.
- Bull Board (`/api/admin/queues`) is gated by `BullBoardAuthMiddleware` (PR #275, reworked for BFF) — it resolves the `icore_sid` session cookie against `SESSION_STORE` and requires `record.role === 'admin'`, checked ahead of the board's raw Express router since it never passes through the Nest `AuthGuard` pipeline. There is no Bearer token to send any more. Because that router also bypasses the global `CsrfGuard`, the middleware additionally rejects cross-origin mutating requests (`Origin` ≠ `Host`) — bull-board's bundled UI cannot send `X-CSRF-Token`.
- **GraphQL schema and codegen are checked in CI.** After changing a resolver or a GraphQL type run `yarn nx run api:graphql-schema` and commit `apps/api/schema.gql`; after changing a client `.graphql` operation run `yarn nx run client-shadcn:graphql-codegen` and commit `src/gql/types.ts` (identical in the three templates). The `check` job fails on drift of either. `graphql-codegen` depends on `api:graphql-schema` because generated projects do not ship `schema.gql` (it is the full-feature schema; the gateway writes it when booted outside production). GraphQL introspection, GraphiQL and unmasked errors are on unless `NODE_ENV=production`: every deployed gateway / Docker image must set it.
- Swagger (`/api/docs`) is disabled when `NODE_ENV=production` (`apps/api/src/should-enable-swagger.ts`, PR #276) — it was previously exposed unconditionally.
- RabbitMQ queues declare `durable: true` (`libs/shared/src/transport.ts`, PR #278) — a broker restart no longer silently drops queued messages.
- `docker-compose.yml`'s postgres/redis services have named volumes (`icore_postgres_data`, `icore_redis_data`) and postgres binds to `127.0.0.1:5432` instead of all interfaces (PR #279).
- **Generated projects must not drift from this repo.** `tools/create-icore/_template-shell/package.json` is the ROOT package.json of every scaffolded project (copied last by `snapshot-templates.mjs`, overriding the repo's own) and is hand-maintained — it had silently fallen to Nx 22 / ESLint 9 / vitest 4 / jsdom 22 while the repo (and the nx.json / eslint / vitest configs it ships) were on Nx 23 / ESLint 10 / vitest 5 / jsdom 30. `template-shell-drift.unit.test.ts` now fails when any dependency present in both files (or pinned in `scaffold-env.ts`'s `TRANSPORT_DEPS` / `MONGODB_DEPS`) differs in version; after bumping a dep in the root `package.json` run `node tools/create-icore/scripts/sync-template-shell.mjs` (and update the `scaffold-env.ts` pins). Shell-only dependencies are untouched; a genuine, justified divergence goes in the test's `ALLOWED_DIVERGENCE` with a reason. Link-mode scaffold smoke cannot see this class of bug (it reuses the repo's `node_modules`) — only an install-mode run does (`smoke-scaffold.mjs --mode=install --run`, and the nightly matrix).
- **pnpm projects need `shamefullyHoist: true`** (written into the generated `pnpm-workspace.yaml` by `writePnpmWorkspace`). The built microservice bundles keep every non-`@icore` package external and resolve it upward from `dist/` to the ROOT `node_modules`; pnpm's strict isolation does not hoist a dependency declared only in a workspace lib (`firebase-admin` in `libs/firebase-admin`, `ioredis` in `libs/shared`), so without it the service dies at boot with `Cannot find module`. The nightly `Scaffold Smoke Matrix` used to hide this: `--run-seconds=25` only watches for a crash marker for 25 s, and on a slower runner the crash lands after the window (a false green); it now waits 90 s. A scaffold-smoke boot check proves nothing about a service that has not finished building — keep the window generous.
- **Generated clients are typechecked in link-mode scaffold smoke** (`smoke-scaffold.mjs` adds `apps/client/tsconfig.app.json` + `.spec.json` to the `tsc` loop; skipped for `--ui=none`). Template-only fixes that need a mode switch live in the generator (`wire-client.ts` `aiUsage` icon name for shadcn only; the `--auth=none` shadcn `PageLayout` in `scaffold-auth-none.ts` accepts the CASL gate props). MUI 9 dropped system props on `Typography`/`Stack`/`Box`-like components: use `sx`.
- `.nvmrc` and every Dockerfile/CI workflow are aligned on Node 24 (PR #280) — don't introduce a Node 22 reference.
- Generated projects now ship `.github/workflows/ci.yml` (a thin `nx affected -t lint test build` pipeline) via `tools/create-icore/_template-shell/.github/workflows/ci.yml` — previously scaffolded projects had zero CI/CD (PR #281).
- `Dockerfile.client` + `nginx.client.conf` (PR #282) give the React client a production multi-stage build (`node:24-alpine` → `nginx:1.27-alpine`, SPA fallback) — the client had no Docker path before. Uses the real Nx target `vite:build`, not `build`.
- Redis is in every scaffold regardless of `--transport` unless `--session=memory` — by default it backs the BFF `SessionStore` (`SESSION_REDIS_URL`), not just the redis transport. `--session=memory` (gateway `SESSION_STORE=memory`) uses `InMemorySessionStore` instead: loud boot warning, in `NODE_ENV=production` it needs `SESSION_STORE_ALLOW_MEMORY=true`, one gateway instance only, a restart logs everyone out; the generator then drops Redis from compose unless `jobs=bullmq` or `transport=redis` (`rewriteComposeSession`). Unset `SESSION_STORE` = redis. `create-icore`'s `rewriteComposeTransport` rewrites the compose `*_TRANSPORT` values for tcp/broker transports (previously hardcoded `redis`); see `docs/runbooks/local-docker.md`.
- **Durable Object stores (Workers phase, inert until `apps/worker`):** `DurableObjectSessionStore` and `DurableObjectThrottlerStorage` (`libs/shared/src/cloudflare/`) keep BFF sessions and throttle counters in Durable Objects (per user / per key) so they hold across Worker isolates. The object logic (`SessionObjectCore`, `ThrottleObjectCore`) is plain TS over a structural `DurableObjectStorageLike`; the Worker host wraps it in `DurableObject` subclasses. Session ids are `base64url(uid).<random>`; the Redis `SessionStore` invariants apply (atomic delete-and-return, `update` never resurrects). Not live-tested on Cloudflare.
- **`apps/worker` (Cloudflare Workers host, Workers phase, inert until `--host=cloudflare`):** one Worker hosting the gateway's modules and the auth/upload/notes microservices in one isolate over `X_TRANSPORT=local`, with `SESSION_STORE=durable-object`, Durable Object throttler storage and an optional D1 binding. Build = `tsc` first (esbuild drops `emitDecoratorMetadata`; implicit DI would silently yield `undefined`), then Wrangler. `yarn nx run worker:smoke` (`wrangler dev --local`, no account) runs in the CI `build` job. `NODE_ENV` is forced to `production` on a deployed Worker, so the dev fakes only run under `--define`. `create-icore --host=cloudflare` (axis `host`, wizard question, config key `host`; `wire-host.ts`) ships it: implies `--transport=local` + `--session=durable-object`, supports `--auth=supabase|none`, `--db=d1|none`, `--upload=r2|none`, rejects payment/jobs/ai and other providers with an error, drops Dockerfiles/compose/nginx, and regenerates `apps/worker/src/hosted-apps.ts` + wrangler vars/D1 binding per chosen features (the one file importing other apps, so add/remove a microservice there). Scaffold smoke has cloudflare combos (typecheck in `pipeline.yml`, install + `worker:smoke` in the nightly matrix). It also writes `.github/workflows/deploy-cloudflare.yml` (push to main → `nx run worker:build` → `wrangler deploy`, secrets `CLOUDFLARE_API_TOKEN`/`CLOUDFLARE_ACCOUNT_ID`) and an `assets` binding serving the built client (`run_worker_first: ["/api/*"]`, SPA fallback; `worker:build` depends on `client:vite:build`). See `docs/runbooks/cloudflare-workers-host.md`. Not live-tested on Cloudflare.
- See `docs/runbooks/third-party-infra-audit-fixes.md` for the full rationale behind the above (source: third-party iCore infrastructure audit, 2026-09-07).
- `create-icore`'s post-scaffold package-manager install (`tools/create-icore/src/lib/scaffold.ts`'s `runInstall`) checks the install's exit status — a failed install (e.g. npm's `EALLOWSCRIPTS` on project-scoped installs, caused by a global `allow-scripts` npm config that's only valid at user scope) now prints a warning + manual `cd <dir> && <pm> install` fallback instead of the normal "Project scaffolded / Done" success block.
- `MongoDbDBStrategy.getModel()` (`libs/db-strategies/mongodb/src/lib/mongodb-db.strategy.ts`) casts the model through `Model<unknown>` before caching it — mongoose >=9.10.0 tightened `Model`'s generic variance, and the `^9.9.5` dependency range means every fresh scaffold install (npm/pnpm/yarn) resolves to whatever's newest, so an unqualified assignment there breaks the `db=mongodb` build regardless of package manager.
- **Refresh-lock invariants (don't regress):** everything done while holding `RedisSessionStore.withRefreshLock` must finish well inside `lockTtlMs` (30 s) — hence the 8 s `IN_LOCK_RPC_TIMEOUT_MS` on `AuthClientService.refresh`/`verify` and ONLY those; don't add unbounded work there. `AuthGuard` must treat a provider `invalid_refresh_token` as a lost race (re-read the record, compare refresh tokens) before deleting the session, and `RedisSessionStore.update` must stay `SET … XX` (resolving `false` when the session is gone — `AuthGuard` then revokes the pair it just minted). `SessionStore.delete`/`deleteAllForUser` must stay atomic read-and-delete (`GETDEL`) returning the deleted records: logout / admin revoke revoke THOSE tokens, never a separate earlier `get()`. See `docs/runbooks/bff-session-auth-migration.md` § Parallel requests and the refresh lock.
- Auth is now a full BFF (Backend-For-Frontend) session model: the browser holds only an opaque, httpOnly `icore_sid` cookie, never a provider token. The gateway resolves identity via a Redis-backed `SessionStore` (default Redis: requires `SESSION_REDIS_URL` and boot fails fast without it; in-memory is an explicit opt-in via `SESSION_STORE=memory`) and refreshes the underlying provider token pair server-side under a distributed lock. The global `CsrfGuard` now covers every mutating route, not just auth — send `X-CSRF-Token` on every non-GET request. See `docs/runbooks/bff-session-auth-migration.md` for the env var, forced-relogin-on-deploy consequence, and known gaps.

<!-- nx configuration start-->
<!-- Leave the start & end comments to automatically receive updates. -->

## General Guidelines for working with Nx

- For navigating/exploring the workspace, invoke the `nx-workspace` skill first - it has patterns for querying projects, targets, and dependencies
- When running tasks (for example build, lint, test, e2e, etc.), always prefer running the task through `nx` (i.e. `nx run`, `nx run-many`, `nx affected`) instead of using the underlying tooling directly
- Prefix nx commands with the workspace's package manager (e.g., `pnpm nx build`, `npm exec nx test`) - avoids using globally installed CLI
- You have access to the Nx MCP server and its tools, use them to help the user
- For Nx plugin best practices, check `node_modules/@nx/<plugin>/PLUGIN.md`. Not all plugins have this file - proceed without it if unavailable.
- NEVER guess CLI flags - always check nx_docs or `--help` first when unsure

## Scaffolding & Generators

- For scaffolding tasks (creating apps, libs, project structure, setup), ALWAYS invoke the `nx-generate` skill FIRST before exploring or calling MCP tools

## When to use nx_docs

- USE for: advanced config options, unfamiliar flags, migration guides, plugin configuration, edge cases
- DON'T USE for: basic generator syntax (`nx g @nx/react:app`), standard commands, things you already know
- The `nx-generate` skill handles generator discovery internally - don't call nx_docs just to look up generator syntax

<!-- nx configuration end-->
