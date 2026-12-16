# Task 10 report: Doctor generator version

Implemented: `projectAxesFromBlueprint` + `highestVersion` exported from `src/migrate/plan.ts` (migrate-cli imports them, local copies removed); `src/doctor/checks/generator.ts` (`checkGeneratorVersion`); appended to `DEFAULT_CHECKS`.
Check: pending = computePlan(...) filtered by !isApplied -> warn "N migration(s) pending" + hint with `create-icore migrate`; project newer than CLI -> warn; newer on npm -> warn; both skipped when installedVersion is null; offline adds nothing; else ok (behind-but-nothing-pending is ok).

TDD: RED first run: 2 failed files (helpers not exported / generator.ts missing). After impl one wording mismatch (message needed "1 migration"), fixed -> GREEN: `npx vitest run src/doctor src/migrate`: 26 files, 145 tests passed.
Typecheck: only the known pre-existing plan.ts(24,28) (in computePlan, untouched) plus known unrelated errors; none from new code.
Files: src/doctor/checks/generator.ts, src/doctor/run.ts, src/doctor/__tests__/generator.unit.test.ts, src/migrate/plan.ts, src/migrate/migrate-cli.ts, src/migrate/__tests__/plan.unit.test.ts.
Commit: 0bcccad feat(create-icore): doctor generator version check
Concerns: none.

## Fix: unused import
Removed unused `import semver from 'semver'` from migrate-cli.ts (other imports in touched files still used). `yarn nx lint create-icore` (NX_DAEMON=false NX_ISOLATE_PLUGINS=false): task succeeded, 0 errors; only unrelated jest.config.cts ESM load warnings, none on touched files. vitest src/migrate src/doctor: 145 passed. Staged only migrate-cli.ts.
