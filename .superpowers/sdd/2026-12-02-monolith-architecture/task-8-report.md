# Task 8 report

Status: DONE_WITH_CONCERNS. Commits: dfe0724 `ci(create-icore): monolith smoke legs`, 3c5667c `docs: monolith architecture runbook and smoke legs`.

## Implemented
- smoke-scaffold.mjs: `--architecture` passed to scaffold; for a monolith adds `monolith` to projects, boots `monolith` + requested payment/jobs/ai-orchestrator only (api/auth/upload/notes dropped), checks only the gateway port, login probe when auth is on and `--session=memory`. Arg handling is not unit-tested (parseArgs is internal to the script); verified by the real install smoke below.
- pipeline.yml: Layer A combo `monolith-supabase` (shard 1). scaffold-smoke-matrix.yml: nightly leg `monolith-supabase-memory-shadcn`. Both YAML parse. The script adds `monolith` to --projects and trims --services itself, so the workflows' lists need no change. No manual-deploy.yml exists.
- Real bug found by the install smoke and fixed: a `--api=rest` monolith kept the `graphql` alias in `apps/monolith/vitest.config.mts`, so Nx failed its project graph ("Cannot find module 'graphql'"). `wire-api.ts` `stripGraphqlServer` now strips it for `apps/monolith` too; new test in scaffold-monolith.unit.test.ts (rest strips, graphql keeps).
- Docs: new docs/runbooks/monolith-architecture.md; AGENTS.md bullet; support-tiers.md (monolith Tier 2, nightly leg new); create-icore-blueprint-options.md (row, conflicts, legal combos); tools/create-icore/README.md and README.md rows; scaffold-smoke-tests.md (Monolith legs); .changeset/monolith-architecture.md (minor).

## Verification
- Install smoke (no --run): first run RED (the graphql bug above); after the fix: `✓ smoke OK`, generated project's tests green, doctor "0 errors, 4 warnings" (placeholder creds, empty AUTH_TCP_SECRET, port 3001 in use by the other project; `monolith-env` OK).
- `yarn nx run-many -t lint test build -p create-icore api monolith --skip-nx-cache`: 30 tasks succeeded, 0 lint errors.
- prettier on all touched files; check-tarball-dotfiles ran (output is a file list, no failure seen); /tmp/icore-* removed; templates/ not staged.

## Not verified (needs the owner to free ports 3001/4001/4200)
- Boot smoke: `node tools/create-icore/scripts/smoke-scaffold.mjs --architecture=monolith --auth=supabase --db=supabase --upload=none --session=memory --pm=yarn --mode=install --run --run-seconds=90` (expect `✓ smoke OK` incl. login probe; my boot-phase edits in smoke-scaffold.mjs are untested).
- Hot reload: in a scaffolded monolith project run `yarn dev`, edit a file in `apps/microservices/auth/src`, confirm the monolith rebuilds and restarts; report as a finding if not.
- `docker build -f Dockerfile.monolith` and compose behaviour (Docker down).

## Concerns
- The compose "split" commands in the runbook (`docker compose up monolith auth`, `--profile services up gateway auth upload notes`) are unverified; the runbook says so.
- Layer A header comment in pipeline.yml about shard sizes was already stale; left as is.
- Partial split (one service out, rest in monolith) is documented as a manual, untested edit.

## Fix round 1
- Finding 1: "Splitting a service out" labelled "Not boot-verified", wording changed to "intended to need no code edit"; same in intro, env note, AGENTS.md bullet; added to Known limits.
- Finding 2: removed `docker compose up monolith auth`; compose section now "(untested)": do not start `monolith`; `docker compose --profile services up gateway auth upload notes` (+ payment/jobs/ai/redis as needed); bare `--profile services up` also starts `monolith` (no profile) and collides on 3001. Real service name is `gateway` (checked in docker-compose.yml / rewriteComposeArchitecture).
- Finding 3: partial split now stated as unsupported/untested; needs a code change in apps/monolith since start.ts forces `local`.
- Minor: scaffold-smoke-tests.md boot run needs only 3001 (plus client port when --ui != none).
- Verification: prettier; `yarn nx run-many -t lint test -p create-icore`: 3 tasks succeeded. New commit (docs only), not pushed.
