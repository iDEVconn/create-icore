import { describe, expect, it } from 'vitest';
import { access, mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { scaffold } from '../scaffold.js';
import type { CreateIcoreOptions } from '../options.js';

// A generated project's own `yarn test` must pass with no Redis and no network. The Redis
// contract test downloads and compiles a Redis server through `redis-memory-server`, a
// devDependency the generated root package.json never had, so `shared:test` failed with
// "Cannot find package 'redis-memory-server'" in every fresh project.
const realTemplatesDir = resolve(dirname(fileURLToPath(import.meta.url)), '../../../templates');

const base: CreateIcoreOptions = {
  projectName: 'no-redis-test',
  targetDir: '',
  authProvider: 'supabase',
  dbProvider: 'supabase',
  upload: 'supabase',
  payment: 'none',
  jobs: 'none',
  ai: 'none',
  example: 'notes',
  ui: 'shadcn',
  api: 'rest',
  transport: 'tcp',
  session: 'redis',
  packageManager: 'yarn',
  initGit: false,
  install: false,
};

const exists = (p: string) =>
  access(p).then(
    () => true,
    () => false,
  );

describe.each([
  ['session=redis', { session: 'redis' }],
  ['session=memory', { session: 'memory' }],
  ['auth=none', { authProvider: 'none', dbProvider: 'none', upload: 'none' }],
] as const)('scaffold (%s)', (_label, over) => {
  it('does not ship the redis-memory-server based Redis tests', async () => {
    const outDir = join(await mkdtemp(join(tmpdir(), 'icore-noredis-')), 'p');
    await scaffold({ ...base, ...over, targetDir: outDir }, realTemplatesDir);

    for (const f of [
      'libs/shared/src/session/__tests__/redis-session-store.contract.integration.test.ts',
      'libs/shared/src/session/__tests__/redis-test-server.ts',
      'libs/shared/src/session/__tests__/redis-test-server.unit.test.ts',
      'libs/shared/src/session/__tests__/redis-session-store.race.integration.test.ts',
    ]) {
      expect(await exists(join(outDir, f)), f).toBe(false);
    }
  }, 120_000);
});
