# iCore

> Bootstrap scaffold for Nx + NestJS + React projects with swappable auth, storage, db, payment, jobs and AI providers, on Node or Cloudflare Workers.

iCore is the monorepo that powers [`@idevconn/create-icore`](https://www.npmjs.com/package/@idevconn/create-icore) — the CLI that scaffolds new full-stack projects in seconds. One command, your choice of providers, and a runnable monorepo on the other end.

## Quick start (consumers)

New here? [`docs/QUICKSTART.md`](./docs/QUICKSTART.md) gets a running app in five minutes with no external account (`--local`). The rest of this section is the full reference.

Pick whichever package manager you already have. All three resolve to the same `@idevconn/create-icore` binary.

```bash
# npm
npm init @idevconn/icore@latest my-saas -- --auth=supabase --db=supabase --upload=supabase --ui=shadcn

# yarn (4+)
yarn create @idevconn/icore@latest my-saas --auth=supabase --db=supabase --upload=supabase --ui=shadcn

# pnpm
pnpm create @idevconn/icore my-saas --auth=supabase --db=supabase --upload=supabase --ui=shadcn

```

More combos:

```bash
# Mix-and-match: Firebase auth + Supabase Postgres + Cloudinary uploads
npm init @idevconn/icore my-saas -- --auth=firebase --db=supabase --upload=cloudinary --ui=shadcn

# Full stack with payments + jobs (BullMQ requires Redis)
yarn create @idevconn/icore my-saas \
  --auth=supabase --db=supabase --upload=supabase \
  --payment=paypal --jobs=bullmq \
  --ui=antd --transport=redis

# Material UI + Firebase, nothing fancy
pnpm create @idevconn/icore my-saas --auth=firebase --db=firebase --upload=cloudinary --ui=mui

# Skip all add-ons, just gateway + auth + shadcn
npm init @idevconn/icore my-app -- --auth=supabase --db=supabase --upload=none

# Fully non-interactive (CI, scripts, agents): --yes takes the default for anything not given
npm init @idevconn/icore my-app -- --yes --ui=antd --no-install

# No login at all: a simple SPA
npm init @idevconn/icore spa-app -- --auth=none --upload=none

# GraphQL API, or one Cloudflare Worker instead of Node processes
npm init @idevconn/icore my-app -- --auth=supabase --db=supabase --upload=supabase --api=graphql
npm init @idevconn/icore my-app -- --host=cloudflare --auth=supabase --db=d1 --upload=r2
```

Without a terminal the CLI never prompts: every choice must be a flag (or use `--yes`), otherwise it exits 1 and lists the missing flags.

The CLI prompts (interactive) or accepts flags (non-interactive) for:

| Dimension         | Choices                                                                                                                                                                                                                                                                                                   |
| ----------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Host**          | Node processes (default), or one Cloudflare Worker (`--host=cloudflare`: D1 + R2, Supabase for auth only)                                                                                                                                                                                                 |
| **Architecture**  | Microservices (default), or `--architecture=monolith`: the gateway with auth, upload and notes in one Node process (`yarn dev` starts one service), same code; the split layout (`yarn dev:services`) is intended to need no code change (not boot-verified), moving one service out alone is unsupported |
| **Auth**          | Supabase, Firebase, MongoDB, PostgreSQL, or `none` (no login). Supabase and Firebase support password + magic-link + OAuth (Google/GitHub) and forgot-password                                                                                                                                            |
| **Database**      | Supabase Postgres, Firestore, MongoDB, Postgres, SQLite, Cloudflare D1 or `none` — independent of `--auth`                                                                                                                                                                                                |
| **File upload**   | Supabase Storage, Firebase Cloud Storage, Cloudinary, MinIO, Cloudflare R2, MongoDB GridFS, `none`                                                                                                                                                                                                        |
| **Payment**       | PayPal via `@idevconn/payment`, or `none` (opt-in)                                                                                                                                                                                                                                                        |
| **Jobs**          | BullMQ + bull-board admin UI, or `none` (opt-in, requires Redis)                                                                                                                                                                                                                                          |
| **AI**            | `@idevconn/llm-router` orchestrator (Gemini / Claude / OpenAI, optional RAG, usage tracking), or `none`                                                                                                                                                                                                   |
| **API style**     | REST (default), GraphQL, or both (`--api`)                                                                                                                                                                                                                                                                |
| **UI library**    | shadcn/Tailwind, Ant Design, MUI, or `none` (API only)                                                                                                                                                                                                                                                    |
| **Transport**     | TCP (default), Redis, NATS, MQTT, RabbitMQ, Kafka                                                                                                                                                                                                                                                         |
| **Sessions**      | Redis (default) or in-memory (`--session=memory`, no Redis service)                                                                                                                                                                                                                                       |
| **Microservices** | Add NestJS services via `yarn nx g @icore/workspace-plugin:microservice <name>` or Python services via `yarn nx g @icore/workspace-plugin:python-service <name>` (see [NestJS guide](./docs/articles/microservice-plugin.md) / [Python guide](./docs/articles/python-microservice-plugin.md))             |

Every option, which combinations are legal and what ends up on disk: [`docs/runbooks/create-icore-blueprint-options.md`](./docs/runbooks/create-icore-blueprint-options.md).
What CI actually proves for each option (booted, typechecked or unit-tested only): [`docs/runbooks/support-tiers.md`](./docs/runbooks/support-tiers.md).

After scaffolding:

```bash
cd my-saas
yarn dev          # gateway + auth MS + upload MS (+ payment/notes/jobs if opted in) + client
# → http://localhost:4200  (Vite client)
# → http://localhost:3001/api/docs  (Swagger UI)
# → http://localhost:3001/api/admin/queues  (bull-board, when --jobs=bullmq)
```

Or run the whole backend stack in docker via `docker compose up` (see [`docs/runbooks/local-docker.md`](./docs/runbooks/local-docker.md)).

Full CLI docs: [`tools/create-icore/README.md`](./tools/create-icore/README.md).

### Upgrading an existing project

Projects scaffolded by an older version can absorb generator and template fixes without regenerating:

```bash
cd my-existing-project
npx @idevconn/create-icore migrate --to=latest   # needs a clean git working tree
```

See [Migrating an existing project](./tools/create-icore/README.md#migrating-an-existing-project) and [`docs/runbooks/authoring-a-migration.md`](./docs/runbooks/authoring-a-migration.md).

## Adding Microservices

You can scaffold and wire new decoupled microservices in either TypeScript (NestJS) or Python at any time using the workspace generator plugin (`@icore/workspace-plugin`).

### NestJS Microservices

```bash
yarn nx g @icore/workspace-plugin:microservice billing
```

This automates creating the microservice (`apps/microservices/billing`), its client library (`libs/billing-client`), and the gateway REST proxy (`apps/api/src/app/billing`), wiring everything together via TypeScript AST manipulation.

#### Arguments & Options

- `<name>` — Name of the microservice (e.g. `billing`, `notifications`).
- `--transport` — Transport protocol (`tcp`, `redis`, `nats`, `mqtt`, `rmq`, `kafka`). Default: auto-detected.
- `--port` — TCP port (auto-increments to next free port, e.g. `4006+`).
- `--inspectPort` — Node debugger port (auto-increments, e.g. `9235+`).
- `--withDb` — Pre-wires `DBStrategy` into the microservice.
- `--withDocker` — Scaffolds `Dockerfile.ms-<name>` for production builds.
- `--skipBff` — Skips client lib & gateway wiring (for standalone worker services).
- `--tags` — Comma-separated Nx boundary tags.

👉 **[Read the full NestJS Microservice Plugin Guide](./docs/articles/microservice-plugin.md)** for architecture details, RPC tutorials, DB usage, and pub/sub events.

### Python Microservices (FastAPI / gRPC via uv)

Scaffold a high-performance Python microservice managed by [Astral `uv`](https://github.com/astral-sh/uv), auto-registered in the root `uv` workspace, and pre-wired with a typed NestJS client:

```bash
# FastAPI microservice with OpenAPI & Axios BFF client (default)
yarn nx g @icore/workspace-plugin:python-service ml-inference

# gRPC microservice with .proto contract & NestJS ClientGrpc
yarn nx g @icore/workspace-plugin:python-service embeddings --framework=grpc
```

#### Arguments & Options

- `<name>` — Name of the microservice (e.g. `ml-inference`, `embeddings`).
- `--framework` — Framework: `fastapi` (default) or `grpc`.
- `--port` — Service port (auto-increments to next free port, e.g. `4006+`).
- `--uvWorkspace` — Auto-registers in root `pyproject.toml` `[tool.uv.workspace]` (default: `true`).
- `--skipBff` — Skips `@icore/<name>-client` and gateway AST wiring (for standalone workers).
- `--tags` — Comma-separated Nx boundary tags (e.g. `--tags=tier:ai,team:data`).

#### Standard Python Tasks

```bash
yarn nx serve <name>       # Run dev server with reload
yarn nx test <name>        # Run pytest
yarn nx lint <name>        # Run Ruff linter
yarn nx format <name>      # Auto-format with Ruff
yarn nx typecheck <name>   # Strict type check with Mypy
```

👉 **[Read the full Python Microservice Plugin Guide](./docs/articles/python-microservice-plugin.md)** for complete architecture, Protobuf compilation, Docker builds, and custom endpoint tutorials.

## What's inside the scaffold

| Layer         | Stack                                                                                                                              |
| ------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| Monorepo      | Nx 24 + yarn 4 (npm and pnpm supported), Node 24, TypeScript 6                                                                     |
| Gateway       | NestJS 12 + Swagger + Throttler + CASL guards; BFF session auth (httpOnly cookie + CSRF); optional GraphQL (`--api`)               |
| Auth MS       | Supabase, Firebase, MongoDB or PostgreSQL via `AuthStrategy` (password, magic-link, OAuth, forgot-password) + `ADMINS_LIST`        |
| Upload MS     | Supabase / Firebase / Cloudinary / MinIO / R2 / GridFS via `StorageStrategy` (or opt-out)                                          |
| Notes sample  | Owner-scoped CRUD via `DBStrategy` + gateway + UI (demo of the full stack, optional)                                               |
| Payment MS    | `@idevconn/payment` registry (PayPal default), opt-in via `--payment=paypal`                                                       |
| Jobs MS       | BullMQ workers + bull-board admin UI, opt-in via `--jobs=bullmq`                                                                   |
| AI MS         | `@idevconn/llm-router` orchestration, optional RAG (pgvector) and usage tracking, opt-in via `--ai=llm-router`                     |
| Cloudflare    | `apps/worker`: one Worker hosting the gateway and microservices in-process, Durable Object sessions, D1 + R2 (`--host=cloudflare`) |
| Transports    | TCP / Redis / NATS / MQTT / RabbitMQ / Kafka, same env contract across all microservices                                           |
| Client        | Vite 8 + React 19 + shadcn/Tailwind 4, Ant Design 6 or MUI 9 + TanStack Router + Query + Zustand                                   |
| i18n          | i18next + react-i18next (en / ru / he with RTL)                                                                                    |
| Form blocking | `@idevconn/use-draft`: global dirty-state with router + browser-close blocking                                                     |
| Tests         | Vitest 5 unit + contract tests per strategy + Playwright smoke                                                                     |
| Microservices | Local generator (`@icore/workspace-plugin`) for scaffolding and wiring new NestJS or Python services                               |
| Docker        | `Dockerfile.*` per service + `docker-compose.yml` (gateway, microservices, optional Redis)                                         |
| Publish       | changesets + OIDC trusted publishing + npm provenance                                                                              |
| CI            | nx affected lint/test/build, scaffold smoke matrix, docker build matrix (main only), weekly security audit, auto sync-main-to-dev  |

## Layout

```
icore/
├── apps/
│   ├── api/                                       # NestJS gateway (REST, optional GraphQL)
│   ├── worker/                                    # Cloudflare Workers host (--host=cloudflare)
│   ├── microservices/
│   │   ├── auth/                                  # @MessagePattern: verify/login/signup/refresh/magicLink/oauth/profile
│   │   ├── upload/                                # @MessagePattern: storage.upload/remove/signedUrl/list
│   │   ├── payment/                               # @MessagePattern: payment.createOrder/captureOrder (opt-in)
│   │   ├── notes/                                 # @MessagePattern: notes.list/get/create/update/delete (sample)
│   │   ├── jobs/                                  # BullMQ Workers (opt-in)
│   │   └── ai-orchestrator/                       # LLM routing, RAG, usage tracking (opt-in)
│   └── templates/{client-shadcn,client-antd,client-mui}/  # Vite + 3 UI variants
├── libs/
│   ├── shared/                                    # contracts, CASL, transport, session stores, in-memory fakes
│   ├── auth-strategies/{supabase,firebase,mongodb,postgres}/
│   ├── storage-strategies/{supabase,firebase,cloudinary,minio,r2,mongodb}/
│   ├── db-strategies/{supabase,firebase,mongodb,postgres,sqlite,d1}/
│   ├── auth-client/ upload-client/ payment-client/ notes-client/ jobs-client/ ai-client/   # gateway → MS clients
│   ├── firebase-admin/                            # shared firebase-admin init
│   ├── vite-plugins/                              # shared Vite config helpers
│   └── template-shared/                           # library-agnostic React foundation
├── Dockerfile.*
├── docker-compose.yml
├── docs/                                          # architecture, runbooks, specs and plans
└── tools/
    ├── create-icore/                              # the published CLI (+ `migrate`)
    └── workspace-plugin/                          # custom generator plugin (@icore/workspace-plugin)
```

## Contributing

1. Default working branch is `dev`. `main` is the deploy / publish target — promoted manually.
2. Feature branches cut from `dev`. PRs target `dev`.
3. Every push runs the nx-affected matrix in `.github/workflows/pipeline.yml`.
4. Changesets drive the npm release flow — add a `.changeset/*.md` for any consumer-facing change to `@idevconn/create-icore`.
5. Internal `@icore/*` libs are ignored by changesets (never published).

Security reports: see [`SECURITY.md`](./SECURITY.md). Full agent + contributor rules: [`AGENTS.md`](./AGENTS.md). Architecture overview: [`docs/architecture.md`](./docs/architecture.md). Spec + plans: [`docs/superpowers/`](./docs/superpowers/).

## License

Apache-2.0 — see [`LICENSE`](./LICENSE).
