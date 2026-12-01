# Task 7 report

Implemented src/doctor/{types,run,format,doctor-cli,doctor-deps}.ts and checks/{node,blueprint,deps}.ts, `doctor` dispatch in cli.ts, `export` on loadRegistry (migrate-cli.ts) and fetchLatestVersion (prompts.ts).

TDD: tests written first alongside impl; RED confirmed by temporarily removing run.ts/format.ts/checks (5 files failed: "Cannot find module"), then restored: GREEN `npx vitest run src/doctor src/migrate` 19 files / 100 tests pass (16 doctor tests).
Typecheck (lib + spec): no errors in doctor files after fixing test non-null assertions.

Decisions / concerns:
- createDoctorDeps is sync per the binding signature, but readSelfVersion is async, so it takes an optional `installedVersion` param (default '0.0.0'); runDoctorCli resolves it and passes it in.
- Missing/unparsable blueprint: runner returns the `error` result plus the Node check (run with an empty blueprint); other checks are skipped. loadBlueprint returns null on ENOENT, throws on bad JSON.
- A crashing check is named by `check.name` (anonymous arrows fall back to 'anonymous'); named functions give clearer messages.
- deps check emits two results: `dependencies` (node_modules) and `package-manager` (which).
- Tests share a helpers.ts (fakeDeps) in __tests__.
- No changeset added (later task).

## Fix round 1
Changed: `DoctorDeps.installedVersion` is `string | null`; `createDoctorDeps(installedVersion: string | null)` required param, no default; `runDoctorCli` passes `readSelfVersion()` result as-is (no '0.0.0' fallback).
Tests: new doctor-cli.unit.test.ts (null carried through createDoctorDeps, seen by checks via runDoctor, runDoctorCli doesn't crash); deps.unit.test.ts now asserts which() receives 'pnpm', and 'npm' for empty/missing packageManager.
Command: `npx vitest run src/doctor src/migrate` -> 20 files, 104 tests passed. lib/spec tsc: no doctor errors.
