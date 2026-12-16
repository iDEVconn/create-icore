import { describe, expect, it } from 'vitest';
import { gatewayEnvFileOf, nextSteps } from '../next-steps.js';
import type { CreateIcoreOptions } from '../options.js';

const base = {
  projectName: 'my-app',
  targetDir: '/x/my-app',
  authProvider: 'supabase',
  dbProvider: 'supabase',
  upload: 'supabase',
  payment: 'none',
  jobs: 'none',
  ai: 'none',
  example: 'notes',
  ui: 'shadcn',
  packageManager: 'yarn',
  install: true,
} as CreateIcoreOptions;

describe('nextSteps', () => {
  it('keeps the microservices text: one process per service, auth MS .env for creds', () => {
    expect(nextSteps(base)).toEqual([
      '  cd my-app',
      '  docker compose up -d redis',
      '  yarn dev      # gateway + auth MS + upload MS + client',
      '  open http://localhost:4200',
      '  fill in the credentials listed in docs/SETUP.md',
      '  npx @idevconn/create-icore doctor   # lists what is still empty',
    ]);
  });

  it('keeps the microservices text for an API-only project without install', () => {
    expect(nextSteps({ ...base, ui: 'none', install: false, authProvider: 'none' })).toEqual([
      '  cd my-app',
      '  yarn install',
      '  yarn dev      # gateway + upload MS',
      '  open http://localhost:3001/api/docs',
      '  fill in the credentials listed in docs/SETUP.md',
      '  npx @idevconn/create-icore doctor   # lists what is still empty',
    ]);
  });

  it('describes one process and points at apps/monolith/.env for a monolith', () => {
    const lines = nextSteps({ ...base, architecture: 'monolith', payment: 'paypal' });
    expect(lines).toContain(
      '  yarn dev      # one process: gateway + auth + upload + notes + payment MS + client',
    );
    expect(lines).toContain('  fill in the credentials listed in docs/SETUP.md');
    expect(lines.join('\n')).not.toContain('apps/microservices/auth/.env');
  });

  it('lists only the hosted services that exist', () => {
    const lines = nextSteps({
      ...base,
      architecture: 'monolith',
      authProvider: 'none',
      example: 'none',
      ui: 'none',
    });
    expect(lines).toContain('  yarn dev      # one process: gateway + upload');
    expect(lines.some((l) => l.includes('creds'))).toBe(false);
  });

  it('treats monolith on Cloudflare as the Worker layout (no monolith text)', () => {
    const lines = nextSteps({ ...base, architecture: 'monolith', host: 'cloudflare' });
    expect(lines.join('\n')).not.toContain('one process');
  });
});

describe('gatewayEnvFileOf', () => {
  it('is apps/api/.env by default and apps/monolith/.env for a monolith', () => {
    expect(gatewayEnvFileOf(base)).toBe('apps/api/.env');
    expect(gatewayEnvFileOf({ ...base, architecture: 'monolith' })).toBe('apps/monolith/.env');
  });
});

describe('nextSteps — local infrastructure', () => {
  const local = {
    ...base,
    authProvider: 'postgres',
    dbProvider: 'postgres',
    upload: 'minio',
  } as CreateIcoreOptions;

  it('starts postgres, redis and minio (with its bucket) before yarn dev, and asks for no creds', () => {
    const lines = nextSteps(local);
    expect(lines[1]).toBe('  docker compose up -d postgres redis minio minio-bucket');
    expect(lines[2]).toMatch(/yarn dev/);
    expect(lines.some((l) => l.includes('creds'))).toBe(false);
  });

  it('leaves out redis when the session lives in memory', () => {
    expect(nextSteps({ ...local, session: 'memory' })[1]).toBe(
      '  docker compose up -d postgres minio minio-bucket',
    );
  });

  it('names nothing to start for hosted providers without a session store', () => {
    expect(
      nextSteps({ ...base, authProvider: 'none', upload: 'none', session: 'memory' }).some((l) =>
        l.includes('docker compose'),
      ),
    ).toBe(false);
  });

  it('never prints a compose line on Cloudflare', () => {
    expect(
      nextSteps({ ...local, host: 'cloudflare' }).some((l) => l.includes('docker compose')),
    ).toBe(false);
  });
});
