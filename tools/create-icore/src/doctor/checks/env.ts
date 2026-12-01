import { readFile } from 'node:fs/promises';
import { join, relative } from 'node:path';
import { envDirs, isPlaceholder, parseEnv, readEnv } from './env-parse.js';
import type { Check, CheckResult } from '../types.js';

export const checkEnvFiles: Check = async (ctx) => {
  const results: CheckResult[] = [];
  for (const dir of await envDirs(ctx.projectDir)) {
    const rel = relative(ctx.projectDir, dir) || '.';
    const label = rel === '.' ? '.env' : `${rel}/.env`;
    const env = await readEnv(dir);
    if (env === null) {
      results.push({
        id: 'env',
        level: 'error',
        message: `${label} is missing`,
        hint: `Copy ${label}.example to ${label} and fill it in.`,
      });
      continue;
    }
    const example = parseEnv(await readFile(join(dir, '.env.example'), 'utf8'));
    let bad = 0;
    for (const [key, exampleValue] of example) {
      if (exampleValue === '') continue;
      const value = env.get(key) ?? '';
      if (value === '' || isPlaceholder(value)) {
        bad++;
        results.push({
          id: 'env',
          level: 'warn',
          message: `${label}: ${key} is empty or still a placeholder`,
          hint: `Set a real value for ${key} in ${label}.`,
        });
      }
    }
    if (bad === 0) results.push({ id: 'env', level: 'ok', message: `${label} is filled in` });
  }
  return results;
};
