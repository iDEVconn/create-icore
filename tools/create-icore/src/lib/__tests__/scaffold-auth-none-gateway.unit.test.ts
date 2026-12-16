import { describe, expect, it } from 'vitest';
import { access, mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { scaffold } from '../scaffold.js';
import type { CreateIcoreOptions } from '../options.js';

// Real snapshot (`templates/`, refreshed by the `test` target's snapshot-templates dependency).
const here = dirname(fileURLToPath(import.meta.url));
const templatesDir = resolve(here, '../../../templates');

const base: CreateIcoreOptions = {
  projectName: 'none-app',
  targetDir: '',
  authProvider: 'none',
  dbProvider: 'none',
  upload: 'none',
  payment: 'none',
  jobs: 'none',
  ai: 'none',
  example: 'none',
  ui: 'none',
  api: 'rest',
  transport: 'tcp',
  session: 'memory',
  architecture: 'microservices',
  packageManager: 'yarn',
  initGit: false,
  install: false,
};

const exists = (p: string) =>
  access(p).then(
    () => true,
    () => false,
  );

async function gen<T>(
  over: Partial<CreateIcoreOptions>,
  use: (dir: string) => Promise<T>,
): Promise<T> {
  const tmp = await mkdtemp(join(tmpdir(), 'icore-none-gw-'));
  const dir = join(tmp, 'none-app');
  try {
    await scaffold({ ...base, ...over, targetDir: dir }, templatesDir);
    return await use(dir);
  } finally {
    await rm(tmp, { recursive: true, force: true });
  }
}

// An install-mode build failed with TS2307 (`cookie-parser`): the dependency is dropped without
// auth, but the shared gateway setup still imported it. Link-mode smoke hides this (it reuses the
// repo's node_modules), so pin it here.
describe('--auth=none gateway setup', () => {
  it('has no cookie parser import, call or dependency', async () => {
    await gen({}, async (dir) => {
      const setup = await readFile(join(dir, 'apps/api/src/configure-gateway.ts'), 'utf8');
      expect(setup).not.toMatch(/cookie/i);
      expect(setup).toContain('export function configureGateway');
      for (const pkg of ['package.json', 'apps/api/package.json']) {
        expect(await readFile(join(dir, pkg), 'utf8'), pkg).not.toContain('cookie-parser');
      }
      expect(
        await exists(join(dir, 'apps/api/src/__tests__/configure-gateway-cookies.unit.test.ts')),
      ).toBe(false);
    });
  });

  it('boots through the same entry as the full gateway (no overlay main.ts)', async () => {
    await gen({}, async (dir) => {
      const main = await readFile(join(dir, 'apps/api/src/main.ts'), 'utf8');
      expect(main).toContain('configureGateway(app)');
      expect(main).toContain("import 'reflect-metadata'");
    });
  });

  it('keeps the cookie parser in a project with auth', async () => {
    await gen(
      { authProvider: 'supabase', dbProvider: 'supabase', session: 'memory' },
      async (dir) => {
        const setup = await readFile(join(dir, 'apps/api/src/configure-gateway.ts'), 'utf8');
        expect(setup).toContain('cookieParser()');
      },
    );
  });
});
