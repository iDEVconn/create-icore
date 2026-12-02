import { readFile } from 'node:fs/promises';
import { basename, dirname, join, relative } from 'node:path';
import { envDirs, isPlaceholder, parseEnv, readEnv } from './env-parse.js';
import { whereToFind } from '../../lib/credential-hints.js';
import type { Check, CheckResult } from '../types.js';

/**
 * Microservices that load their own `.env` and then fall back to the root `.env`, so a missing
 * service `.env` is expected (the scaffold writes none). `jobs`:
 * apps/microservices/jobs/src/app/app.module.ts:10-13 (`envFilePath: [jobs/.env, root .env]`).
 */
const ROOT_ENV_FALLBACK_SERVICES: readonly string[] = ['jobs'];

function readsRootEnv(projectDir: string, dir: string): boolean {
  return (
    relative(projectDir, dirname(dir)) === join('apps', 'microservices') &&
    ROOT_ENV_FALLBACK_SERVICES.includes(basename(dir))
  );
}

export const checkEnvFiles: Check = async (ctx) => {
  const results: CheckResult[] = [];
  for (const dir of await envDirs(ctx.projectDir)) {
    const rel = relative(ctx.projectDir, dir) || '.';
    const label = rel === '.' ? '.env' : `${rel}/.env`;
    const env = await readEnv(dir);
    if (env === null && readsRootEnv(ctx.projectDir, dir)) {
      results.push({
        id: 'env',
        level: 'ok',
        message: `${rel} has no .env of its own and reads the root .env`,
      });
      continue;
    }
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
        hint: [
          `Set real values in ${label} for the features you use.`,
          ...bad.flatMap((k) => {
            const where = whereToFind(k, ctx.blueprint);
            return where ? [`${k}: ${where}`] : [];
          }),
        ].join('\n'),
      });
    }
  }
  return results;
};
