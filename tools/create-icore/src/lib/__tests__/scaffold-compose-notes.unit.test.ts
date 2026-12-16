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
  projectName: 'compose-app',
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
  transport: 'redis',
  session: 'redis',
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

async function compose(over: Partial<CreateIcoreOptions>) {
  const tmp = await mkdtemp(join(tmpdir(), 'icore-compose-'));
  const dir = join(tmp, 'compose-app');
  try {
    await scaffold({ ...base, ...over, targetDir: dir }, templatesDir);
    return {
      file: await readFile(join(dir, 'docker-compose.yml'), 'utf8'),
      dockerfile: await exists(join(dir, 'Dockerfile.ms-notes')),
    };
  } finally {
    await rm(tmp, { recursive: true, force: true });
  }
}

// The gateway refuses to boot without NOTES_* transport env, so compose must run notes.
describe('docker-compose notes service', () => {
  it('runs notes next to auth and upload and points the gateway at it', async () => {
    const { file, dockerfile } = await compose({});
    expect(dockerfile).toBe(true);
    expect(file).toMatch(/\n {2}notes:\n[\s\S]*dockerfile: Dockerfile\.ms-notes/);
    expect(file).toContain('NOTES_TRANSPORT: redis');
    expect(file).toMatch(/depends_on:[\s\S]*\n {6}notes:\n {8}condition: service_started/);
  });

  it('wires notes over tcp with its own port when the transport is tcp', async () => {
    const { file } = await compose({ transport: 'tcp' });
    expect(file).toContain('NOTES_HOST: 0.0.0.0');
    expect(file).toContain('NOTES_HOST: notes');
    expect(file).toContain('NOTES_PORT: 4004');
    expect(file).not.toContain('NOTES_REDIS_URL');
  });

  it('drops the service, its Dockerfile and every gateway reference with --example=none', async () => {
    const { file, dockerfile } = await compose({ example: 'none' });
    expect(dockerfile).toBe(false);
    expect(file).not.toMatch(/notes/i);
  });

  it('keeps notes behind the services profile in a monolith', async () => {
    const { file } = await compose({ architecture: 'monolith' });
    expect(file).toMatch(/\n {2}notes:\n {4}profiles: \[services\]/);
    const monolith = /\n {2}monolith:\n[\s\S]*?(?=\nnetworks:)/.exec(file)?.[0] ?? '';
    expect(monolith).not.toMatch(/NOTES_/);
    expect(monolith).not.toMatch(/\n {6}notes:/);
  });
});
