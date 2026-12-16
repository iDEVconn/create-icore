# @idevconn/create-icore

Scaffold a new iCore monorepo project in seconds.

> New here? The five-minute path with no external account: [`docs/QUICKSTART.md`](https://github.com/iDEVconn/create-icore/blob/main/docs/QUICKSTART.md) (`--local`).

## Usage

```bash
npm init @idevconn/icore my-saas -- --auth=supabase --db=supabase --upload=supabase --ui=shadcn
```

`npm init @idevconn/icore` follows the standard npm convention — npm resolves it to `@idevconn/create-icore` and runs the bundled `create-icore` binary. Equivalent invocations:

```bash
yarn create @idevconn/icore my-saas                # yarn berry / classic
pnpm create @idevconn/icore my-saas                # pnpm
npx @idevconn/create-icore my-saas                 # direct
npm i -g @idevconn/create-icore && create-icore my-saas
```

## Flags

| Flag             | Values                                                                             | Default                                     | Notes                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| ---------------- | ---------------------------------------------------------------------------------- | ------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `--host`         | `node` \| `cloudflare`                                                             | prompted (`node`)                           | Where the project runs. `cloudflare` generates one Cloudflare Worker (`apps/worker`) hosting the gateway + microservices, with Durable Object sessions, D1 and R2. Implies `--transport=local` and `--session=durable-object`; supports `--auth=supabase\|none`, `--db=d1\|none`, `--upload=r2\|none`, no payment/jobs/ai. See `docs/runbooks/cloudflare-workers-host.md`.                                                                                                     |
| `--architecture` | `microservices` \| `monolith`                                                      | prompted on `--host=node` (`microservices`) | `monolith` adds `apps/monolith`: the gateway plus auth/upload/notes in ONE Node process on the in-process `local` transport (`yarn dev`; payment/jobs/ai stay separate). Switching to the split layout (`yarn dev:services`, every service as its own process) is needs no code change (booted by hand once, not covered by CI); moving only one service out of the monolith is unsupported. No effect with `--host=cloudflare`. See `docs/runbooks/monolith-architecture.md`. |
| `--auth`         | `supabase` \| `firebase` \| `mongodb` \| `postgres` \| `none`                      | prompted                                    | Auth provider. Use `none` for a minimal SPA with no login system — skips db, example, and transport questions.                                                                                                                                                                                                                                                                                                                                                                 |
| `--db`           | `supabase` \| `firebase` \| `mongodb` \| `postgres` \| `sqlite` \| `d1` \| `none`  | prompted                                    | Database backend. Fully independent of `--auth` — mix-and-match combos like `--auth=firebase --db=supabase` are first-class. Use `none` when `--auth=none` (set automatically).                                                                                                                                                                                                                                                                                                |
| `--upload`       | `supabase` \| `firebase` \| `cloudinary` \| `minio` \| `r2` \| `mongodb` \| `none` | prompted                                    | File upload provider. Use `none` to remove the upload microservice entirely.                                                                                                                                                                                                                                                                                                                                                                                                   |
| `--ui`           | `shadcn` \| `antd` \| `mui` \| `none`                                              | `shadcn`                                    | UI library. `shadcn` (Tailwind 4 + shadcn/ui), `antd` (Ant Design 6), `mui` (MUI 9 / Material Design), or `none` for an API-only project without the React client (not available with `--host=cloudflare`). With every option `none`, only the bare gateway is generated and a notice says so.                                                                                                                                                                                 |
| `--payment`      | `paypal` \| `none`                                                                 | prompted (`none`)                           | Payment microservice (`@idevconn/payment`).                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| `--jobs`         | `bullmq` \| `none`                                                                 | prompted (`none`)                           | BullMQ workers + bull-board (requires Redis).                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| `--ai`           | `llm-router` \| `none`                                                             | prompted (`none`)                           | AI orchestrator microservice (`@idevconn/llm-router`).                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `--example`      | `notes` \| `none`                                                                  | prompted (`notes`)                          | Notes sample feature (always `none` with `--auth=none`).                                                                                                                                                                                                                                                                                                                                                                                                                       |
| `--api`          | `rest` \| `graphql` \| `both`                                                      | `rest`                                      | API style. `graphql` serves notes, profile and storage (list, signed-url, remove) as GraphQL on `/api/graphql` and the client uses it; `both` adds `/api/graphql` next to REST (client stays REST). Auth, uploads/downloads, webhooks and admin always stay REST. Not available with `--host=cloudflare`. See `docs/runbooks/graphql-api.md`.                                                                                                                                  |
| `--transport`    | `tcp` \| `redis` \| `nats` \| `mqtt` \| `rmq` \| `kafka`                           | `tcp`                                       | Microservice transport                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `--session`      | `redis` \| `memory`                                                                | `redis`                                     | Where login sessions live. `memory` = no Redis service (restart logs everyone out, one gateway instance only). Ignored with `--auth=none`.                                                                                                                                                                                                                                                                                                                                     |
| `--local`        | —                                                                                  | off                                         | No-account preset: `--auth=postgres --db=postgres --upload=minio` for whatever the other flags leave unset (an explicit flag wins; ignored on `--host=cloudflare`). Start the services with the `docker compose up -d …` line the CLI prints, then `yarn dev`.                                                                                                                                                                                                                 |
| `--no-git`       | —                                                                                  | git enabled                                 | Skip `git init`                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| `--no-install`   | —                                                                                  | install enabled                             | Skip `yarn install`                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| `--yes`, `-y`    | —                                                                                  | ask                                         | Accept the default for every choice not given as a flag (no prompts). Without a terminal (CI, pipes, agents) every choice must be a flag or `--yes`; a missing one fails with exit 1 and lists the missing flags                                                                                                                                                                                                                                                               |
| `--config`       | path to `.json` file                                                               | —                                           | Pre-fill any wizard answer from a JSON file. Missing fields still prompt interactively. CLI flags override config values. See **Non-interactive / CI mode** below.                                                                                                                                                                                                                                                                                                             |

> **Deprecated:** `--storage` is a deprecated alias for `--upload`. A warning is printed to stderr and the value is forwarded to `--upload`. Remove `--storage` from your scripts.

## Examples

```bash
# Full stack with Supabase + shadcn/ui
npm init @idevconn/icore my-saas -- --auth=supabase --db=supabase --upload=supabase --ui=shadcn

# Firebase auth + Supabase Postgres for app data (mix-and-match)
npm init @idevconn/icore my-saas -- --auth=firebase --db=supabase --upload=cloudinary --ui=shadcn

# Ant Design + Cloudinary
npm init @idevconn/icore my-saas -- --auth=supabase --db=supabase --upload=cloudinary --ui=antd

# Material UI + Firebase
npm init @idevconn/icore my-saas -- --auth=firebase --db=firebase --upload=cloudinary --ui=mui

# Supabase identities only; data in Cloudflare D1, files in Cloudflare R2
npm init @idevconn/icore my-app -- --auth=supabase --db=d1 --upload=r2

# Firebase auth + Cloudinary uploads
npm init @idevconn/icore my-app -- --auth=firebase --db=firebase --upload=cloudinary

# Skip the upload microservice entirely (--upload=none)
npm init @idevconn/icore api-only -- --auth=supabase --db=supabase --upload=none --no-install

# No auth — simple SPA (no login system, no auth microservice)
npm init @idevconn/icore spa-app -- --auth=none --upload=none --no-install

# Fully non-interactive: defaults for everything not given (CI / scripts)
npm init @idevconn/icore my-app -- --yes --ui=antd --no-install

# GraphQL API (client uses /api/graphql)
npm init @idevconn/icore my-saas -- --auth=supabase --db=supabase --upload=supabase --api=graphql

# NATS transport
npm init @idevconn/icore my-app -- --auth=supabase --db=supabase --upload=supabase --transport=nats
```

## Non-interactive / CI mode

Pass `--config <path>` to skip individual prompts using a JSON file. Any field omitted from the file is still asked interactively. Individual CLI flags always override config file values.

```json
{
  "projectName": "demo-saas",
  "authProvider": "supabase",
  "dbProvider": "supabase",
  "upload": "cloudinary",
  "payment": "none",
  "jobs": "bullmq",
  "example": "notes",
  "ui": "shadcn",
  "transport": "nats",
  "session": "redis",
  "packageManager": "yarn",
  "initGit": true,
  "install": false
}
```

```bash
# Fully non-interactive — all fields in config, no prompts
npx @idevconn/create-icore --config ./my-config.json

# CLI flag overrides config value (firebase wins over supabase in the file)
npx @idevconn/create-icore --auth firebase --config ./my-config.json
```

Field names mirror the TypeScript `CreateIcoreOptions` type. Unknown fields are silently ignored. `targetDir` is always derived from `projectName` + the working directory and is ignored if present.

## Building

Run `nx build create-icore` to build the library.

## Migrating an existing project

Projects scaffolded by an older `create-icore` version can absorb generator/template fixes shipped since, without regenerating from scratch:

```bash
cd my-existing-project
npx @idevconn/create-icore migrate --to=latest   # or --to=0.15.0 for a specific version
```

`migrate` requires a clean git working tree and walks any pending migrations relevant to your project's chosen providers/UI (read from your generated `blueprint.json`) one at a time:

- Mechanical fixes are applied and committed automatically (commit message `migrate: <id>`).
- Fixes that need judgment print a description and the real diff from how `create-icore`'s own template changed, then pause — apply the equivalent change yourself (with your own coding assistant, adapting to any customization you've made), commit your work with the commit subject exactly `migrate: <id>` (any other subject is not recognised and the entry stays pending), then re-run the same `migrate` command to continue. Re-running is always safe — already-applied migrations are detected from your git history and skipped.

