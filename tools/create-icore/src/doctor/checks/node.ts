import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { Check } from '../types.js';

const ID = 'node';

async function readNvmrcMajor(projectDir: string): Promise<number | null> {
  try {
    const raw = await readFile(join(projectDir, '.nvmrc'), 'utf8');
    const match = /\d+/.exec(raw);
    return match ? Number(match[0]) : null;
  } catch {
    return null;
  }
}

export const checkNode: Check = async (ctx, deps) => {
  const major = Number(deps.nodeVersion.split('.')[0]);
  if (!(major >= 22)) {
    return [
      {
        id: ID,
        level: 'error',
        message: `Node.js ${deps.nodeVersion} is too old: iCore needs Node.js 22 or newer`,
        hint: 'Install Node.js 22+ (https://nodejs.org) and re-run.',
      },
    ];
  }
  const wanted = await readNvmrcMajor(ctx.projectDir);
  if (wanted !== null && wanted !== major) {
    return [
      {
        id: ID,
        level: 'warn',
        message: `Node.js ${deps.nodeVersion} differs from .nvmrc (${wanted})`,
        hint: `Run \`nvm use\` to switch to Node.js ${wanted}.`,
      },
    ];
  }
  return [{ id: ID, level: 'ok', message: `Node.js ${deps.nodeVersion}` }];
};
