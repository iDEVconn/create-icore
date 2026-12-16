# Task 6 report: compose profile and `Dockerfile.monolith`

Status: DONE_WITH_CONCERNS (Docker daemon not running, so `docker build` was not executed)

## Implemented

- `rewriteComposeArchitecture(targetDir, opts)` in `tools/create-icore/src/lib/scaffold-env.ts`.
  It does nothing unless the project is a monolith on the Node host (the existing `isMonolith`
  helper) or when there is no `docker-compose.yml` (cloudflare). It is called in `scaffold.ts`
  right after `rewriteComposeTransport` and `rewriteComposeSession`, which already run after
  every strip pass. Like its siblings, it works on the text with line regexes. Output:
  - `profiles: [services]` goes on `gateway` and on the hosted services `auth` and `upload`, plus
    `notes` if that service ever appears in compose. Today compose has no `notes` service, so
    nothing matches for it.
  - A new `monolith` service goes at the end of `services:`, with a 3-line comment above it. It
    uses build `Dockerfile.monolith`, `env_file: .env.docker` and `ports: ['3001:3001']`, and has
    `networks` and `restart` like the other services. It has no `profiles`.
  - The monolith's `environment` is the gateway block's environment with every
    `AUTH_*`/`UPLOAD_*`/`NOTES_*` line removed. The `# AUTH_NATS_*`-style broker hint comments are
    removed too. It also gets the non-transport env of the hosted services' own compose blocks,
    which today means the in-network `MINIO_ENDPOINT: minio` / `MINIO_PORT: 9000` from `upload`.
    Without those, `--upload=minio` would break, because the monolith now runs upload's code.
  - The monolith's `depends_on` is the gateway's `depends_on` minus auth, upload and notes. Redis
    stays only while the monolith's env still points at `redis://redis` (`SESSION_REDIS_URL`, or
    `JOBS_REDIS_URL` for the bull-board inside the gateway). If nothing is left, no `depends_on:`
    key is written.
- `Dockerfile.monolith` at the repo root. It has the same stages as `Dockerfile.gateway` and
  builds with `yarn nx build monolith`. The runtime stage uses `WORKDIR /app` (the project root),
  copies `dist/apps/monolith`, `node_modules` and `package.json`, sets `NODE_ENV=production` and
  `API_PORT=3001`, and runs `node dist/apps/monolith/main.js`. `start.ts` therefore resolves
  `apps/monolith/.env` against the root; the file is absent in the image and compose supplies
  the env.
- Exclusion: `Dockerfile.monolith` was added to `MANIFEST.host.monolith.libDirs`, the same way
  `Dockerfile.ms-payment` belongs to the payment unit. When that unit is inactive (a default
  scaffold, or cloudflare), the file is excluded. `snapshot-templates.mjs` also lists it among the
  root files it copies; without that it never reached `templates/`.
- CI: `.github/workflows/pipeline.yml` detect-affected mapping gained `'monolith': 'monolith'`.
  The `docker-build` matrix builds `Dockerfile.${image}`, so the monolith image is built when the
  `monolith` project is affected, the same way as `gateway`. `manual-deploy.yml` does not exist in
  this repo (`.github/workflows` has pipeline, release, scaffold-smoke-matrix, security-audit and
  sync-main-to-dev), so it had no pair to update. No action pins changed.

## Profile ruling and why

