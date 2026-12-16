# Task 4 report: Agent selection

Implemented `src/migrate/agent/select.ts` (selectAgent, createSelectDeps, types per brief) with tests in `__tests__/select.unit.test.ts` (10 cases).

TDD: RED = select.unit.test.ts failed to import `../select.js` (1 file failed, 9 other tests passed). First GREEN attempt had 1 failure (a test bug: spy override not the destructured spy); fixed test. GREEN = 3 files, 19 tests passed.

Typecheck: tsc -p tsconfig.lib.json shows no errors mentioning select. Prettier run. Commit a74cf07 on feature/migrate-dry-run-doctor-agent.

Notes: win32 or non-TTY with explicit --agent throws "...needs an interactive terminal..."; uninstalled throws "...not installed or not usable." createSelectDeps holds no logic beyond mapping; cancel of the clack prompt maps to null (declined). Nothing wired into migrate-cli.ts.
