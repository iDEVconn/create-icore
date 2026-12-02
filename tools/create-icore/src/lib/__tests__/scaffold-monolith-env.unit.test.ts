import { describe, expect, it } from 'vitest';
import { createHash } from 'node:crypto';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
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

async function gen<T>(
  over: Partial<CreateIcoreOptions>,
  use: (dir: string) => Promise<T>,
): Promise<T> {
  const tmp = await mkdtemp(join(tmpdir(), 'icore-monolith-env-'));
  const dir = join(tmp, 'mono-app');
  try {
    await scaffold({ ...base, ...over, targetDir: dir }, templatesDir);
    return await use(dir);
  } finally {
    await rm(tmp, { recursive: true, force: true });
  }
}

const read = (dir: string, rel: string) => readFile(join(dir, rel), 'utf8');
const scriptsOf = async (dir: string) =>
  (JSON.parse(await read(dir, 'package.json')) as { scripts: Record<string, string> }).scripts;
const monolithEnvs = async (dir: string) => [
  await read(dir, 'apps/monolith/.env.example'),
  await read(dir, 'apps/monolith/.env'),
];
const keysOf = (env: string) =>
  env
    .split('\n')
    .map((l) => /^([A-Z][A-Z0-9_]*)=/.exec(l)?.[1])
    .filter((k): k is string => k !== undefined);
const sha = (text: string) => createHash('sha256').update(text).digest('hex');

const SERVE = 'NX_DAEMON=false NX_ISOLATE_PLUGINS=false nx run-many -t serve';

describe('monolith root scripts', () => {
  it('`dev` serves the monolith, the client and the separate services only', async () => {
    await gen({ jobs: 'bullmq' }, async (dir) => {
      const scripts = await scriptsOf(dir);
      expect(scripts['dev']).toBe(`${SERVE} -p monolith,client,jobs`);
      const projects = (scripts['dev'] ?? '').split(' -p ')[1]?.split(',') ?? [];
      for (const hosted of ['api', 'auth', 'upload', 'notes']) {
        expect(projects).not.toContain(hosted);
      }
    });
  });

  it('`dev` names payment and ai-orchestrator when they exist, and no client without a UI', async () => {
    await gen({ ui: 'none', payment: 'paypal', ai: 'llm-router' }, async (dir) => {
      expect((await scriptsOf(dir))['dev']).toBe(`${SERVE} -p monolith,payment,ai-orchestrator`);
    });
  });

  it('`dev:services` is the classic command without the monolith', async () => {
    await gen({}, async (dir) => {
      expect((await scriptsOf(dir))['dev:services']).toBe(`${SERVE} --exclude=monolith`);
    });
  });

  it('a microservices project keeps the template scripts byte-identical and gains no script', async () => {
    const template = (
      JSON.parse(await readFile(join(templatesDir, 'package.json'), 'utf8')) as {
        scripts: Record<string, string>;
      }
    ).scripts;
    await gen({ architecture: 'microservices', jobs: 'bullmq' }, async (dir) => {
      const scripts = await scriptsOf(dir);
      expect(scripts).toEqual(template);
      expect(scripts['dev']).toBe(SERVE);
      expect(scripts).not.toHaveProperty('dev:services');
    });
  });
});

