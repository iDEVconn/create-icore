import { stat } from 'node:fs/promises';
import { join } from 'node:path';
import { readEnv } from './env-parse.js';
import type { Check, CheckResult } from '../types.js';

const ID = 'auth-secret';
const KEY = 'AUTH_TCP_SECRET';

/** The monolith's gateway and hosted auth share one process and one env file: nothing to compare. */
async function checkMonolithSecret(projectDir: string): Promise<CheckResult[]> {
  const mono = await readEnv(join(projectDir, 'apps', 'monolith'));
  if (mono === null) return []; // the env check reports a missing file
  if ((mono.get(KEY) ?? '') === '') {
    return [
      {
        id: ID,
        level: 'warn',
        message: `${KEY} is empty in apps/monolith/.env; set it before production`,
        hint: `Generate a long random value for ${KEY} in apps/monolith/.env.`,
      },
    ];
  }
  return [{ id: ID, level: 'ok', message: `${KEY} is set in apps/monolith/.env` }];
}

export const checkAuthSecret: Check = async (ctx) => {
  const authDir = join(ctx.projectDir, 'apps', 'microservices', 'auth');
  try {
    if (!(await stat(authDir)).isDirectory()) return [];
  } catch {
    return [];
  }
  if (ctx.blueprint.architecture === 'monolith') return checkMonolithSecret(ctx.projectDir);
  const api = await readEnv(join(ctx.projectDir, 'apps', 'api'));
  const auth = await readEnv(authDir);
  if (api === null || auth === null) return []; // the env check reports missing files
  const a = api.get(KEY) ?? '';
  const b = auth.get(KEY) ?? '';
  const results: CheckResult[] = [];
  if (a === '' || b === '') {
    results.push({
      id: ID,
      level: 'warn',
      message: `${KEY} is empty in ${a === '' ? 'apps/api/.env' : ''}${a === '' && b === '' ? ' and ' : ''}${b === '' ? 'apps/microservices/auth/.env' : ''}; set it before production`,
      hint: `Generate a long random value and use the same ${KEY} in both files.`,
    });
  } else if (a !== b) {
    results.push({
      id: ID,
      level: 'warn',
      message: `${KEY} differs between apps/api/.env and apps/microservices/auth/.env: the values must match`,
      hint: `Copy the value from one file into the other.`,
    });
  } else {
    results.push({
      id: ID,
      level: 'ok',
      message: `${KEY} matches in the gateway and the auth service`,
    });
  }
  return results;
};
