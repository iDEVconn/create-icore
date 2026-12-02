# `--architecture=monolith`: one Node process for the gateway and its microservices

Design: [`docs/superpowers/specs/2026-12-02-monolith-architecture-design.md`](../superpowers/specs/2026-12-02-monolith-architecture-design.md).

## What it is

`create-icore --architecture=monolith` (default `microservices`) scaffolds the same project as
before **plus** `apps/monolith`: one Node process that hosts the gateway (`apps/api`) and the
`auth`, `upload` and `notes` microservices (only the ones the chosen features generate) over the
in-process `local` transport. `yarn dev` starts that one process (and the client), on the gateway
port (3001), instead of up to seven.

Everything the microservices architecture generates is still there (`apps/api`,
`apps/microservices/*`, their `.env.example` files, compose services). Splitting a service out
is intended to need no code change (not boot-verified).

The option only affects scaffolding. There is no `migrate` entry for existing projects.
`--host=cloudflare` is untouched (the Worker is already one process).

## How to run

```bash
yarn dev            # monolith + client (+ payment / jobs / ai-orchestrator when chosen)
yarn dev:services   # the pre-monolith layout: gateway + each microservice as its own process
```

Run both from the project root: the monolith reads `apps/monolith/.env` relative to the working
directory (`process.cwd()`), so another cwd silently skips it.

### What runs in-process and what does not

| In the monolith process                      | Separate processes (unchanged)                   |
| -------------------------------------------- | ------------------------------------------------ |
| gateway (`apps/api`)                         | `payment` (`--payment=paypal`)                   |
| `auth` (when auth is on)                     | `jobs` (`--jobs=bullmq`)                         |
| `upload` (when an upload provider is chosen) | `ai-orchestrator` (`--ai=llm-router`)            |
| `notes` (when `--example=notes`)             | the client (Vite dev server, or nginx in Docker) |

`payment`, `jobs` and `ai-orchestrator` keep using the project's `--transport` (`tcp` by default);
the gateway resolves the transport per prefix, so `local` clients for the hosted three and `tcp` or
broker clients for these three run side by side. The three hosted services use `local` regardless
of `--transport`. The stored transport is what the services use after a split, so it is not
ignored: it describes the boundary a split would cross.

`local` is set in code (`apps/monolith/src/start.ts` sets `AUTH_TRANSPORT`, `UPLOAD_TRANSPORT` and
`NOTES_TRANSPORT` to `local` before creating the modules). No env file says `local`, so splitting
is intended to need no env edit (not boot-verified, see below).

## Env model

One file, `apps/monolith/.env` (and its `.env.example`), generated from the gateway's generated
`apps/api/.env` plus each hosted service's generated `apps/microservices/<name>/.env` (minus the
hosted services' transport keys), with shared keys once. It is loaded first and never overrides a
variable that is already set. Each hosted module's own `ConfigModule` still reads its own
`apps/microservices/<name>/.env` afterwards, and the first value for a key wins.

Consequences:

- A key that differs between services collapses to one value in the monolith. `MONGODB_URI` is the
  case to watch: split projects can give `auth`, `upload` and `notes` different database names;
  in the monolith the first file wins, so all three use one. After a split each service reads its
  own `.env` again, which can silently change the database it talks to.
- `create-icore doctor` warns when a shared key differs between `apps/monolith/.env` and a
  microservice `.env`, for exactly that reason. Resolve the warning before splitting.
- `doctor` checks the monolith port, does not probe the in-process services' ports, and checks
  `AUTH_TCP_SECRET` in `apps/monolith/.env`.

## Secret rules

Request signing does not change. The gateway still signs, the auth service's `HmacAuthGuard` still
verifies on `local`, and `assertAuthTcpSecret` stays in the shared gateway setup, so the monolith
behaves like the split project and splitting cannot weaken it.

- Outside production an empty `AUTH_TCP_SECRET` is one warning and unsigned traffic is allowed:
  nothing to configure to try it.
