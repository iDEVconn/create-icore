### Task 5: Env file, `dev` scripts and AI/README text for the monolith

**Files:**
- Modify: `tools/create-icore/src/lib/scaffold-env.ts` (write `apps/monolith/.env` and `.env.example` from the hosted services' env, shared keys once, hosted-feature keys only), `tools/create-icore/src/lib/scaffold-pkg.ts` (root `dev` / `dev:services` scripts, `writeAiFiles` text), `tools/create-icore/src/lib/scaffold.ts` (call order)
- Test: `tools/create-icore/src/lib/__tests__/scaffold-monolith-env.unit.test.ts`

**Interfaces:**
- Root `package.json` scripts for a monolith project: `dev` = `NX_DAEMON=false NX_ISOLATE_PLUGINS=false nx run-many -t serve -p monolith,<client if ui≠none>,<payment|jobs|ai-orchestrator that exist>`; `dev:services` = today's `nx run-many -t serve --exclude=monolith`. Microservices projects keep the current `dev` and gain no new script.
- `apps/monolith/.env.example` lists each shared key once; the monolith env writer reuses the per-provider writers already in `scaffold-env.ts` rather than duplicating key lists.

- [ ] **Step 1: Write failing tests**: `dev` for `--ui=shadcn --jobs=bullmq` names `monolith,client,jobs` and not `api`, `auth`, `upload`, `notes`; `dev:services` excludes `monolith`; default scaffold's scripts are byte-identical to today's; monolith `.env.example` contains `SUPABASE_URL` exactly once for `--auth=supabase --upload=supabase`; README/AGENTS text for a monolith project mentions one process and `dev:services`, and does not list auth/upload/notes ports as separate processes.
- [ ] **Step 2: Run** the new test and see it fail.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `yarn nx run-many -t lint test build -p create-icore`.
- [ ] **Step 5: Commit** `feat(create-icore): monolith env file and dev scripts`.

