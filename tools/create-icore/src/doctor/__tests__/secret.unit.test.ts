import { mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { checkAuthSecret } from '../checks/secret.js';
import type { BlueprintJson } from '../../manifest/blueprint.js';
import { fakeDeps } from './helpers.js';

const blueprint = {} as BlueprintJson;

async function project(api: string, auth: string): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), 'doctor-secret-'));
  await mkdir(join(dir, 'apps/api'), { recursive: true });
  await mkdir(join(dir, 'apps/microservices/auth'), { recursive: true });
  await writeFile(join(dir, 'apps/api/.env'), api);
  await writeFile(join(dir, 'apps/microservices/auth/.env'), auth);
  return dir;
}

describe('checkAuthSecret', () => {
  it('skips without apps/microservices/auth', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'doctor-secret-'));
    expect(await checkAuthSecret({ projectDir: dir, blueprint }, fakeDeps())).toEqual([]);
  });
  it('warns about production when empty', async () => {
    const dir = await project('AUTH_TCP_SECRET=\n', 'AUTH_TCP_SECRET=\n');
    const r = await checkAuthSecret({ projectDir: dir, blueprint }, fakeDeps());
    expect(r[0]?.level).toBe('warn');
    expect(r[0]?.message).toContain('production');
  });
  it('warns when values differ, without leaking them', async () => {
    const dir = await project('AUTH_TCP_SECRET=aaaa1\n', 'AUTH_TCP_SECRET=bbbb2\n');
    const r = await checkAuthSecret({ projectDir: dir, blueprint }, fakeDeps());
    expect(r[0]?.level).toBe('warn');
    expect(r[0]?.message).toContain('must match');
    expect(JSON.stringify(r)).not.toMatch(/aaaa1|bbbb2/);
  });
  it('is ok when equal and non-empty', async () => {
    const dir = await project('AUTH_TCP_SECRET=s3\n', 'AUTH_TCP_SECRET=s3\n');
    const r = await checkAuthSecret({ projectDir: dir, blueprint }, fakeDeps());
    expect(r).toHaveLength(1);
    expect(r[0]?.level).toBe('ok');
  });
  it('skips quietly when a .env is missing', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'doctor-secret-'));
    await mkdir(join(dir, 'apps/microservices/auth'), { recursive: true });
    expect(await checkAuthSecret({ projectDir: dir, blueprint }, fakeDeps())).toEqual([]);
  });
});
