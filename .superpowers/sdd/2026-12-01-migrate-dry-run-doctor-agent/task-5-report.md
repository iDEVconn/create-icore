# Task 5 report
Implemented src/migrate/agent/prompt.ts (buildAgentPrompt, MAX_PROMPT_BYTES) and invoke.ts (invokeAgent, InvokeResult) per brief, with tests in __tests__/prompt.unit.test.ts and invoke.unit.test.ts.
RED: `npx vitest run src/migrate/agent` -> 2 failed files (prompt.js/invoke.js missing), 19 passed.
GREEN: 5 files, 26 tests passed. tsc -p tsconfig.lib.json: no errors in migrate/agent.
Prompt: instruction block first (starts with a letter), then Migration/description/Diff; diff truncated on a UTF-8 byte budget with `(diff truncated)`. invokeAgent: spawn without shell, stdio inherit, no permission flags.
Concern: tsconfig.lib.json likely excludes tests, so test typing was not checked by that command.
