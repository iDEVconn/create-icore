### Task 8: Smoke legs, docs, changeset

**Files:**
- Modify: `tools/create-icore/scripts/smoke-scaffold.mjs` (`--architecture`, boot only `monolith` plus the out-of-process services, probes unchanged), `.github/workflows/pipeline.yml` (one monolith combo in a Layer A shard), `.github/workflows/scaffold-smoke-matrix.yml` (one monolith leg with `--session=memory` so the login probe runs)
- Create: `docs/runbooks/monolith-architecture.md` (how to run, how to split a service, what is and is not hosted, the secret and env rules), `.changeset/monolith-architecture.md` (`minor`)
- Modify: `AGENTS.md` (one bullet), `docs/runbooks/support-tiers.md` (row for `--architecture`), `docs/runbooks/create-icore-blueprint-options.md`, `tools/create-icore/README.md` and `README.md` option tables, `docs/runbooks/scaffold-smoke-tests.md`

**Interfaces:**
- The smoke's service list for a monolith project is `monolith` plus any of `payment`, `jobs`, `ai-orchestrator`; the login probe runs against the single gateway port exactly as for the split project.

- [ ] **Step 1:** Run a real install smoke: `node tools/create-icore/scripts/smoke-scaffold.mjs --architecture=monolith --auth=supabase --db=supabase --upload=none --session=memory --pm=yarn --mode=install --run --run-seconds=90` after freeing ports 3001 and 4001 (check with `isPortInUse`; if busy, stop and ask). Expect `✓ smoke OK` including the login probe.
- [ ] **Step 2:** Manual check, recorded in the PR: in the scaffolded project run `yarn dev`, edit a file in `apps/microservices/auth/src`, and confirm the monolith rebuilds and restarts. If it does not, report it as a finding instead of fixing silently.
- [ ] **Step 3:** Add the Layer A combo and the nightly leg; extend `smoke-scaffold.mjs` for `--architecture`; update every doc listed above; update `support-tiers.md` honestly (the new value starts in Tier 2 until a nightly run has passed).
- [ ] **Step 4:** Run `npx prettier --write` on touched files and `yarn nx run-many -t lint test build -p create-icore api monolith`; remove any `/tmp/icore-*` left by the smoke.
- [ ] **Step 5: Commit** `docs: monolith architecture runbook and smoke legs`.