- With `NODE_ENV=production` one value in `apps/monolith/.env` is required; the process refuses to
  start without it.
- Some hint texts come from messages shared with the split layout and may still name
  `apps/api/.env` or `apps/microservices/auth/.env` (the `AUTH_TCP_SECRET` comment, the `HmacAuthGuard`
  warning, the `CLIENT_ORIGIN` note in the email-confirmation notice). In a monolith the file is
  `apps/monolith/.env`.

## Splitting a service out

**Not boot-verified.** Only the existence of the `dev:services` script is tested; the split
topology was never booted. It is intended to need no code edit.

1. Stop the monolith.
2. Run `yarn dev:services`: the gateway and each microservice are meant to run on their own, read
   their own `.env` and use the project's `--transport` (defaults per service are in each
   `.env.example`).
3. Copy the shared values you changed in `apps/monolith/.env` into the services' `.env` files
   first (`doctor` lists the differing shared keys).

Keeping the monolith while moving only ONE service out is **unsupported and untested** in this
version: `apps/monolith/src/start.ts` forces `local` for every hosted prefix, so an env edit is
overridden. It would need a code change in `apps/monolith` (drop the module from `hosted-apps.ts`
and stop forcing `local` for that prefix).

### Docker Compose (untested)

The generated compose has the service `monolith` (no profile, plus Redis/Postgres as the project
needs them). The separate `gateway`, `auth` and `upload` services sit behind the profile
`services`. `notes` has no compose service at all (neither layout runs it as its own container).
`payment`, `jobs` and `ai` are not hosted by the monolith: they keep their own services, without
a profile.

Because the monolith forces `local` in code, a separate `auth` container started next to it would
sit unused. To run the split topology in compose, do NOT start `monolith`: start the services by
name, for example `docker compose --profile services up gateway auth upload` (name `upload` only
if the project has it; also name `payment`, `jobs`, `ai` and `redis` when the project has them,
since a named `up` starts only the services it lists and their dependencies). `docker compose --profile services up` on its own also starts `monolith` (it has no
profile), and it collides with `gateway` on port 3001. Neither form was run.

## Option conflicts

Each of these prints a warning and asks for confirmation. Without a terminal confirmation is
impossible, so there it is an error that names `--yes`; with `--yes` the warning prints and the run
continues.

1. `--host=cloudflare` with `--architecture=monolith`: ignored, stored as `microservices` (no
   `apps/monolith`; the Worker is already one process).
2. `--architecture=monolith` with `auth=none`, `upload=none` (so no notes example either): nothing
   to host in-process, stored as `microservices`.
3. `--architecture=monolith` with a broker `--transport` (`redis`, `nats`, `mqtt`, `rmq`, `kafka`)
   while none of `payment`, `jobs`, `ai` is chosen: the transport crosses no boundary until a
   split. The value is kept for the split.

`--transport=local` stays Cloudflare-only: passing it with `--host=node` is still an error.

## Known limits

- **Not live-tested on a Docker build.** `Dockerfile.monolith` and the compose layout were
  generated and unit-tested but `docker build` was not run (the daemon was unavailable while this
  was written).
- **Hot reload is not verified.** Whether `yarn dev` rebuilds and restarts the monolith when a file
  in `apps/microservices/auth/src` changes has to be checked by hand (see
  [`scaffold-smoke-tests.md`](./scaffold-smoke-tests.md#monolith-legs)).
- **The split topology is not boot-verified** (`yarn dev:services`, compose profile `services`),
  and a one-service partial split is unsupported.
- **cwd must be the project root.** The env paths are `process.cwd()`-relative.
- Not live-tested on real provider credentials: the smoke runs on the in-memory fakes, like every
  other leg.

## CI

Layer A (`pipeline.yml`) typechecks a monolith combo on every affected PR; the nightly matrix has
one leg (`monolith-supabase-memory-shadcn`) that boots `monolith` and runs the login probe. See
[`support-tiers.md`](./support-tiers.md) and [`scaffold-smoke-tests.md`](./scaffold-smoke-tests.md).
