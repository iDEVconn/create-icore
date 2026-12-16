import { join } from 'node:path';
import { readEnv } from './env-parse.js';
import type { Check, CheckResult } from '../types.js';

const ID = 'monolith-env';
/** The services the monolith hosts in-process; their own `.env` is the split-ready stub. */
const HOSTED = ['auth', 'upload', 'notes'] as const;
const MONOLITH_ENV = 'apps/monolith/.env';

/**
 * Warns when a key set in `apps/monolith/.env` has a different non-empty value in a hosted
 * service's own `.env`. The monolith reads only its own file; the service file matters the day
 * the service is split out, because it then reads its own `.env`. Values are never printed
 * (even a harmless-looking key such as MONGODB_URI can embed credentials). A differing
 * MONGODB_URI is expected for `--auth=mongodb`: per-service database names collapse into one
 * value in the monolith env (the first file wins), so the warning is informational about a split.
 */
export const checkMonolithEnv: Check = async (ctx) => {
  if (ctx.blueprint.architecture !== 'monolith') return [];
  const mono = await readEnv(join(ctx.projectDir, 'apps', 'monolith'));
  if (mono === null) return [];
  const results: CheckResult[] = [];
  for (const name of HOSTED) {
    const path = `apps/microservices/${name}/.env`;
    const env = await readEnv(join(ctx.projectDir, 'apps', 'microservices', name));
    if (env === null) continue;
    for (const [key, value] of mono) {
      const other = env.get(key);
      if (value === '' || other === undefined || other === '' || other === value) continue;
      results.push({
        id: ID,
        level: 'warn',
        message: `${key} differs between ${MONOLITH_ENV} and ${path}`,
        hint: `The monolith reads ${MONOLITH_ENV}; after splitting ${name} out it reads ${path} instead. Make the values agree or remove the key from one file. A differing MONGODB_URI is expected for --auth=mongodb (per-service database names collapse in the monolith env).`,
      });
    }
  }
  if (results.length === 0) {
    results.push({
      id: ID,
      level: 'ok',
      message: `${MONOLITH_ENV} agrees with the hosted services' .env files`,
    });
  }
  return results;
};
