# Task 9 report
Implemented checks/ports.ts (checkPorts), checks/redis.ts (parseRedisUrl, checkRedis), appended both to DEFAULT_CHECKS, tests ports/redis.unit.test.ts (incl. DEFAULT_CHECKS inclusion).
RED: `npx vitest run src/doctor` -> 2 files failed (modules missing). GREEN: 11 files, 45 tests pass. tsc lib + spec clean for doctor files.
Redis URL keys are read from every dir with .env.example (envDirs); messages name host:port and key only (test asserts password absent).
Concerns: none.

## Fix report (review round 1)
1. parseRedisUrl strips IPv6 brackets; tests for [::1], `redis://`, '' (redis.unit.test.ts).
2. Real dedupe test: AUTH_PORT and NOTES_PORT both 4001 in two services, spy tcpOpen called once, one warn naming 4001 once (ports.unit.test.ts).
3. checkRedis warns when needed with no usable URL, and for an unparsable value names only the key; silent when not needed (redis.unit.test.ts).
Command: `npx vitest run src/doctor` -> 11 files, 49 tests pass; tsc lib + spec clean for doctor files.
