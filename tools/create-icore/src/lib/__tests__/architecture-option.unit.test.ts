import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as clack from '@clack/prompts';
import { architectureOf, validateOptions } from '../options.js';
import type { CreateIcoreOptions } from '../options.js';
import { validateConfig } from '../config.js';
import { collectOptions, parseFlags } from '../prompts.js';

vi.mock('@clack/prompts', async (orig) => {
  const actual = await orig<typeof import('@clack/prompts')>();
  return {
    ...actual,
    intro: vi.fn(),
    note: vi.fn(),
    log: { ...actual.log, warn: vi.fn(), info: vi.fn() },
    select: vi.fn(),
    text: vi.fn(),
    confirm: vi.fn(),
  };
});

const base: CreateIcoreOptions = {
  projectName: 'test',
  targetDir: '/tmp/test',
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

const FLAGS = [
  'my-app',
  '--host=node',
  '--architecture=monolith',
  '--auth=supabase',
  '--db=supabase',
  '--upload=supabase',
  '--payment=none',
  '--jobs=none',
  '--ai=none',
  '--example=notes',
  '--api=rest',
  '--ui=antd',
  '--transport=tcp',
  '--session=memory',
  '--package-manager=yarn',
  '--no-git',
  '--no-install',
];

beforeEach(() => {
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => {
      throw new Error('offline');
    }),
  );
});

afterEach(() => {
  vi.clearAllMocks();
  vi.unstubAllGlobals();
});

describe('architectureOf', () => {
  it('defaults to microservices', () => {
    expect(architectureOf(base)).toBe('microservices');
    expect(architectureOf({ architecture: 'monolith' })).toBe('monolith');
  });
});

describe('validateOptions architecture conflicts', () => {
  it('has no conflicts by default or for a hostable monolith', () => {
    expect(validateOptions(base).conflicts).toEqual([]);
    expect(validateOptions({ ...base, architecture: 'monolith' }).conflicts).toEqual([]);
  });

  it('cloudflare + monolith falls back to microservices', () => {
    const r = validateOptions({
      ...base,
      host: 'cloudflare',
      dbProvider: 'd1',
      upload: 'r2',
      transport: 'local',
      session: 'durable-object',
      architecture: 'monolith',
    });
    expect(r.errors).toEqual([]);
    expect(r.conflicts).toHaveLength(1);
    expect(r.conflicts[0]).toMatch(/cloudflare/i);
    expect(r.corrected.architecture).toBe('microservices');
  });

  it('monolith with nothing to host falls back to microservices', () => {
    const r = validateOptions({
      ...base,
      authProvider: 'none',
      dbProvider: 'none',
      upload: 'none',
      example: 'none',
      architecture: 'monolith',
    });
    expect(r.conflicts).toHaveLength(1);
    expect(r.corrected.architecture).toBe('microservices');
  });

  it('monolith + broker transport with no payment/jobs/ai keeps the value and warns', () => {
    const r = validateOptions({ ...base, transport: 'nats', architecture: 'monolith' });
    expect(r.conflicts).toHaveLength(1);
    expect(r.conflicts[0]).toMatch(/crosses no boundary until a service is split/);
    expect(r.corrected.architecture).toBe('monolith');
    expect(r.corrected.transport).toBe('nats');
  });

  it('a broker transport is fine when jobs, payment or ai are chosen', () => {
    const r = validateOptions({
      ...base,
      transport: 'redis',
      jobs: 'bullmq',
      architecture: 'monolith',
    });
    expect(r.conflicts).toEqual([]);
  });

  it('microservices never conflicts', () => {
    expect(validateOptions({ ...base, transport: 'nats' }).conflicts).toEqual([]);
  });
});

describe('architecture flag and config', () => {
  it('parses both values', () => {
    expect(parseFlags(['x', '--architecture=monolith']).architecture).toBe('monolith');
    expect(parseFlags(['x', '--architecture=microservices']).architecture).toBe('microservices');
  });

  it('rejects an unknown value listing the allowed ones', async () => {
    await expect(
      collectOptions({
        argv: ['my-app', '--architecture=foo', '--yes'],
        cwd: '.',
        nonInteractive: true,
      }),
    ).rejects.toThrow(/microservices, monolith/);
  });

  it('round trips through the config', () => {
    expect(validateConfig({ architecture: 'monolith' })).toEqual({ architecture: 'monolith' });
    expect(() => validateConfig({ architecture: 'x' })).toThrow(/microservices, monolith/);
  });
});

describe('collectOptions architecture', () => {
  it('--yes defaults to microservices', async () => {
    const opts = await collectOptions({
      argv: ['my-app', '--yes'],
      cwd: '.',
      nonInteractive: true,
    });
    expect(opts.architecture).toBe('microservices');
  });

  it('asks the question on a Node host only', async () => {
    vi.mocked(clack.select).mockResolvedValue('microservices');
    await collectOptions({ argv: ['my-app', '--yes', '--host=node'], cwd: '.' });
    expect(clack.select).not.toHaveBeenCalled();
    const missing = collectOptions({
      argv: ['my-app', '--host=node'],
      cwd: '.',
      nonInteractive: true,
    });
    await expect(missing).rejects.toThrow(/--architecture/);
    const cf = collectOptions({
      argv: [
        'my-app',
        '--host=cloudflare',
        '--auth=supabase',
        '--upload=r2',
        '--ui=shadcn',
        '--session=durable-object',
        '--example=notes',
        '--yes',
      ],
      cwd: '.',
    });
    await expect(cf).resolves.toMatchObject({ architecture: 'microservices' });
  });

  it('non-interactive conflict without --yes fails naming --yes', async () => {
    const argv = FLAGS.map((a) => (a === '--transport=tcp' ? '--transport=nats' : a));
    await expect(collectOptions({ argv, cwd: '.', nonInteractive: true })).rejects.toThrow(/--yes/);
  });

  it('non-interactive conflict with --yes continues and keeps the value', async () => {
    const argv = [...FLAGS.map((a) => (a === '--transport=tcp' ? '--transport=nats' : a)), '--yes'];
    const opts = await collectOptions({ argv, cwd: '.', nonInteractive: true });
    expect(opts.architecture).toBe('monolith');
  });

  it('--yes applies the corrected architecture of an ignoring conflict', async () => {
    const argv = [
      ...FLAGS.map((a) => (a === '--host=node' ? '--host=cloudflare' : a)),
      '--yes',
    ].filter(
      (a) =>
        !a.startsWith('--db=') &&
        !a.startsWith('--upload=') &&
        !a.startsWith('--transport') &&
        !a.startsWith('--session'),
    );
    const opts = await collectOptions({
      argv: [...argv, '--db=d1', '--upload=r2'],
      cwd: '.',
      nonInteractive: true,
    });
    expect(opts.architecture).toBe('microservices');
  });

  it('interactive: confirming continues, declining stops', async () => {
    const argv = FLAGS.map((a) => (a === '--transport=tcp' ? '--transport=nats' : a));
    vi.mocked(clack.confirm).mockResolvedValue(true);
    await expect(collectOptions({ argv, cwd: '.' })).resolves.toMatchObject({
      architecture: 'monolith',
    });
    vi.mocked(clack.confirm).mockResolvedValue(false);
    await expect(collectOptions({ argv, cwd: '.' })).rejects.toThrow(/cancel|declin/i);
  });
});
