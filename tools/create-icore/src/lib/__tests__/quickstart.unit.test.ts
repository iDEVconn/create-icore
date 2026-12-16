import { mkdtemp, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { renderQuickstart, writeQuickstart } from '../quickstart.js';
import type { CreateIcoreOptions } from '../options.js';

const hosted = {
  authProvider: 'supabase',
  dbProvider: 'supabase',
  upload: 'supabase',
  ui: 'shadcn',
  jobs: 'none',
  packageManager: 'yarn',
  install: true,
} as CreateIcoreOptions;
const local = {
  ...hosted,
  authProvider: 'postgres',
  dbProvider: 'postgres',
  upload: 'minio',
} as CreateIcoreOptions;

describe('renderQuickstart', () => {
  it('local providers: start the compose services, then dev, no credentials step', () => {
    const md = renderQuickstart(local);
    expect(md).toContain('docker compose up -d postgres redis minio minio-bucket');
    expect(md.indexOf('docker compose')).toBeLessThan(md.indexOf('yarn dev'));
    expect(md).toContain('register the first account');
    expect(md).not.toMatch(/^\d+\. Fill in the credentials/m);
  });

  it('hosted providers: credentials step with SETUP.md and doctor before dev', () => {
    const md = renderQuickstart(hosted);
    expect(md).toContain('[`docs/SETUP.md`](./SETUP.md)');
    expect(md.indexOf('SETUP.md')).toBeLessThan(md.indexOf('yarn dev'));
    expect(md).toContain('docker compose up -d redis');
  });

  it('adds an install step only when the scaffold did not install', () => {
    expect(renderQuickstart(hosted)).not.toContain('yarn install');
    expect(renderQuickstart({ ...hosted, install: false })).toMatch(/1\. Install dependencies/);
  });

  it('API-only: points at Swagger; auth=none: no registration', () => {
    expect(renderQuickstart({ ...hosted, ui: 'none' })).toContain('localhost:3001/api/docs');
    const none = renderQuickstart({ ...hosted, authProvider: 'none', session: 'memory' });
    expect(none).not.toContain('register');
    expect(none).not.toContain('docker compose');
  });

  it('numbers the steps consecutively', () => {
    const nums = [...renderQuickstart(local).matchAll(/^(\d+)\. /gm)].map((m) => Number(m[1]));
    expect(nums).toEqual(nums.map((_, i) => i + 1));
  });
});

describe('writeQuickstart', () => {
  it('writes docs/QUICKSTART.md', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'icore-qs-'));
    await writeQuickstart(dir, local);
    expect(await readFile(join(dir, 'docs/QUICKSTART.md'), 'utf8')).toContain('# Quickstart');
  });
});

describe('renderQuickstart — SETUP.md link', () => {
  it('links SETUP.md only when it is written', () => {
    expect(renderQuickstart(local)).not.toContain('SETUP.md');
    expect(renderQuickstart(hosted).match(/SETUP\.md/g)?.length).toBeGreaterThan(1);
  });
});
