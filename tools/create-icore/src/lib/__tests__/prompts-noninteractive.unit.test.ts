import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as clack from '@clack/prompts';
import { collectOptions, parseFlags } from '../prompts.js';

// No network, no real prompts: the contract under test is "never wait on a TTY that is not there".
vi.mock('@clack/prompts', async (orig) => {
  const actual = await orig<typeof import('@clack/prompts')>();
  return {
    ...actual,
    intro: vi.fn(),
    note: vi.fn(),
    select: vi.fn(),
    text: vi.fn(),
    confirm: vi.fn(),
  };
});

const FULL = [
  'my-app',
  '--host=node',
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

describe('parseFlags --yes', () => {
  it('reads --yes', () => {
    expect(parseFlags(['my-app', '--yes']).yes).toBe(true);
  });

  it('reads -y and does not mistake it for the project name', () => {
    const f = parseFlags(['-y', 'my-app']);
    expect(f.yes).toBe(true);
    expect(f.projectName).toBe('my-app');
  });
});

describe('collectOptions without a TTY', () => {
  it('fails listing every missing flag, and never opens a prompt', async () => {
    await expect(
      collectOptions({
        argv: ['my-app', '--auth=supabase', '--ui=antd'],
        cwd: '.',
        nonInteractive: true,
      }),
    ).rejects.toThrow(
      /--host.*--db.*--upload.*--payment.*--jobs.*--ai.*--example.*--api.*--transport.*--session/s,
    );
    expect(clack.select).not.toHaveBeenCalled();
    expect(clack.confirm).not.toHaveBeenCalled();
  });

  it('points at --yes in the error', async () => {
    await expect(
      collectOptions({ argv: ['my-app'], cwd: '.', nonInteractive: true }),
    ).rejects.toThrow(/--yes/);
  });

  it('requires a project name', async () => {
    await expect(
      collectOptions({ argv: ['--yes'], cwd: '.', nonInteractive: true }),
    ).rejects.toThrow(/project name/i);
    expect(clack.text).not.toHaveBeenCalled();
  });

  it('succeeds with every flag given', async () => {
    const opts = await collectOptions({ argv: FULL, cwd: '.', nonInteractive: true });
    expect(opts).toMatchObject({ projectName: 'my-app', ui: 'antd', session: 'memory' });
    expect(clack.select).not.toHaveBeenCalled();
  });

  it('--yes fills the gaps with defaults', async () => {
    const opts = await collectOptions({
      argv: ['my-app', '--yes'],
      cwd: '.',
      nonInteractive: true,
    });
    expect(opts).toMatchObject({
      host: 'node',
      authProvider: 'supabase',
      dbProvider: 'supabase',
      upload: 'supabase',
      payment: 'none',
      jobs: 'none',
      ai: 'none',
      example: 'notes',
      api: 'rest',
      ui: 'shadcn',
      transport: 'tcp',
      session: 'redis',
      initGit: true,
      install: true,
    });
    expect(clack.select).not.toHaveBeenCalled();
    expect(clack.confirm).not.toHaveBeenCalled();
  });

  it('--yes keeps explicit flags over defaults', async () => {
    const opts = await collectOptions({
      argv: ['my-app', '--yes', '--ui=mui', '--auth=none'],
      cwd: '.',
      nonInteractive: true,
    });
    expect(opts).toMatchObject({ ui: 'mui', authProvider: 'none', dbProvider: 'none' });
  });
});

describe('collectOptions --yes in an interactive terminal', () => {
  it('skips prompts too', async () => {
    const opts = await collectOptions({ argv: ['my-app', '--yes'], cwd: '.' });
    expect(opts.ui).toBe('shadcn');
    expect(clack.select).not.toHaveBeenCalled();
  });
});

describe('--local preset', () => {
  it('parseFlags reads --local without consuming the next argument', () => {
    const f = parseFlags(['--local', 'my-app']);
    expect(f.local).toBe(true);
    expect(f.projectName).toBe('my-app');
  });

  it('selects postgres auth + db and MinIO uploads, never opening a prompt', async () => {
    const o = await collectOptions({
      argv: ['my-app', '--local', '--yes', '--no-git', '--no-install'],
      cwd: '.',
    });
    expect([o.authProvider, o.dbProvider, o.upload]).toEqual(['postgres', 'postgres', 'minio']);
    expect(clack.select).not.toHaveBeenCalled();
  });

  it('lets an explicit flag win over the preset', async () => {
    const o = await collectOptions({
      argv: ['my-app', '--local', '--upload=none', '--yes', '--no-git', '--no-install'],
      cwd: '.',
    });
    expect([o.authProvider, o.dbProvider, o.upload]).toEqual(['postgres', 'postgres', 'none']);
  });

  it('is ignored on Cloudflare (no Postgres or MinIO there)', async () => {
    const o = await collectOptions({
      argv: ['my-app', '--local', '--host=cloudflare', '--yes', '--no-git', '--no-install'],
      cwd: '.',
    });
    expect(o.authProvider).not.toBe('postgres');
    expect(o.upload).not.toBe('minio');
  });
});