describe('apps/monolith env', () => {
  it('lists each shared key once and the gateway essentials', async () => {
    await gen({}, async (dir) => {
      for (const env of await monolithEnvs(dir)) {
        expect(env.match(/^SUPABASE_URL=/gm)).toHaveLength(1);
        const keys = keysOf(env);
        expect(keys.length).toBe(new Set(keys).size);
        for (const key of ['API_PORT', 'CLIENT_ORIGIN', 'AUTH_TCP_SECRET', 'SESSION_STORE']) {
          expect(keys, key).toContain(key);
        }
        expect(env).toMatch(/^SESSION_STORE=redis$/m);
        expect(env).toMatch(/^AUTH_PROVIDER=supabase$/m);
        expect(env).toMatch(/^STORAGE_PROVIDER=supabase$/m);
        expect(env).toMatch(/^DB_PROVIDER=supabase$/m);
      }
    });
  });

  it('follows --session=memory like the gateway env', async () => {
    await gen({ session: 'memory' }, async (dir) => {
      for (const env of await monolithEnvs(dir)) {
        expect(env).toMatch(/^SESSION_STORE=memory$/m);
        expect(env).not.toMatch(/^SESSION_REDIS_URL=/m);
      }
    });
  });

  it('never says `local` and carries no transport key of a hosted service', async () => {
    await gen({ transport: 'nats', jobs: 'bullmq' }, async (dir) => {
      for (const env of await monolithEnvs(dir)) {
        expect(env).not.toMatch(/=\s*['"]?local['"]?\s*$/m);
        for (const prefix of ['AUTH', 'UPLOAD', 'NOTES']) {
          expect(env).not.toMatch(
            new RegExp(`^(# )?${prefix}_(TRANSPORT|HOST|PORT|NATS_URL|REDIS_URL)=`, 'm'),
          );
        }
      }
    });
  });

  it('has PAYMENT_/AI_ keys only when those features are on', async () => {
    await gen({}, async (dir) => {
      for (const env of await monolithEnvs(dir)) {
        expect(env).not.toMatch(/^(# )?PAYMENT_/m);
        expect(env).not.toMatch(/^(# )?AI_/m);
      }
    });
    await gen({ payment: 'paypal', ai: 'llm-router' }, async (dir) => {
      for (const env of await monolithEnvs(dir)) {
        for (const key of [
          'PAYMENT_TRANSPORT',
          'PAYMENT_HOST',
          'PAYMENT_PORT',
          'AI_HOST',
          'AI_PORT',
        ]) {
          expect(env).toMatch(new RegExp(`^${key}=`, 'm'));
        }
        expect(env).toMatch(/^PAYMENT_TRANSPORT=tcp$/m);
      }
    });
  });

  it('only keys of the hosted features: no upload or notes keys without them', async () => {
    await gen({ upload: 'none', example: 'none' }, async (dir) => {
      for (const env of await monolithEnvs(dir)) {
        expect(env).toMatch(/^AUTH_PROVIDER=supabase$/m);
        expect(env).not.toMatch(/^STORAGE_PROVIDER=/m);
        expect(env).not.toMatch(/^SUPABASE_STORAGE_BUCKET=/m);
        expect(env).not.toMatch(/^DB_PROVIDER=/m);
      }
    });
  });

  it('is not generated for a microservices project', async () => {
    await gen({ architecture: 'microservices' }, async (dir) => {
      await expect(read(dir, 'apps/monolith/.env.example')).rejects.toThrow();
      await expect(read(dir, 'apps/monolith/.env')).rejects.toThrow();
    });
  });
});

describe('monolith README and AGENTS text', () => {
  it('describes one process and the dev:services split, not the hosted services as processes', async () => {
    await gen({ jobs: 'bullmq', payment: 'paypal' }, async (dir) => {
      for (const rel of ['README.md', 'AGENTS.md']) {
        const text = await read(dir, rel);
        expect(text, rel).toMatch(/one process/i);
        expect(text, rel).toContain('dev:services');
        expect(text, rel).toContain('apps/monolith/.env');
        for (const port of ['4001', '4002', '4004'])
          expect(text, `${rel} ${port}`).not.toContain(port);
      }
      const agents = await read(dir, 'AGENTS.md');
      expect(agents).toMatch(/payment\/.*separate process/);
      expect(agents).toMatch(/jobs\/.*separate process/);
    });
  });

  it('keeps the microservices project text byte-identical', async () => {
    await gen({ architecture: 'microservices', jobs: 'bullmq', payment: 'paypal' }, async (dir) => {
      expect(sha(await read(dir, 'README.md'))).toBe(
        'c7977f032b8eb4e23198ecbaf368a468fd0ae21c9149c4c30d4a72e4cc59abe6',
      );
      expect(sha(await read(dir, 'AGENTS.md'))).toBe(
        '39328b958f46e1e922de1d42eb1d102eee4c194999ffe6a14334f3c60b143b99',
      );
    });
  });
});