Flags:

- `--dry-run` prints the plan (which pending migrations would run, and where the run would pause for an `ai-prompt` entry) and writes nothing: no commits, no file changes, no agent launch. It takes no value: any unrecognised argument (`--dryrun`, `--dry-run=true`, `-n`, ...) is an error, so a typo never turns into a real run.
- `--agent=<claude-code|codex|opencode|copilot|false>` hands an `ai-prompt` migration to a coding agent installed on your machine instead of just printing the instructions. Without the flag, an interactive terminal is offered the installed agents to pick from (or "No, print the instructions"); `--agent=false` always prints. The agent never commits: after it exits cleanly with changes, `create-icore` shows `git status --short` and `git diff HEAD --stat`, asks you to confirm, and commits `migrate: <id>` itself. If the agent commits on its own, switches branch, exits non-zero, changes nothing, or the commit fails (e.g. a failing hook), the run pauses and prints the next step: the commit subject must be exactly `migrate: <id>` (for a kept agent commit, `git commit --amend -m "migrate: <id>"` or an empty marker `git commit --allow-empty -m "migrate: <id>"`), and to discard edits remember that `git restore .` leaves new untracked files (delete them, or `git clean -fd`). `--agent=<id>` without an interactive terminal, on Windows, or for an agent that is not installed is an error, reported before any migration runs. The command-line forms used for `codex` and `copilot` follow Nx's own agent integration source; they were not checked against those CLIs' `--help`.

