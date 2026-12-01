import { describe, expect, it } from 'vitest';
import { mkdtemp, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { scaffold } from '../scaffold.js';
import type { CreateIcoreOptions, UiLibrary } from '../options.js';

// Real snapshot: the bug lived in the template files themselves (antd=4201, mui=4202 are
// monorepo-only ports for parallel e2e), so a fake fixture could not prove the fix.
const realTemplatesDir = resolve(dirname(fileURLToPath(import.meta.url)), '../../../templates');

const base: CreateIcoreOptions = {
  projectName: 'port-app',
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

describe.each(['shadcn', 'mui', 'antd'] as UiLibrary[])(
  'generated client dev port (ui=%s)',
  (ui) => {
    it('serves on 4200 so it matches CLIENT_ORIGIN in apps/api/.env', async () => {
      const outDir = join(await mkdtemp(join(tmpdir(), 'icore-port-')), 'port-app');
      await scaffold({ ...base, ui, targetDir: outDir }, realTemplatesDir);

      const vite = await readFile(join(outDir, 'apps/client/vite.config.mts'), 'utf8');
      expect(vite).toContain('commonServer(4200)');
      expect(vite).toMatch(/preview:\s*\{\s*port:\s*4200/);
      expect(vite).not.toMatch(/420[12]/);

      const env = await readFile(join(outDir, 'apps/api/.env'), 'utf8');
      expect(env).toContain('CLIENT_ORIGIN=http://localhost:4200');
    }, 120_000);
  },
);
