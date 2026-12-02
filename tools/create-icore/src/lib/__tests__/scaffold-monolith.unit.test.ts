import { describe, expect, it } from 'vitest';
import { access, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { scaffold } from '../scaffold.js';
import type { CreateIcoreOptions } from '../options.js';

// Real snapshot (`templates/`, refreshed by the `test` target's snapshot-templates dependency).
const here = dirname(fileURLToPath(import.meta.url));
const templatesDir = resolve(here, '../../../templates');

const base: CreateIcoreOptions = {
  projectName: 'mono-app',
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
  architecture: 'monolith',
  packageManager: 'yarn',
  initGit: false,
  install: false,
};

const exists = (p: string) =>
  access(p).then(
    () => true,
    () => false,
  );

// Local tool state the snapshot copies from a developer's working tree (see the REST golden test).
const LOCAL_ARTEFACT = /(^|\/)(\.claude-flow|\.swarm|\.tanstack)(\/|$)|(^|\/)ruvector\.db$/;
const byCodePoint = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

async function walk(dir: string, root = dir, out: string[] = []): Promise<string[]> {
  for (const e of await readdir(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) {
      out.push(`${relative(root, p)}/`);
      await walk(p, root, out);
    } else out.push(relative(root, p));
  }
  return out;
}

async function gen<T>(
  over: Partial<CreateIcoreOptions>,
  use: (dir: string) => Promise<T>,
): Promise<T> {
  const tmp = await mkdtemp(join(tmpdir(), 'icore-monolith-'));
  const dir = join(tmp, 'mono-app');
  try {
    await scaffold({ ...base, ...over, targetDir: dir }, templatesDir);
    return await use(dir);
  } finally {
    await rm(tmp, { recursive: true, force: true });
  }
}

const hostedApps = (dir: string) => readFile(join(dir, 'apps/monolith/src/hosted-apps.ts'), 'utf8');

describe('scaffold --architecture=monolith', () => {
  it('ships apps/monolith next to the gateway and every chosen microservice', async () => {
    await gen({}, async (dir) => {
      expect(await exists(join(dir, 'apps/monolith/src/main.ts'))).toBe(true);
      expect(await exists(join(dir, 'apps/api'))).toBe(true);
      for (const ms of ['auth', 'upload', 'notes']) {
        expect(await exists(join(dir, `apps/microservices/${ms}`)), ms).toBe(true);
      }
      const hosted = await hostedApps(dir);
      expect(hosted).toContain("prefix: 'AUTH'");
      expect(hosted).toContain("prefix: 'UPLOAD'");
      expect(hosted).toContain("prefix: 'NOTES'");
    });
  }, 120_000);

  it('ships no maintainer-only test under apps/monolith', async () => {
    await gen({ dbProvider: 'none', upload: 'none', example: 'none' }, async (dir) => {
      expect(await exists(join(dir, 'apps/monolith/src/main.ts'))).toBe(true);
      expect(await exists(join(dir, 'apps/monolith/src/__tests__'))).toBe(false);
    });
  }, 120_000);

  it('hosts only the chosen features: auth alone lists no upload or notes module', async () => {
    await gen({ dbProvider: 'none', upload: 'none', example: 'none' }, async (dir) => {
      const hosted = await hostedApps(dir);
      expect(hosted).toContain("prefix: 'AUTH'");
      expect(hosted).not.toMatch(/UPLOAD|NOTES|UploadMs|NotesMs/);
      expect(hosted).not.toContain('microservices/upload');
      expect(hosted).not.toContain('microservices/notes');
      expect(await exists(join(dir, 'apps/microservices/upload'))).toBe(false);
      expect(await exists(join(dir, 'libs/shared/src/transport.ts'))).toBe(true);
    });
  }, 120_000);

  it('hosts upload alone when auth is off', async () => {
    await gen({ authProvider: 'none', dbProvider: 'none', example: 'none' }, async (dir) => {
      const hosted = await hostedApps(dir);
      expect(hosted).toContain("prefix: 'UPLOAD'");
      expect(hosted).not.toMatch(/AUTH|NOTES/);
    });
  }, 120_000);

  it('keeps the graphql alias in the monolith vitest config only when the gateway serves GraphQL', async () => {
    const vitest = (dir: string) => readFile(join(dir, 'apps/monolith/vitest.config.mts'), 'utf8');
    // A rest project has no `graphql` package: the alias would break Nx's project graph
    // ("Cannot find module 'graphql'", found by the install smoke).
    await gen({ api: 'rest' }, async (dir) => {
      expect(await vitest(dir)).not.toMatch(/graphql|createRequire/);
    });
    await gen({ api: 'graphql' }, async (dir) => {
      expect(await vitest(dir)).toMatch(/graphql/);
    });
  }, 120_000);

  it('a default scaffold has no apps/monolith', async () => {
    await gen({ architecture: undefined }, async (dir) => {
      expect(await exists(join(dir, 'apps/monolith'))).toBe(false);
    });
  }, 120_000);

  it('a --host=cloudflare scaffold has no apps/monolith', async () => {
    await gen(
      {
        architecture: undefined,
        host: 'cloudflare',
        dbProvider: 'd1',
        upload: 'r2',
        transport: 'local',
        session: 'durable-object',
      },
      async (dir) => {
        expect(await exists(join(dir, 'apps/monolith'))).toBe(false);
        expect(await exists(join(dir, 'apps/worker'))).toBe(true);
      },
    );
  }, 120_000);
});

// Golden file lists of two monolith feature sets. Regenerate (and review the diff by eye) with
// `ICORE_UPDATE_GOLDEN=1 yarn nx test create-icore -- scaffold-monolith`.
const GOLDEN: { fixture: string; over: Partial<CreateIcoreOptions> }[] = [
  { fixture: 'monolith-full-shadcn', over: {} },
  {
    fixture: 'monolith-minimal-shadcn',
    over: { dbProvider: 'none', upload: 'none', example: 'none' },
  },
];

describe.each(GOLDEN.map((g) => [g.fixture, g] as const))('monolith golden %s', (_n, g) => {
  it('equals the golden file and directory lists', async () => {
    await gen(g.over, async (dir) => {
      const all = (await walk(dir)).filter((f) => !LOCAL_ARTEFACT.test(f));
      const files = all.filter((f) => !f.endsWith('/')).sort(byCodePoint);
      const dirs = all
        .filter((f) => f.endsWith('/'))
        .map((d) => d.slice(0, -1))
        .sort(byCodePoint);
      const file = (suffix: string) => join(here, `fixtures/${g.fixture}${suffix}`);
      if (process.env['ICORE_UPDATE_GOLDEN']) {
        await writeFile(file('.txt'), `${files.join('\n')}\n`);
        await writeFile(file('.dirs.txt'), `${dirs.join('\n')}\n`);
      }
      const lines = async (suffix: string) =>
        (await readFile(file(suffix), 'utf8')).split('\n').filter(Boolean);
      expect(files).toEqual(await lines('.txt'));
      expect(dirs).toEqual(await lines('.dirs.txt'));
      expect(files).toContain('apps/monolith/src/main.ts');
      expect(all.some((f) => f.startsWith('apps/monolith/src/__tests__'))).toBe(false);
    });
  }, 120_000);
});
