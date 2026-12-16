# `--architecture=monolith`: one Node process for the gateway and its microservices — design

Status: draft for approval. Source: independent review of a fresh scaffold, item 9 ("microservices by default for
everyone: login and file upload start a gateway plus auth, upload and notes services. You already have an in-process
`local` transport for Cloudflare. Bring it to Node as `--architecture=monolith` and keep microservices as an option.
This is the biggest improvement to the entry barrier"). Decisions below were made with the owner in a brainstorming
session on 2026-12-02; calls I made without a decision from the owner are marked **(my call)**.

## Intent and why

A fresh scaffold on `--host=node` starts up to seven processes (gateway, auth, upload, notes, and with opt-ins
payment, jobs, ai-orchestrator), each with its own port, its own `.env`, a `*_TRANSPORT` variable and a shared
`AUTH_TCP_SECRET`. For "login plus files" that is the largest obstacle for a newcomer. The same project must still be
able to grow into separate services without a rewrite.

The code already allows both: every microservice module is transport-agnostic, and `<PREFIX>_TRANSPORT=local`
(`libs/shared/src/local-transport.ts`) makes the gateway call a microservice's `@MessagePattern` handlers inside the
same process. `apps/worker` already hosts the gateway modules plus the auth, upload and notes microservice modules in
one isolate this way (`apps/worker/src/hosted-apps.ts`, `bootstrap.ts`), but only for Cloudflare.

## Goals

- `create-icore --architecture=monolith` scaffolds a project whose `yarn dev` starts **one** Node process (gateway +
  `auth`, `upload`, `notes` hosted in-process on `local`), one port, and in development no inter-service secret to configure (see Secret).
- Both scenarios work from the same code: a newcomer runs one process; a project that outgrows it flips
  `<PREFIX>_TRANSPORT` back to `tcp` (or a broker) and runs the microservices it already has as separate processes.
- The default stays microservices **(my call)**: the new behaviour ships behind the flag first.

## Non-goals

- Hosting `payment`, `jobs` and `ai-orchestrator` in the monolith (owner decision: they stay separate processes in
  this version). They keep using the project's `--transport`.
- Changing what `--host=cloudflare` does, or refactoring `apps/worker` into a shared host core (not live-tested on
  Cloudflare, so too risky to touch for this).
- Migrating existing projects: `--architecture` only affects scaffolding. No `migrate` entry.
- Changing the default architecture.

## Anti-goals (a failure even if it technically works)

- A second copy of the gateway setup that drifts from `apps/api` (CORS, Swagger gating, `trust proxy`, cookie parser,
  banner, the `AUTH_TCP_SECRET` fail-fast).
- A monolith project in which splitting a service out needs code changes, not just env and a process.
- A monolith that silently ignores a flag the user typed.

## Approaches considered

- **A. New `apps/monolith` Node host (chosen by the owner).** A thin host modelled on `apps/worker`: starts the
  microservices on `local`, then the gateway. Gateway setup is extracted from `apps/api/src/main.ts` into one shared
  function used by both entry points. Trade-off: one more Nx project and build target; the cleanest boundary, no mode
  branching in `apps/api`.
- B. `ARCHITECTURE=monolith` switch inside `apps/api`: no new app, but `apps/api` imports other apps' sources even in
  microservice mode and `main.ts` branches. Rejected.
- C. Extract a shared host core from `apps/worker` and use it for both. Cleanest, but rewrites an untested-on-Cloudflare
  host. Rejected for this version.

## Design

### Generated project

`--architecture=monolith` generates everything the microservices architecture does (`apps/api`, `apps/microservices/*`,
their `.env.example` files, compose services) **plus** `apps/monolith`. Owner decision: "noisy but flexible".
Which services exist still follows the feature flags (`auth`, `upload`, `notes`), as in `wire-host.ts`.

- `apps/monolith/src/hosted-apps.ts`: the only file that imports other apps' sources; lists `GATEWAY_FEATURE_MODULES`
  and `MICROSERVICES` (`{ prefix, module }`) for the chosen features. Generated like
  `renderHostedApps` in `wire-host.ts`; the Worker variant stays as it is.
- `apps/monolith/src/main.ts`: for each entry of `MICROSERVICES` start `NestFactory.createMicroservice` with
  `buildTransportMS(prefix)` and `<PREFIX>_TRANSPORT=local`, then the gateway `AppModule` on the gateway port.
- Gateway configuration (global prefix, `trust proxy`, cookie parser, CORS, Swagger gating, banner,
  `assertAuthTcpSecret`) moves from `apps/api/src/main.ts` into a function in a shared place, called by `apps/api`
  and `apps/monolith`. `apps/api` behaviour must not change (existing tests and the microservices smoke prove it).
- Process layout: `yarn dev` runs the monolith (+ client). The microservice and gateway serve targets stay and are
  reachable as `yarn dev:services` **(my call on the name)**, so splitting needs no new tooling.

### Out-of-process services and transports

**Where `local` comes from. (my call)** `apps/monolith/src/main.ts` sets `process.env[<PREFIX>_TRANSPORT] = 'local'` in
code for every hosted prefix before creating the modules. No env file says `local`, so `apps/api` and the
microservices' `.env` / `.env.example` / compose keep the real transport and splitting needs no env edit at all: stop
`apps/monolith`, run `apps/api` plus the microservices. The gateway keeps resolving transport per prefix
(`buildTransport(prefix)`), so a monolith project may hold `local` clients for the hosted three and `tcp` or broker
clients for `payment`, `jobs`, `ai` side by side (a test must pin this mixed case).

`payment`, `jobs` and `ai-orchestrator` run as separate processes in a monolith project and use `--transport`
(`tcp` by default) as today. The in-process three use `local` regardless of `--transport`. The stored transport is
what the stubs use after a split, so `--transport` is not ignored; it describes the boundary a split would cross.

### Secret (my call)

Nothing about request signing changes: the gateway still signs and `HmacAuthGuard` still verifies on `local`
(the Worker already relies on this), and `assertAuthTcpSecret` stays in the shared gateway setup, so the monolith
behaves exactly like the split project and splitting cannot weaken it. Outside production an empty
`AUTH_TCP_SECRET` is one warning and unsigned traffic is allowed (nothing to configure to try it); with
`NODE_ENV=production` one value in `apps/monolith/.env` is required, as today. The microservice side stays safe
because the guard's backstop is untouched.

### Microservice bootstrap (my call)

The monolith calls `NestFactory.createMicroservice` with each service's own `AppModule`, so guards declared as
`APP_GUARD` in the module (HMAC) still run. Anything a microservice `main.ts` does beyond `createMicroservice`
(secret assertion, `bootstrapMicroservice` retry policy) is either extracted next to the gateway setup and called by
both or deliberately not needed in-process, and the plan lists which. Gateway setup lives in `libs/shared` beside
`bootstrap.ts`; a new lib (made with the Nx generator) only if it needs a dependency `libs/shared` lacks.

### Env

Each microservice loads its own `apps/microservices/<name>/.env` and falls back to the root `.env`; Nest's
`ConfigModule` also writes loaded values into `process.env` without overriding existing ones. Hosting three of them in
one process means shared keys (for example `SUPABASE_URL`) resolve first-wins across files. **(my call)** the monolith
reads one `apps/monolith/.env` (generated from the union of the hosted services' `.env.example` files, shared keys
once), and `create-icore doctor` warns when a shared key differs between `apps/monolith/.env` and a microservice
`.env`, because that is exactly what would surprise someone after a split.

### Option conflicts

Warn, ask for confirmation and ignore the option; without a terminal the confirmation is impossible, so there it is an
error that names `--yes`, and with `--yes` the warning prints and the run continues (the rule already used for
missing flags). The conflicts that exist after this design:

- `--host=cloudflare` with `--architecture=monolith`: the Worker is already one process. The architecture value is
  ignored and stored as `microservices` (no `apps/monolith` is generated on Cloudflare). **(my call)**
- `--architecture=monolith` with `--transport` set to a broker while none of `payment`, `jobs`, `ai` is chosen: the
  transport then crosses no boundary until a split. The value is kept (the stubs use it) and the warning says so.
  **(my call: this is a warning and confirmation, not an ignore, because the value is still used after a split.)**

`--transport=local` stays Cloudflare-only: explicitly passing it on `--host=node` is still an error.

### Docker compose (owner decision)

The generated compose runs only the monolith by default, plus Redis/Postgres as the project needs them. The separate
microservice services are defined behind a compose profile `services`, so someone who splits a service enables the
profile instead of editing the file. The microservices architecture's compose is unchanged.

### CLI, wizard, config

- New axis `architecture` (`microservices` default | `monolith`): flag `--architecture`, wizard question (asked only on
  `--host=node`), `create-icore.config` key, blueprint field, golden fixtures, README option table,
  `create-icore-blueprint-options.md`.
- `doctor`: knows the monolith layout (port check for the monolith port, env consistency check above, no probe for
  in-process services' ports).
- Docs: a runbook `docs/runbooks/monolith-architecture.md` (how to run, how to split a service, what is and is not
  hosted), `AGENTS.md` bullet, `support-tiers.md` row.

### Verification

- Unit tests for the generator pieces (option conflicts, `hosted-apps` rendering per feature set, wizard/flag parsing,
  config round trip), golden file lists for at least two feature sets.
- Scaffold smoke: monolith combos in Layer A (typecheck) and at least one in the nightly matrix with the first-user
  login probe against the single gateway port. A monolith leg boots one service, not three.
- A hosted-process test (no network): the monolith host starts the gateway and the three microservices on `local` and
  answers `POST /api/auth/login` with 401 `invalid_credentials` on the in-memory fake.

## Left to the builder

File and function names beyond those above, the exact shared place for the gateway-setup function, the exact `.env`
generation, the port number of the monolith (default is the gateway's `3001` unless a collision forces otherwise),
Dockerfile for the monolith, how `nx serve` watches the sibling apps' sources (smoke must show `yarn dev` reloading a
hosted service), and the wizard wording.