`profiles: [services]` goes ONLY on the gateway and on the services the monolith hosts
(auth/upload/notes). payment, jobs and ai get no profile. Even in a monolith they are separate
processes that the monolith reaches over `--transport`. Hiding them would make a plain
`docker compose up` start a monolith whose chosen features cannot be reached. The test names say
this ("keeps payment, jobs and ai out of the profile: they stay separate processes the monolith
calls"). The monolith also depends on them (`service_started`), exactly as the gateway does.

## Redis rule (deviation from the literal brief, stated)

The brief says the monolith depends on redis only for the session store. I used "while its env
points at Redis" instead, because the gateway inside the monolith also reads `JOBS_REDIS_URL`
(bull-board) when `--jobs=bullmq`. Under the literal rule, `--session=memory --jobs=bullmq` would
start the monolith without waiting for Redis. Both rules give the same result for the tested case
(`--session=memory`, no jobs, tcp: no redis dependency) and for the default (session on redis).

## TDD evidence

- RED (`scratchpad/red.txt`): 7 failed, 1 passed. Every monolith assertion failed (no `monolith`
  service, no profiles, `rewriteComposeArchitecture is not a function`). Only "default scaffold
  ships no monolith/profiles/Dockerfile.monolith" passed, as expected.
- After the first implementation, 1 failed ("Dockerfile.monolith exists"): the snapshot did not
  copy it. Fixed in `snapshot-templates.mjs`.
- GREEN (`scratchpad/green.txt`): 8/8 passed.

## Results

- `yarn nx run-many -t lint test build -p create-icore`: 5/5 tasks succeeded. Rerun with
  `--skip-nx-cache`: 86 test files passed; lint 0 errors, 10 pre-existing warnings, none in the
  touched files (eslint on them is clean).
- Golden fixtures: `ICORE_UPDATE_GOLDEN=1` changed only `monolith-full-shadcn.txt` and
  `monolith-minimal-shadcn.txt`, each by exactly `+Dockerfile.monolith`; I checked the diff by
  eye. `.dirs.txt` files are unchanged. The `rest-*` default goldens are unchanged, so default
  scaffolds have no `Dockerfile.monolith`.
- The root `docker-compose.yml` is unchanged. A test copies it, runs the rewrite with
  `architecture: 'microservices'` and with it unset, and checks the bytes are identical.

## Docker checks

- `docker --version`: 29.4.3. `docker compose config -q` passes on two scaffolded monolith
  projects, with and without `--profile services`:
  - (a) full: minio, paypal, bullmq, llm-router, tcp, session redis
  - (b) `--session=memory`, no jobs
- Default services for (a): ai redis jobs payment monolith postgres minio. With
  `--profile services`, auth, upload and gateway are added.
- `docker build -f Dockerfile.monolith .` was NOT executed: the Docker daemon is not running
  (`dial unix ~/.docker/desktop/docker.sock: no such file`). I did not start it. No image or
  container was created.

## Files changed

- `Dockerfile.monolith` (new)
- `tools/create-icore/src/lib/scaffold-env.ts`
- `tools/create-icore/src/lib/scaffold.ts`
- `tools/create-icore/src/manifest/index.ts`
- `tools/create-icore/scripts/snapshot-templates.mjs`
- `tools/create-icore/src/lib/__tests__/scaffold-monolith-compose.unit.test.ts` (new)
- `tools/create-icore/src/lib/__tests__/fixtures/monolith-full-shadcn.txt`
- `tools/create-icore/src/lib/__tests__/fixtures/monolith-minimal-shadcn.txt`
- `.github/workflows/pipeline.yml`

## Self-review

- Microservices output is unchanged because the function returns early. The template compose
  and the `rest-*` goldens are untouched.
- `composeBlock` stops at the next 2-space key or comment, or at `networks:`/`volumes:`. That
  matches the template layout, where the minio comment sits above `minio:`.
- `depends_on` parsing assumes the template's two-line `name:` / `condition:` shape, which is the
  only shape the template uses.
- The monolith env keeps the gateway's comment "separate concern from the transport URLs
  above", even though the hosted transport URLs are gone from that block. It is harmless but a
  little stale.

## Concerns

1. `docker build` was not run (daemon down). Run `docker build -f Dockerfile.monolith .` once
   the daemon is up, or rely on the CI `docker-build` matrix on main.
2. `gateway` (profile `services`) and `monolith` both publish host port 3001. A plain
   `docker compose --profile services up` therefore collides. A split is run as
   `docker compose up monolith auth` (compose starts a named service whatever its profile), or
   as `--profile services up gateway auth upload ...`. The comment above the monolith service
   says "run it or the monolith, not both". The Task 8 runbook should spell this out.
3. Docs (`docs/runbooks/local-docker.md`, the monolith runbook) are not updated here; I left
   them to the docs task (Task 8).

## Fix round 1 (review: strict tsc errors)

Commit: 344aed6 `fix(create-icore): type-clean monolith tests and sources` (new commit, not amended, not pushed).

What changed:
- `scaffold-monolith-compose.unit.test.ts`: added the `svc(compose, name)` helper, which throws when the service is missing. It replaces the bare `services[name]` reads.
- New test "--session=memory with jobs=bullmq: the monolith still waits for redis (its JOBS_REDIS_URL)". In that setup the monolith has `SESSION_STORE: memory`, no `SESSION_REDIS_URL`, `JOBS_REDIS_URL` pointing at redis, and `depends_on.redis` with `service_healthy`. The case with no Redis env at all is still covered by the existing `--session=memory` test.
- `scaffold-monolith-env.unit.test.ts`: the `scripts['dev']` split is now guarded (TS2532).
- Non-test errors this branch introduced, fixed in the same commit:
  - `scaffold-env.ts`: my `depends_on` loop now uses `forEach` with an explicit `condition` check (2× TS2345).
  - `manifest/types.ts`: `host` is now `{ cloudflare; monolith }` (TS2353 at `manifest/index.ts:277`).
  - `scaffold-pkg.ts:295`: `split(' ')[0] ?? s` (TS2345, from Task 5's README tree).
- `apps/monolith/tsconfig.spec.json`: added `"multer"` to `types` (TS2694 `Express.Multer`). `apps/api/tsconfig.app.json` carries it the same way; `apps/api/tsconfig.spec.json` does not, but the api spec tsc is clean.

tsc runs:

| Command | Before | After |
| --- | --- | --- |
| `npx tsc -p tools/create-icore/tsconfig.spec.json --noEmit` | 40 errors | 17 errors |
| `npx tsc -p apps/monolith/tsconfig.spec.json --noEmit` | 1 error | 0 errors |
| `npx tsc -p apps/monolith/tsconfig.app.json --noEmit` | not run | 0 errors |

Before, the 40 create-icore errors included 17 in the compose test, 2 in the env test, 2 in `scaffold-env.ts`, 1 in `scaffold-pkg.ts` and 3 in `manifest/index.ts`.

The 17 that remain are the out-of-scope baseline. All of them are in files this branch did not touch, except two in `manifest/index.ts`, and those two lines are unchanged since 70a7207:
- `manifest/index.ts`: 2 (lines 19 and 133, `none` missing from the auth and db records)
- `wire-provider.ts`: 5
- `template-shell-drift.unit.test.ts`: 3
- `build-registry.unit.test.ts`: 2
- one each in `remove-notes-keys.unit.test.ts`, `wire-client.ts`, `migrate/plan.ts`, `migrate-e2e.unit.test.ts` and `run.unit.test.ts`

No errors remain in any test file changed on this branch.

Tests:
- `yarn nx run-many -t lint test build -p create-icore monolith --skip-nx-cache`: succeeded. create-icore has 86 test files passing, monolith 1. Lint has 0 errors and 10 warnings, all from before this branch.
- The compose test file passes 9 of 9.
