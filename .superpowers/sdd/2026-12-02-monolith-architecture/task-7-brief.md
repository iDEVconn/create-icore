### Task 7: `doctor` for the monolith

**Files:**
- Modify: `tools/create-icore/src/doctor/checks/ports.ts`, `tools/create-icore/src/doctor/checks/env.ts` (or a new `checks/monolith-env.ts` registered in `DEFAULT_CHECKS` in `doctor/run.ts`), `tools/create-icore/src/manifest/blueprint.ts` consumers
- Test: `tools/create-icore/src/doctor/__tests__/monolith.unit.test.ts`

**Interfaces:**
- Ports: in a monolith project the check reads `apps/monolith/.env` (`API_PORT`) and ignores the hosted services' `*_PORT` keys. Env consistency: for every key present in `apps/monolith/.env` and in a hosted microservice's `.env` with a different non-empty value, one `warn` naming the key and both file paths, never the values.

- [ ] **Step 1: Write failing tests**: monolith blueprint with `AUTH_PORT=4001` in the auth `.env` produces no port probe for 4001; a differing `SUPABASE_URL` yields one warn without leaking either value; identical values yield no warn; a microservices blueprint behaves exactly as before.
- [ ] **Step 2: Run** and see them fail. **Step 3: Implement.**
- [ ] **Step 4: Run** `yarn nx run-many -t lint test build -p create-icore`.
- [ ] **Step 5: Commit** `feat(create-icore): doctor knows the monolith layout`.

