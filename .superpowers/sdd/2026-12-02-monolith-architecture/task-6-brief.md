### Task 6: Compose profile and `Dockerfile.monolith`

**Files:**
- Create: `Dockerfile.monolith` (same stages as `Dockerfile.gateway`, build target `monolith:build`)
- Modify: `tools/create-icore/src/lib/scaffold-env.ts` (`rewriteComposeArchitecture(targetDir, opts)`), `tools/create-icore/src/lib/scaffold.ts` (call after `rewriteComposeTransport` / `rewriteComposeSession`), docker-compose handling of Dockerfiles for non-monolith projects (exclude `Dockerfile.monolith` unless monolith)
- Test: `tools/create-icore/src/lib/__tests__/scaffold-monolith-compose.unit.test.ts`

**Interfaces:**
- `rewriteComposeArchitecture(targetDir, opts): Promise<void>`: no-op unless monolith; adds a `monolith` service (build `Dockerfile.monolith`, `env_file: .env.docker`, port `3001`, depends on redis unless `--session=memory`) and adds `profiles: [services]` to the gateway and each microservice service block; leaves postgres/redis/minio untouched. Valid YAML afterwards.

- [ ] **Step 1: Write failing tests**: monolith compose parses as YAML; `monolith` has no `profiles`; every other app service has `profiles: [services]`; `postgres` and `redis` have none; with `--session=memory --jobs=none --transport=tcp` the `monolith` block has no redis dependency (no bare `depends_on:`); a default scaffold's `docker-compose.yml` is byte-identical to today's and contains no `Dockerfile.monolith`.
- [ ] **Step 2: Run** the new test and see it fail.
- [ ] **Step 3: Implement** `Dockerfile.monolith` and the rewrite; add the `monolith` image to the `docker-build` matrix in `.github/workflows/pipeline.yml` the way `Dockerfile.gateway` is listed (check the matrix and the `manual-deploy.yml` pairing rule in `AGENTS.md`).
- [ ] **Step 4: Run** `yarn nx run-many -t lint test build -p create-icore`; `docker build -f Dockerfile.monolith .` if Docker is available, else say so in the report.
- [ ] **Step 5: Commit** `feat(create-icore): compose profile and Dockerfile for the monolith`.

