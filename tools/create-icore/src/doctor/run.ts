import { checkDependencies } from './checks/deps.js';
import { loadBlueprint } from './checks/blueprint.js';
import { checkNode } from './checks/node.js';
import { checkEnvFiles } from './checks/env.js';
import { checkAuthSecret } from './checks/secret.js';
import { checkMonolithEnv } from './checks/monolith-env.js';
import { checkPorts } from './checks/ports.js';
import { checkRedis } from './checks/redis.js';
import { checkGeneratorVersion } from './checks/generator.js';
import type { BlueprintJson } from '../manifest/blueprint.js';
import type { Check, CheckResult, DoctorDeps } from './types.js';

/** Ordered default checks. Later tasks append theirs here. */
export const DEFAULT_CHECKS: Check[] = [
  checkNode,
  checkDependencies,
  checkEnvFiles,
  checkAuthSecret,
  checkMonolithEnv,
  checkPorts,
  checkRedis,
  checkGeneratorVersion,
];

function describe(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

async function runIsolated(
  check: Check,
  ctx: { projectDir: string; blueprint: BlueprintJson },
  deps: DoctorDeps,
): Promise<CheckResult[]> {
  try {
    return await check(ctx, deps);
  } catch (err) {
    const name = check.name || 'anonymous';
    return [{ id: name, level: 'error', message: `check "${name}" crashed: ${describe(err)}` }];
  }
}

export async function runDoctor(
  projectDir: string,
  deps: DoctorDeps,
  checks: Check[] = DEFAULT_CHECKS,
): Promise<CheckResult[]> {
  let blueprint: BlueprintJson | null;
  try {
    blueprint = await loadBlueprint(projectDir);
  } catch (err) {
    return [
      {
        id: 'blueprint',
        level: 'error',
        message: `blueprint.json cannot be read: ${describe(err)}`,
        hint: 'Restore blueprint.json from version control.',
      },
      ...(await runIsolated(checkNode, { projectDir, blueprint: {} as BlueprintJson }, deps)),
    ];
  }
  if (blueprint === null) {
    return [
      {
        id: 'blueprint',
        level: 'error',
        message: `not a create-icore project: no blueprint.json in ${projectDir}`,
        hint: 'Run `create-icore doctor` from the root of a scaffolded project.',
      },
      ...(await runIsolated(checkNode, { projectDir, blueprint: {} as BlueprintJson }, deps)),
    ];
  }
  const results: CheckResult[] = [];
  for (const check of checks) {
    results.push(...(await runIsolated(check, { projectDir, blueprint }, deps)));
  }
  return results;
}
