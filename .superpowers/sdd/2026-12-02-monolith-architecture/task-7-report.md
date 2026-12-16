# Task 7 report: doctor knows the monolith layout

## Implemented
- checks/ports.ts: monolith blueprint reads API_PORT from apps/monolith/.env (apps/api/.env only as fallback), skips auth/upload/notes `*_PORT`; payment/jobs/ai still probed. Other blueprints unchanged.
- checks/monolith-env.ts (new, in DEFAULT_CHECKS after checkAuthSecret): one warn per key that differs (both non-empty) between apps/monolith/.env and auth/upload/notes .env; names key + both paths, never values; hint says split reads own .env, notes MONGODB_URI expectation. One ok when consistent; [] for non-monolith or missing monolith .env.
- checks/secret.ts: found it only looked at apps/api/.env + auth/.env, so monolith needs a change: for monolith it checks AUTH_TCP_SECRET is set in apps/monolith/.env (warn if empty, [] if file missing); no comparison (one process, one file).
- checks/env-parse.ts envDirs: added apps/monolith (qualifies via .env.example). env.ts needed no change; test proves placeholders in apps/monolith/.env are reported.
- README doctor section: three bullets updated.

## TDD
RED: monolith.unit.test.ts failed, "Cannot find module '../checks/monolith-env.js'". GREEN: doctor suite 13 files / 87 tests pass (15 new).

## Results
- `npx tsc -p tools/create-icore/tsconfig.spec.json --noEmit | grep -E "monolith|doctor"`: no output.
- `yarn nx run-many -t lint test build -p create-icore`: 5 tasks succeeded.

## Concerns
None blocking. A microservices project's envDirs now also looks at apps/monolith (absent there, so no effect).
