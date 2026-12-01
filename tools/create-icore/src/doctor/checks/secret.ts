import { stat } from 'node:fs/promises';
import { join } from 'node:path';
import { readEnv } from './env-parse.js';
import type { Check, CheckResult } from '../types.js';

const ID = 'auth-secret';
const KEY = 'AUTH_TCP_SECRET';

export const checkAuthSecret: Check = async (ctx) => {
  const authDir = join(ctx.projectDir, 'apps', 'microservices', 'auth');
  try {
    if (!(await stat(authDir)).isDirectory()) return [];
  } catch {
    return [];
  }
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
