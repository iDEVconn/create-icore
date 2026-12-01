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
    const bad: string[] = [];
    for (const [key, exampleValue] of example) {
      if (exampleValue === '') continue;
      const value = env.get(key);
      if (value === undefined) continue; // not applicable: the generator removed it
      if (value === '' || isPlaceholder(value)) bad.push(key);
    }
    if (bad.length === 0) {
      results.push({ id: 'env', level: 'ok', message: `${label} is filled in` });
    } else {
      const shown = bad.slice(0, 5).join(', ');
      const more = bad.length > 5 ? ` and ${bad.length - 5} more` : '';
      results.push({
        id: 'env',
        level: 'warn',
        message: `${label}: ${bad.length} key(s) are empty or still placeholders: ${shown}${more}`,
        hint: `Set real values in ${label} for the features you use.`,
      });
    }
  }
  return results;
};
