### Task 10: Doctor generator version

**Files:**

- Create: `tools/create-icore/src/doctor/checks/generator.ts`
- Modify: `tools/create-icore/src/migrate/plan.ts` (add and export `projectAxesFromBlueprint`, `highestVersion`), `migrate-cli.ts` (import them, remove its local copies; behaviour unchanged)
- Test: `tools/create-icore/src/doctor/__tests__/generator.unit.test.ts`, extend `plan.unit.test.ts`

**Interfaces:**

- Produces:

```ts
export function projectAxesFromBlueprint(b: BlueprintJson): Record<string, string>; // same mapping migrate-cli used (api defaults to 'rest')
export function highestVersion(registry: RegistryFile): string;
export const checkGeneratorVersion: Check;
```

- [ ] **Step 1: Write the failing tests.** `plan.unit.test.ts`: `projectAxesFromBlueprint` gives `api:'rest'` for a blueprint without `api`; `highestVersion` of an empty registry is `'0.0.0'`. `generator.unit.test.ts` (fake `registry`, `isApplied`, `installedVersion`, `latestPublished`): one applicable, unapplied entry → `warn` containing `1 migration` and `create-icore migrate`; the same entry applied (`isApplied` true) → `ok`; an entry for another axis (`payment:paypal` on a `payment:none` project) → `ok`; **a project whose `generatorVersion` is behind but nothing is pending → `ok`** (not drift); `generatorVersion` newer than `installedVersion` → `warn` to update the CLI; `latestPublished` returning a newer version → `warn`, returning `null` (offline) → no extra result.
- [ ] **Step 2: Run** `npx vitest run src/doctor src/migrate` — Expected: FAIL.
- [ ] **Step 3: Implement** the shared helpers in `plan.ts`, switch `migrate-cli.ts` to them, and the check: pending = `computePlan(registry, generatorVersion ?? '0.0.0', highestVersion(registry), axes)` filtered by `!(await deps.isApplied(id, projectDir))`.
- [ ] **Step 4: Run** `npx vitest run src/doctor src/migrate` — Expected: PASS (migrate behaviour unchanged).
- [ ] **Step 5: Commit** `git commit -m "feat(create-icore): doctor generator version check"`.

---

