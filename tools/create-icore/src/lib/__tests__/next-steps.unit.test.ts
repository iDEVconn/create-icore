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
      '  yarn dev      # gateway + auth MS + upload MS + client',
      '  open http://localhost:4200',
      '  edit apps/microservices/auth/.env to plug in real supabase creds',
    ]);
  });

  it('keeps the microservices text for an API-only project without install', () => {
    expect(nextSteps({ ...base, ui: 'none', install: false, authProvider: 'none' })).toEqual([
      '  cd my-app',
      '  yarn install',
      '  yarn dev      # gateway + upload MS',
      '  open http://localhost:3001/api/docs',
    ]);
  });

  it('describes one process and points at apps/monolith/.env for a monolith', () => {
    const lines = nextSteps({ ...base, architecture: 'monolith', payment: 'paypal' });
    expect(lines).toContain(
      '  yarn dev      # one process: gateway + auth + upload + notes + payment MS + client',
    );
    expect(lines).toContain('  edit apps/monolith/.env to plug in real supabase creds');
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
