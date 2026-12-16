# Task 2 report: the `architecture` option

## Implemented
- `ArchitectureKind`, `CreateIcoreOptions.architecture?`, `architectureOf` (default microservices), `OptionsValidation.conflicts` in `lib/options.ts`.
- Conflicts (a) cloudflare+monolith, (b) monolith with auth none and upload none (notes already forced off by auth=none), (a)/(b) correct to microservices; (c) broker transport with payment/jobs/ai all none keeps the value. (c) is skipped when (a)/(b) fired.
- Flag `--architecture`, config key (enum check lists `microservices, monolith`), wizard question (Node host only; cloudflare = microservices), blueprint field (`architectureOf(opts)`).
- Prompt flow in `collectOptions` after the missing-flags check: interactive = confirm per conflict (decline throws `cancelled`, exit 1 via cli); non-interactive without --yes = error naming `--yes`; with --yes = `p.log.warn` and continue. Returned options carry the corrected architecture only.
- `resolveBindings` ignores `conflicts` (they were already confirmed in the prompt).

## TDD
RED: `yarn nx test create-icore -- architecture-option` -> 16 failed. GREEN after implementation: all pass.

## Results
`yarn nx run-many -t lint test build -p create-icore --skip-nx-cache`: 5/5 tasks, 901 tests pass, 0 lint errors.

## Files
options.ts, prompts.ts, config.ts, manifest/blueprint.ts; tests: new architecture-option.unit.test.ts; updated prompts-noninteractive (FULL gets --architecture, defaults assert it), blueprint.unit.test (expects architecture field), scaffold-api-rest-golden.

## Concerns
- 4 golden tests were ALREADY red before this task: Task 1 (f1bc086) added `apps/api/src/configure-gateway.ts` and its test to every scaffold but not to the golden NEUTRAL list. I added both to `NEUTRAL_HTTP`. Generated output is otherwise unchanged by this task.
- The new wizard question adds `--architecture` to the list of flags required without a TTY (non-interactive without --yes); existing scripts that pass every flag must add it (or --yes).

## Fix round 1
- prompts.ts: `--architecture` no longer required without a TTY; with no terminal or --yes it silently defaults to microservices (not in `missing`), the question is asked only interactively on Node. The flag is now read on Cloudflare too, so rule (a) fires through collectOptions (confirm / non-TTY error naming --yes / --yes warns) and the stored value is microservices. Confirm text reworded to "Proceed with this outcome?".
- prompts-noninteractive FULL/defaults reverted (passes without --architecture). blueprint.unit.test keeps its `architecture` line: writeBlueprintJson now writes the field.
- architecture-option.unit.test.ts: split the question test (asked on Node interactively, not asked on Cloudflare, silent default non-TTY); new end-to-end cloudflare+monolith test.
- Command `yarn nx run-many -t lint test build -p create-icore --skip-nx-cache`: 5/5 tasks, 903 tests passed (includes golden and blueprint tests).
