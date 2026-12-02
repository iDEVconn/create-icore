# Task 3 report: migrate --dry-run

Implemented `src/migrate/dry-run.ts` (`classifyPlan`, `formatDryRun`) and a small `if (flags.dryRun)` block in `runMigrateCli` (isApplied per entry via deps, prints via p.log.info / p.outro, returns before runMigrate; no clean-tree check, no writes). Explicit `--agent=<id>` is passed through only when it is an id; no detection code is called.

TDD: RED = `npx vitest run src/migrate` failed (dry-run.ts missing; cli test rejected with "Working tree is not clean"). GREEN = 10 files, 53 tests passed. tsc: no errors in touched files (fixed one noUncheckedIndexedAccess error).

Files: dry-run.ts, migrate-cli.ts, __tests__/dry-run.unit.test.ts, __tests__/migrate-cli.unit.test.ts (all under tools/create-icore/src/migrate). Commit c920c24.
Concerns: none. Empty plan prints "Already up to date." via p.outro, same text as today.
