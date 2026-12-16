### Task 11: Smoke, docs, changeset

**Files:**

- Modify: `tools/create-icore/scripts/smoke-scaffold.mjs`, `tools/create-icore/README.md`, `docs/runbooks/authoring-a-migration.md`, `docs/runbooks/scaffold-smoke-tests.md`, `AGENTS.md`
- Create: `.changeset/migrate-dry-run-doctor-agent.md` (`@idevconn/create-icore: minor`)

**Interfaces:**

- Consumes: the built `tools/create-icore/dist/cli.js` (`doctor` subcommand, exit code 0/1).

- [ ] **Step 1: Smoke.** In install mode, after the generated project's tests and before the boot phase, run `node <cliRoot>/dist/cli.js doctor` with `cwd` the project; fail the smoke on a non-zero exit, print the report either way. Warnings are allowed.
- [ ] **Step 2: Verify** with the real install smoke: `node tools/create-icore/scripts/smoke-scaffold.mjs --auth=supabase --db=supabase --upload=none --payment=none --jobs=none --example=notes --transport=tcp --ui=shadcn --session=memory --pm=yarn --mode=install --run --run-seconds=90 --projects=shared,firebase-admin,auth,upload,notes,jobs,payment,ai-orchestrator,api,client --services=api,auth,upload,notes,jobs,payment,ai-orchestrator`. Ports 3001 and 4001 must be free. Expected: `doctor` exit 0 then `✓ smoke OK`. If `doctor` reports an `error` on the fresh project, fix the check (a fresh project must be healthy), not the smoke.
- [ ] **Step 3: Docs.** README: the `migrate` flags (`--dry-run`, `--agent`) and a `doctor` section with the check list; `authoring-a-migration.md`: what a user now sees for an `ai-prompt` entry; `scaffold-smoke-tests.md`: the doctor step; `AGENTS.md` Testing/Important: the agent hand-off rule (agent never commits, `create-icore` commits `migrate: <id>`). Changeset body one line.
- [ ] **Step 4: Verify the whole project.** `npx prettier --write` on touched files, then `NX_DAEMON=false NX_ISOLATE_PLUGINS=false yarn nx run-many -t lint test build -p create-icore` — Expected: green. Re-run `node tools/create-icore/scripts/snapshot-templates.mjs` first and confirm `git status` shows no template drift.
- [ ] **Step 5: Commit** `git commit -m "feat(create-icore): doctor in smoke, docs and changeset"`, then push the branch and open the PR to `dev`.
