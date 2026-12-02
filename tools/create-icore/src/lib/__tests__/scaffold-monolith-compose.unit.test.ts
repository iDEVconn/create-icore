import { describe, expect, it } from 'vitest';
import { access, copyFile, mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as yaml from 'js-yaml';
import { scaffold } from '../scaffold.js';
import { rewriteComposeArchitecture } from '../scaffold-env.js';
import type { CreateIcoreOptions } from '../options.js';

// Real snapshot (`templates/`, refreshed by the `test` target's snapshot-templates dependency).
const here = dirname(fileURLToPath(import.meta.url));
const templatesDir = resolve(here, '../../../templates');
const repoCompose = resolve(here, '../../../../../docker-compose.yml');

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

interface ComposeService {
  profiles?: string[];
  build?: { dockerfile?: string };
  env_file?: string;
  ports?: string[];
  environment?: Record<string, unknown>;
  depends_on?: Record<string, { condition: string }>;
}
type Compose = { services: Record<string, ComposeService> };

const exists = (p: string) =>
  access(p).then(
    () => true,
    () => false,
  );

async function gen<T>(
  over: Partial<CreateIcoreOptions>,
  use: (dir: string, raw: string) => Promise<T>,
): Promise<T> {
  const tmp = await mkdtemp(join(tmpdir(), 'icore-monolith-compose-'));
  const dir = join(tmp, 'mono-app');
  try {
    await scaffold({ ...base, ...over, targetDir: dir }, templatesDir);
    return await use(dir, await readFile(join(dir, 'docker-compose.yml'), 'utf8'));
  } finally {
    await rm(tmp, { recursive: true, force: true });
  }
}

const parse = (raw: string) => yaml.load(raw) as Compose;

/** A service that must exist; fails the test with its name otherwise. */
function svc(compose: Compose, name: string): ComposeService {
  const service = compose.services[name];
  if (!service) throw new Error(`no compose service ${name}`);
  return service;
}

describe('monolith docker-compose', () => {
  it('parses as YAML and runs the monolith by default, built from Dockerfile.monolith', async () => {
    await gen({}, async (dir, raw) => {
      const mono = svc(parse(raw), 'monolith');
      expect(mono.profiles).toBeUndefined();
      expect(mono.build?.dockerfile).toBe('Dockerfile.monolith');
      expect(mono.env_file).toBe('.env.docker');
      expect(mono.ports).toEqual(['3001:3001']);
      expect(mono.depends_on?.['redis']).toEqual({ condition: 'service_healthy' });
      expect(mono.environment?.['SESSION_REDIS_URL']).toBe('redis://redis:6379');
      expect(await exists(join(dir, 'Dockerfile.monolith'))).toBe(true);
    });
  }, 120_000);

  it('puts the gateway and the hosted services (auth, upload) behind profile `services`', async () => {
    await gen({}, async (_dir, raw) => {
      const compose = parse(raw);
      for (const name of ['gateway', 'auth', 'upload']) {
        expect(svc(compose, name).profiles, name).toEqual(['services']);
      }
      for (const name of ['postgres', 'redis', 'minio']) {
        expect(svc(compose, name).profiles, name).toBeUndefined();
      }
    });
  }, 120_000);

  it('keeps payment, jobs and ai out of the profile: they stay separate processes the monolith calls', async () => {
    await gen({ payment: 'paypal', jobs: 'bullmq', ai: 'llm-router' }, async (_dir, raw) => {
      const compose = parse(raw);
      for (const name of ['payment', 'jobs', 'ai']) {
        expect(svc(compose, name).profiles, name).toBeUndefined();
      }
      const mono = svc(compose, 'monolith');
      expect(mono.environment?.['PAYMENT_HOST']).toBe('payment');
      expect(mono.environment?.['AI_HOST']).toBe('ai');
      expect(mono.environment?.['JOBS_REDIS_URL']).toBe('redis://redis:6379');
      expect(Object.keys(mono.depends_on ?? {})).toEqual(
        expect.arrayContaining(['redis', 'jobs', 'payment', 'ai']),
      );
    });
  }, 120_000);

  it('gives the monolith no transport for the services it hosts in process', async () => {
    for (const transport of ['tcp', 'redis', 'nats'] as const) {
      await gen({ transport }, async (_dir, raw) => {
        const mono = svc(parse(raw), 'monolith');
        const keys = Object.keys(mono.environment ?? {});
        expect(
          keys.filter((k) => /^(AUTH|UPLOAD|NOTES)_/.test(k)),
          transport,
        ).toEqual([]);
        expect(raw).not.toMatch(/(AUTH|UPLOAD|NOTES)_TRANSPORT: local/);
        expect(mono.depends_on?.['auth']).toBeUndefined();
        expect(mono.depends_on?.['upload']).toBeUndefined();
      });
    }
  }, 240_000);

  it('passes the in-network minio address to the monolith, which hosts upload', async () => {
    await gen({ upload: 'minio' }, async (_dir, raw) => {
      const mono = svc(parse(raw), 'monolith');
      expect(mono.environment?.['MINIO_ENDPOINT']).toBe('minio');
    });
  }, 120_000);

  it('--session=memory with nothing else on Redis: no redis dependency and no bare depends_on', async () => {
    await gen({ session: 'memory', jobs: 'none', transport: 'tcp' }, async (_dir, raw) => {
      const compose = parse(raw);
      expect(compose.services['redis']).toBeUndefined();
      const mono = svc(compose, 'monolith');
      expect(mono.depends_on).toBeUndefined();
      expect(mono.environment?.['SESSION_STORE']).toBe('memory');
      expect(raw).not.toMatch(/depends_on:\n(?! {6}\S)/);
    });
  }, 120_000);

  it('--session=memory with jobs=bullmq: the monolith still waits for redis (its JOBS_REDIS_URL)', async () => {
    await gen({ session: 'memory', jobs: 'bullmq', transport: 'redis' }, async (_dir, raw) => {
      const mono = svc(parse(raw), 'monolith');
      expect(mono.environment?.['SESSION_STORE']).toBe('memory');
      expect(mono.environment?.['SESSION_REDIS_URL']).toBeUndefined();
      expect(mono.environment?.['JOBS_REDIS_URL']).toBe('redis://redis:6379');
      expect(mono.depends_on?.['redis']).toEqual({ condition: 'service_healthy' });
    });
  }, 120_000);
});

describe('microservices docker-compose is unchanged', () => {
  it('rewriteComposeArchitecture leaves a microservices compose byte-identical', async () => {
    const tmp = await mkdtemp(join(tmpdir(), 'icore-monolith-compose-'));
    try {
      await copyFile(repoCompose, join(tmp, 'docker-compose.yml'));
      await rewriteComposeArchitecture(tmp, { ...base, architecture: 'microservices' });
      await rewriteComposeArchitecture(tmp, { ...base, architecture: undefined });
      expect(await readFile(join(tmp, 'docker-compose.yml'), 'utf8')).toBe(
        await readFile(repoCompose, 'utf8'),
      );
    } finally {
      await rm(tmp, { recursive: true, force: true });
    }
  });

  it('a default scaffold ships no monolith service, no profiles and no Dockerfile.monolith', async () => {
    await gen({ architecture: undefined }, async (dir, raw) => {
      expect(raw).not.toContain('monolith');
      expect(raw).not.toContain('profiles');
      expect(await exists(join(dir, 'Dockerfile.monolith'))).toBe(false);
    });
  }, 120_000);
});
