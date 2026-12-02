# Final-review fix wave: report

Branch: feature/monolith-architecture (verified, not switched).

## Per finding

1. **CLI "Next" output (fixed).** Extracted `nextSteps(opts)` and `gatewayEnvFileOf(opts)` into
   `tools/create-icore/src/lib/next-steps.ts`; `cli.ts` prints `nextSteps(opts)`. Monolith (and
   not cloudflare): `yarn dev      # one process: gateway + auth + upload + notes[ + payment MS +
   jobs + ai-orchestrator MS + client]` (only existing ones) and `edit apps/monolith/.env to plug in
   real <provider> creds`. Microservices lines are byte-identical (pinned by exact `toEqual` tests).
   Test `src/lib/__tests__/next-steps.unit.test.ts` (6 tests). RED: module missing, "Test Files 1
   failed, no tests"; GREEN: 6 passed.
2. **assertGatewayAuthSecret path (fixed).** `assertGatewayAuthSecret(envPath = 'apps/api/.env')`;
   `apps/monolith/src/start.ts` passes `'apps/monolith/.env'`. `close()` is now `try { app.close() }
   finally { closeMicroservices() }`, and `closeMicroservices` iterates `[...microservices].reverse()`.
   Test: 3 new cases in `apps/api/src/__tests__/configure-gateway.unit.test.ts` using the real
   `assertAuthTcpSecret` (repo `GATEWAY_SERVICES` has auth): default message names apps/api/.env,
   passed path appears in the message, set secret passes. RED: 1 failed / 9 passed; GREEN: 10 passed.
3. **Split overclaim (fixed).** `tools/create-icore/README.md` row, root `README.md` row reworded
   (split layout via `yarn dev:services` intended to need no code change, not boot-verified; moving
   one service out alone is unsupported). AGENTS.md bullet already said exactly that (unchanged). The
   generated monolith README (`scaffold-pkg.ts` monolithNote) had the same "No code changes are
   needed" overclaim; reworded the same way (monolith output only; default README unchanged).
4. **authEmailNotice env file (fixed).** `authEmailNotice(provider, gatewayEnvFile = 'apps/api/.env')`;
   `scaffold-pkg.ts` passes its existing `gatewayEnvFile`, `cli.ts` passes `gatewayEnvFileOf(opts)`.
   Tests: 2 in `auth-email-notice.unit.test.ts` (RED: 1 failed / 8 passed; GREEN 9 passed) and 2 in
   `scaffold-readme-email-setup.unit.test.ts` (monolith README names apps/monolith/.env, default
   names apps/api/.env; 4 passed).
5. **Compose example (fixed).** `docs/runbooks/monolith-architecture.md`: `notes` dropped from the
   profile list and the command (`docker compose --profile services up gateway auth upload`), says
   `notes` has no compose service, and that payment/jobs/ai are not hosted and keep their own
   services without a profile (name them in a named `up`). AGENTS.md bullet fixed likewise.
6. **Docs accuracy (fixed).** `support-tiers.md`: `Dockerfile.monolith` is built by `pipeline.yml`
   `docker-build` (pushes to main / PRs into main), so first CI build is the dev->main promotion; not
   built locally; advise one `docker build -f Dockerfile.monolith .` on a scaffolded monolith before
   promoting. `monolith-architecture.md` env section now says: gateway's generated `apps/api/.env`
   plus each hosted service's generated `.env` (minus hosted transport keys).
7. **doctor redis (fixed).** Monolith blueprints read `SESSION_STORE` from `apps/monolith/.env`,
   the "no usable URL" hint names `apps/monolith/.env`, and `AUTH_/UPLOAD_/NOTES_REDIS_URL` are not
   probed. Additionally (same reason): in a monolith `transport=redis` alone only makes Redis needed
   when payment or ai runs as its own process (otherwise skipping the hosted URLs would produce a
   false "Redis is needed but no usable URL" warning). Microservices behaviour unchanged (all 15
   existing redis tests pass unchanged). 5 new tests in `doctor/__tests__/redis.unit.test.ts`.
   RED: 4 failed / 16 passed; GREEN: doctor suite 92 passed.
8. **`.vitest` in .gitignore (left).** Added by the `@nx/nest:app` generator through `@nx/vitest`'s
   `addVitestTempFilesToGitIgnore` (`node_modules/@nx/vitest/dist/src/utils/ignore-vitest-temp-files.js`):
   "Vitest 5 writes attachments, blob reports, failure screenshots and the json/junit reporter output
   to `.vitest`". It is not covered by any other rule, every future Nx vitest generator run re-adds
   it, and generated projects run Vitest 5 too, so the entry is useful in scaffolds as well. Kept.
9. **pipeline.yml comment (fixed).** "eighteen" -> "twenty-one" (shard 1: 7, shard 2: 14).

## Verification

- `node tools/create-icore/scripts/snapshot-templates.mjs` run before tests.
- `yarn nx run-many -t lint test build -p create-icore api monolith --skip-nx-cache`: 30/30 tasks
  succeeded. api 325 tests (30 files), monolith 4 tests, create-icore 963 tests (88 files); lint
  0 errors (create-icore 10 pre-existing warnings).
- `npx tsc -p tools/create-icore/tsconfig.spec.json --noEmit | grep -E "monolith|architecture|doctor|next-steps|auth-email|readme-email|cli.ts"`: empty.
  `apps/api/tsconfig.spec.json`: no configure-gateway errors; `apps/monolith/tsconfig.spec.json`: 0 errors.
- Golden fixtures: unchanged. Prettier run on all touched files. No /tmp/icore-* dirs left, no
  services booted.
