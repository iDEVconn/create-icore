import { stat } from 'node:fs/promises';
import { join } from 'node:path';
import type { Check, CheckResult } from '../types.js';

const ID = 'dependencies';

async function hasDir(path: string): Promise<boolean> {
  try {
    return (await stat(path)).isDirectory();
  } catch {
    return false;
  }
}

export const checkDependencies: Check = async (ctx, deps) => {
  const results: CheckResult[] = [];
  const pm = ctx.blueprint.packageManager || 'npm';

  if (await hasDir(join(ctx.projectDir, 'node_modules'))) {
    results.push({ id: ID, level: 'ok', message: 'node_modules is present' });
  } else {
    results.push({
      id: ID,
      level: 'error',
      message: 'node_modules is missing',
      hint: `Run \`${pm} install\` in the project root.`,
    });
  }

  if ((await deps.which(pm)) === null) {
    results.push({
      id: 'package-manager',
      level: 'warn',
      message: `${pm} was not found on PATH`,
      hint: `Install ${pm} (the blueprint's package manager) or enable it via corepack.`,
    });
  } else {
    results.push({ id: 'package-manager', level: 'ok', message: `${pm} found on PATH` });
  }
  return results;
};
