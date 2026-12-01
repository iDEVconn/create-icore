# Task 6 report

Implemented agent/handoff.ts (HandoffDeps, createAiPromptHandler, createHandoffDeps), wired runMigrateCli with a 4th `overrides` param (select memoized inside the handler; default selectAgent(flags.agent, createSelectDeps())). Commit subject is exactly `migrate: <id>`; non-zero/null exit, clean tree, declined confirm, commit throw -> 'paused'.
createHandoffDeps lives in handoff.ts (not migrate-deps.ts) to avoid a circular import; it is exported from there.

RED: with handoff.ts absent, `vitest run src/migrate/agent` -> "Cannot find module '../handoff.js'", 1 file failed.
GREEN: `npx vitest run src/migrate` -> 14 files, 80 tests passed.
Typecheck: no new errors; remaining are pre-existing (plan.ts(23,28), run.unit.test.ts(79,79), detect test, and migrate-e2e line 86 `never` from the pre-existing pausedEntry closure test).
Files: migrate-cli.ts, agent/handoff.ts, agent/__tests__/handoff.unit.test.ts, __tests__/migrate-e2e.unit.test.ts.
Note: RED was shown after writing impl (file temporarily moved), not before.

## Fix report (review round 1)

Changes in agent/handoff.ts: (1) new `headSha` dep, recorded before invoke and compared after, checked before exit-code and clean-tree checks; moved HEAD -> warn about the agent's own commit(s), no commit, paused. (2) non-zero exit with dirty tree logs statusShort + next-run warning. (3) diffStat uses `git diff HEAD --stat`. (4) failed-commit log says changes are left STAGED and mentions `git reset`.
Tests: handoff.unit.test.ts (HEAD moved clean / dirty, non-zero + dirty status logged, failed commit logs STAGED), migrate-e2e.unit.test.ts (fake agent runs git commit itself: no `migrate: manual-fix`, generatorVersion unchanged).
Command: `npx vitest run src/migrate` -> 14 files, 84 tests passed. tsc lib+spec: only the same pre-existing errors in untouched code.
