import semver from 'semver';
import { computePlan, highestVersion, projectAxesFromBlueprint } from '../../migrate/plan.js';
import type { Check, CheckResult } from '../types.js';

const ID = 'generator';

export const checkGeneratorVersion: Check = async (ctx, deps) => {
  const { blueprint, projectDir } = ctx;
  const results: CheckResult[] = [];
  const projectVersion = blueprint.generatorVersion ?? '0.0.0';

  const registry = await deps.registry();
  const pending = [];
  try {
    const planned = computePlan(
      registry,
      projectVersion,
      highestVersion(registry),
      projectAxesFromBlueprint(blueprint),
    );
    for (const entry of planned) {
      if (!(await deps.isApplied(entry.id, projectDir))) pending.push(entry);
    }
  } catch (err) {
    // Outside a git repository isApplied throws; a malformed generatorVersion makes semver throw.
    // Neither is a broken project, so never an error.
    results.push({
      id: ID,
      level: 'warn',
      message: `pending migrations cannot be computed (generatorVersion ${projectVersion}): ${err instanceof Error ? err.message : String(err)}`,
      hint: 'Run doctor inside the project git repository; check generatorVersion in blueprint.json.',
    });
  }

  if (pending.length > 0) {
    results.push({
      id: ID,
      level: 'warn',
      message: `${pending.length} ${pending.length === 1 ? 'migration' : 'migrations'} pending for this project`,
      hint: 'Run `create-icore migrate --dry-run` to preview, then `create-icore migrate`.',
    });
  }

  const installed = deps.installedVersion;
  if (installed !== null && semver.valid(projectVersion) && semver.valid(installed)) {
    if (semver.gt(projectVersion, installed)) {
      results.push({
        id: ID,
        level: 'warn',
        message: `project generatorVersion ${projectVersion} is newer than the installed create-icore ${installed}`,
        hint: 'Update the CLI (`npx create-icore@latest`) before running migrate.',
      });
    }
  }

  if (installed !== null && semver.valid(installed)) {
    const latest = await deps.latestPublished();
    if (latest !== null && semver.valid(latest) && semver.gt(latest, installed)) {
      results.push({
        id: ID,
        level: 'warn',
        message: `a newer create-icore is published: ${latest} (installed ${installed})`,
        hint: 'Update with `npx create-icore@latest`.',
      });
    }
  }

  if (results.length === 0) {
    results.push({ id: ID, level: 'ok', message: 'no pending migrations' });
  }
  return results;
};