There is no separate resume flag needed (`--continue` is accepted for familiarity but does nothing extra); running the exact same command again always picks up where you left off.

## Checking project health

```bash
cd my-existing-project
npx @idevconn/create-icore doctor
```

`doctor` is a read-only health report: it changes nothing, makes no provider calls, and never prints secrets (the Redis check names the host and port it tried). Run it from the project root. It checks:

When a chosen provider needs credentials from a dashboard (Supabase, Firebase, Cloudinary, R2, D1), the scaffold also writes `docs/SETUP.md`: per `.env` file, each unfilled key and where to find it (a monolith lists only `apps/monolith/.env`). `doctor` prints the same location next to every key it reports as empty or a placeholder, for the providers the project chose.

- Node.js version (22 or newer, and the `.nvmrc` major)
- `blueprint.json` is present and readable
- dependencies (`node_modules` present)
- the package manager is on `PATH`
- `.env` files: a missing `.env` is an error, except for a service that reads the root `.env` instead (`apps/microservices/jobs`, which gets no `.env` of its own), reported as `OK`. Keys the scaffold removed for features you did not choose are skipped. Empty or placeholder keys are summarised in one warning per `.env` file (key names only, the first five and then `and N more`), so provider-specific placeholders the scaffold leaves (for example the Firebase ones in a Supabase project's auth `.env`) are still listed
- `AUTH_TCP_SECRET` is set and matches in the gateway and the auth service (in a monolith project: set in `apps/monolith/.env`)
- the project's ports are free (skipped when the `.env` files name no port; a monolith project checks `API_PORT` from `apps/monolith/.env` and not the hosted services' ports)
- monolith projects only: a key whose value differs between `apps/monolith/.env` and a hosted service's own `.env` (auth, upload, notes) gets a warning naming the key and both files (never the values), because the service reads its own `.env` once split out
- Redis is reachable (when the project needs it)
- the generator version: pending migrations, and whether a newer `create-icore` is published

Each finding is `OK`, `WARN` or `ERROR`, and the report ends with `N errors, M warnings`. A project outside git or with a malformed `generatorVersion` gets a warning from the generator check, not an error. The exit code is 1 when any finding is an error, 0 otherwise (warnings do not fail).

## Running unit tests

Run `nx test create-icore` to execute the unit tests via [Vitest](https://vitest.dev/).
