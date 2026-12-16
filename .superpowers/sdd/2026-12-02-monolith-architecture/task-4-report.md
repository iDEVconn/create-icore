# Task 4 report

Status: DONE_WITH_CONCERNS. Commit f04ed1d.

Implemented: manifest unit host.monolith (index.ts); pushed in resolveUnits for architectureOf==='monolith' and added to allCandidateUnits (resolve.ts); renderMonolithHostedApps + writeHostWiring branch (wire-host.ts; Worker path untouched); 'apps/monolith' added to snapshot-templates.mjs; 2 golden fixtures (monolith-full-shadcn, monolith-minimal-shadcn, .txt + .dirs.txt, written with ICORE_UPDATE_GOLDEN=1 from the new test, eyeballed: full = rest-baseline-shadcn + neutral files + apps/monolith/**; minimal has 14 apps/monolith files, no upload/notes MS); scaffold-monolith.unit.test.ts (7 tests).

TDD: RED first run, 5 of 7 failed (no apps/monolith, no hosted-apps.ts); the two "no monolith" tests passed trivially. GREEN after implementation. Final `yarn nx run-many -t lint test build -p create-icore` = 5/5 succeeded, all pre-existing golden fixtures unchanged.

Pruning / strategies lib checked: start.ts imports only apps/api AppModule, gateway-services, configure-gateway (in every scaffold) and ./hosted-apps (rendered per feature). The strategies-lib guard in scaffold.ts removes libs only when auth, upload, db, payment, ai are all none; Task 2 rule (b) rejects a monolith with auth=none and upload=none (notes needs auth), so a monolith always has auth or upload and transport.ts (buildTransportMS) stays. Test asserts libs/shared/src/transport.ts exists in the minimal scaffold, and a scaffold with only upload hosts only UPLOAD.

Concern: apps/monolith/src/__tests__/monolith.unit.test.ts is copied into every monolith scaffold and asserts UPLOAD/NOTES_TRANSPORT become 'local'; in a scaffold without those services (e.g. minimal) that test would fail in the generated project. Not fixed here (apps/monolith source is Task 3 territory); needs a per-feature test or exclusion. Also apps/monolith/.env.example and package.json are still the repo's copies (Tasks 5-6).

## Fix round 1
Excluded apps/monolith/src/__tests__ in resolve.ts when architecture=monolith; passWithNoTests in apps/monolith/vitest.config.mts; writeMonolithWiring split out of writeHostWiring (called from scaffold.ts); new test for no __tests__ dir + both golden fixtures regenerated (diff: only the test-file and its dir line removed). Real scaffold check: minimal monolith scaffolded from built dist into scratchpad, node_modules symlinked, `vitest run` in apps/monolith exits 0 ("No test files found, exiting with code 0"). Not run: `nx test monolith` inside the scaffold (needs a real install). `yarn nx run-many -t lint test build -p create-icore monolith`: 28/28 succeeded.
