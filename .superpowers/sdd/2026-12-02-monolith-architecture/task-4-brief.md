### Task 4: Generator wiring: manifest unit, hosted list, golden fixtures

**Files:**
- Modify: `tools/create-icore/src/manifest/index.ts` (`host.monolith` unit `{ libDirs: ['apps/monolith'], deps: {}, tsPaths: {} }`), `tools/create-icore/src/manifest/resolve.ts` (push the unit when `architectureOf(opts) === 'monolith'`; add to `allCandidateUnits`), `tools/create-icore/src/manifest/wire-host.ts` (`renderMonolithHostedApps(opts)` for the monolith, called from `writeHostWiring` only for the monolith)
- Create: golden fixtures for two feature sets under `tools/create-icore/src/lib/__tests__/fixtures/` (same mechanism and naming style as the existing `rest-*baseline*.txt`, see CONTRIBUTING "Things that bite")
- Test: `tools/create-icore/src/lib/__tests__/scaffold-monolith.unit.test.ts`

**Interfaces:**
- `renderMonolithHostedApps(opts): string` renders only the `MICROSERVICES` list for the chosen features (`auth`→AUTH, `upload`→UPLOAD, `example=notes`→NOTES), with the same import lines as the Worker's `renderHostedApps` for those services.
- Consumes: `architectureOf` (Task 2), `apps/monolith` (Task 3).

- [ ] **Step 1: Write failing tests**: a monolith scaffold contains `apps/monolith/src/main.ts` and `apps/api`, plus `apps/microservices/{auth,upload,notes}`; `hosted-apps.ts` lists exactly the chosen features (`--auth=supabase --upload=none --example=none` → only AUTH, no UPLOAD/NOTES import); a default scaffold and a `--host=cloudflare` scaffold contain no `apps/monolith`; the two monolith file lists equal their new golden fixtures; existing golden fixtures still pass.
- [ ] **Step 2: Run** `node tools/create-icore/scripts/snapshot-templates.mjs && yarn nx test create-icore -- scaffold-monolith` and see them fail.
- [ ] **Step 3: Implement** the unit, resolution and rendering; generate the two fixtures with the project's own update mechanism and review the diff by eye.
- [ ] **Step 4: Run** `yarn nx run-many -t lint test build -p create-icore`; every pre-existing fixture passes unchanged.
- [ ] **Step 5: Commit** `feat(create-icore): scaffold apps/monolith for --architecture=monolith`.

