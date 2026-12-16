### Task 2: The `architecture` option (flag, wizard, config, blueprint, conflicts)

**Files:**
- Modify: `tools/create-icore/src/lib/options.ts`, `tools/create-icore/src/lib/prompts.ts`, `tools/create-icore/src/lib/config.ts`, `tools/create-icore/src/cli.ts` (flag parsing if it lives there), `tools/create-icore/src/manifest/blueprint.ts`
- Test: `tools/create-icore/src/lib/__tests__/architecture-option.unit.test.ts`, extend `prompts-noninteractive` coverage

**Interfaces:**
- Produces: `type ArchitectureKind = 'microservices' | 'monolith'`; `CreateIcoreOptions.architecture?: ArchitectureKind`; `architectureOf(opts): ArchitectureKind` (missing = `microservices`); `OptionsValidation.conflicts: string[]` (warnings that need confirmation); `BlueprintJson.architecture?: string`; config key `architecture`; flag `--architecture=<microservices|monolith>`; wizard question asked only on `--host=node`.
- `validateOptions` conflicts, each also correcting the options: (a) `host=cloudflare` + `architecture=monolith` → corrected architecture `microservices`; (b) monolith with none of `auth`/`upload`/`example=notes` → corrected `microservices`; (c) monolith + `transport` in `nats|mqtt|rmq|kafka|redis`, only when none of `payment`/`jobs`/`ai` is chosen → value kept, message says the transport crosses no boundary until a service is split.
- Prompt flow: interactive asks to confirm each conflict (decline = stop with exit 1); non-interactive without `--yes` errors naming `--yes`; with `--yes` prints the conflicts and continues.

- [ ] **Step 1: Write failing tests**: `architectureOf` default; (a), (b), (c) each yield one conflict and the stated correction; no conflict for `--architecture=monolith --auth=supabase --upload=supabase`; flag parse accepts both values and rejects `--architecture=foo` with a message listing the allowed values; config round trip keeps `architecture`; non-interactive without `--yes` and with a conflict fails mentioning `--yes`, with `--yes` succeeds.
- [ ] **Step 2: Run** `yarn nx test create-icore -- architecture-option prompts-noninteractive` and see them fail.
- [ ] **Step 3: Implement** the option, validation, flag, wizard question (host=node only), config enum (mirror `HOSTS` in `config.ts`) and `architecture` in `writeBlueprintJson` (written as `architectureOf(opts)`).
- [ ] **Step 4: Run** `yarn nx run-many -t lint test build -p create-icore`; all green, existing fixtures untouched.
- [ ] **Step 5: Commit** `feat(create-icore): add the --architecture option`.

