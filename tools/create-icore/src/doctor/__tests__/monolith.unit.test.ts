import { mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { checkPorts } from '../checks/ports.js';
import { checkEnvFiles } from '../checks/env.js';
import { checkAuthSecret } from '../checks/secret.js';
import { checkMonolithEnv } from '../checks/monolith-env.js';
import { DEFAULT_CHECKS } from '../run.js';
import type { BlueprintJson } from '../../manifest/blueprint.js';
import { fakeDeps } from './helpers.js';

const monolith = { architecture: 'monolith' } as BlueprintJson;
const microservices = { architecture: 'microservices' } as BlueprintJson;
const legacy = {} as BlueprintJson;

async function project(files: Record<string, string>): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), 'doctor-monolith-'));
  for (const [rel, text] of Object.entries(files)) {
    await mkdir(join(dir, rel, '..'), { recursive: true });
    await writeFile(join(dir, rel), text);
  }
  return dir;
}

const portFiles = {
  'apps/monolith/.env': 'API_PORT=3001\n',
  'apps/microservices/auth/.env': 'AUTH_PORT=4001\n',
  'apps/microservices/payment/.env': 'PAYMENT_PORT=4003\n',
};

describe('checkPorts in a monolith', () => {
  it('probes API_PORT from apps/monolith/.env and payment, never the hosted services', async () => {
    const dir = await project(portFiles);
    const tcpOpen = vi.fn(async (_h: string, _p: number, _t: number) => false);
    await checkPorts({ projectDir: dir, blueprint: monolith }, fakeDeps({ tcpOpen }));
    expect(tcpOpen.mock.calls.map((c) => c[1]).sort()).toEqual([3001, 4003]);
  });

  it('falls back to apps/api/.env only when the monolith has no .env', async () => {
    const dir = await project({ 'apps/api/.env': 'API_PORT=3005\n' });
    const tcpOpen = vi.fn(async (_h: string, _p: number, _t: number) => false);
    await checkPorts({ projectDir: dir, blueprint: monolith }, fakeDeps({ tcpOpen }));
    expect(tcpOpen.mock.calls.map((c) => c[1])).toEqual([3005]);
    const both = await project({
      'apps/monolith/.env': 'API_PORT=3001\n',
      'apps/api/.env': 'API_PORT=3005\n',
    });
    tcpOpen.mockClear();
    await checkPorts({ projectDir: both, blueprint: monolith }, fakeDeps({ tcpOpen }));
    expect(tcpOpen.mock.calls.map((c) => c[1])).toEqual([3001]);
  });

  it('does not throw without apps/monolith/.env', async () => {
    const dir = await project({});
    await expect(checkPorts({ projectDir: dir, blueprint: monolith }, fakeDeps())).resolves.toEqual(
      [],
    );
  });

  it.each([
    ['microservices', microservices],
    ['no architecture', legacy],
  ])('a %s blueprint still probes every service port', async (_n, blueprint) => {
    const dir = await project({ ...portFiles, 'apps/api/.env': 'API_PORT=3001\n' });
    const tcpOpen = vi.fn(async (_h: string, _p: number, _t: number) => false);
    await checkPorts({ projectDir: dir, blueprint }, fakeDeps({ tcpOpen }));
    expect(tcpOpen.mock.calls.map((c) => c[1]).sort()).toEqual([3001, 4001, 4003]);
  });
});

describe('checkMonolithEnv', () => {
  const run = (dir: string, blueprint: BlueprintJson = monolith) =>
    checkMonolithEnv({ projectDir: dir, blueprint }, fakeDeps());

  it('is registered in DEFAULT_CHECKS', () => {
    expect(DEFAULT_CHECKS).toContain(checkMonolithEnv);
  });

  it('warns once naming the key and both paths, never a value', async () => {
    const dir = await project({
      'apps/monolith/.env': 'SUPABASE_URL=https://mono-secret.example\nSAME=x\n',
      'apps/microservices/auth/.env': 'SUPABASE_URL=https://auth-secret.example\nSAME=x\n',
      'apps/microservices/upload/.env': 'SAME=x\n',
    });
    const r = await run(dir);
    expect(r).toHaveLength(1);
    expect(r[0]?.level).toBe('warn');
    expect(r[0]?.message).toContain('SUPABASE_URL');
    expect(r[0]?.message).toContain('apps/monolith/.env');
    expect(r[0]?.message).toContain('apps/microservices/auth/.env');
    const json = JSON.stringify(r);
    expect(json).not.toContain('mono-secret');
    expect(json).not.toContain('auth-secret');
  });

  it('is one ok for identical values, empty values and one-sided keys', async () => {
    const dir = await project({
      'apps/monolith/.env': 'A=1\nB=\nONLY_MONO=1\n',
      'apps/microservices/notes/.env': 'A=1\nB=2\nONLY_NOTES=1\n',
    });
    const r = await run(dir);
    expect(r).toHaveLength(1);
    expect(r[0]?.level).toBe('ok');
  });

  it('is skipped for microservices and old blueprints, and without the monolith .env', async () => {
    const files = {
      'apps/monolith/.env': 'K=1\n',
      'apps/microservices/auth/.env': 'K=2\n',
    };
    const dir = await project(files);
    expect(await run(dir, microservices)).toEqual([]);
    expect(await run(dir, legacy)).toEqual([]);
    const empty = await project({ 'apps/microservices/auth/.env': 'K=2\n' });
    expect(await run(empty)).toEqual([]);
  });

  it('ignores services other than auth, upload and notes', async () => {
    const dir = await project({
      'apps/monolith/.env': 'K=1\n',
      'apps/microservices/payment/.env': 'K=2\n',
    });
    expect((await run(dir))[0]?.level).toBe('ok');
  });
});

describe('checkAuthSecret in a monolith', () => {
  const run = (dir: string, blueprint: BlueprintJson = monolith) =>
    checkAuthSecret({ projectDir: dir, blueprint }, fakeDeps());

  it('reads AUTH_TCP_SECRET from apps/monolith/.env: ok when set', async () => {
    const dir = await project({
      'apps/monolith/.env': 'AUTH_TCP_SECRET=abc\n',
      'apps/microservices/auth/.env': 'AUTH_TCP_SECRET=different\n',
    });
    const r = await run(dir);
    expect(r).toHaveLength(1);
    expect(r[0]?.level).toBe('ok');
  });

  it('warns when empty in apps/monolith/.env', async () => {
    const dir = await project({
      'apps/monolith/.env': 'AUTH_TCP_SECRET=\n',
      'apps/microservices/auth/.env': 'AUTH_TCP_SECRET=abc\n',
    });
    const r = await run(dir);
    expect(r[0]?.level).toBe('warn');
    expect(r[0]?.message).toContain('apps/monolith/.env');
  });

  it('skips quietly without apps/monolith/.env or without an auth service', async () => {
    expect(await run(await project({ 'apps/microservices/auth/.env': 'X=1\n' }))).toEqual([]);
    expect(await run(await project({ 'apps/monolith/.env': 'X=1\n' }))).toEqual([]);
  });

  it('a microservices blueprint still compares gateway and auth', async () => {
    const dir = await project({
      'apps/api/.env': 'AUTH_TCP_SECRET=a\n',
      'apps/microservices/auth/.env': 'AUTH_TCP_SECRET=b\n',
    });
    const r = await run(dir, microservices);
    expect(r[0]?.level).toBe('warn');
    expect(r[0]?.message).toContain('differs');
  });
});

describe('checkEnvFiles in a monolith', () => {
  it('reports placeholders in apps/monolith/.env', async () => {
    const dir = await project({
      'apps/monolith/.env.example': 'SUPABASE_URL=https://<your-project-ref>.supabase.co\n',
      'apps/monolith/.env': 'SUPABASE_URL=https://<your-project-ref>.supabase.co\n',
    });
    const r = await checkEnvFiles({ projectDir: dir, blueprint: monolith }, fakeDeps());
    expect(r).toHaveLength(1);
    expect(r[0]?.level).toBe('warn');
    expect(r[0]?.message).toContain('apps/monolith/.env');
    expect(r[0]?.message).toContain('SUPABASE_URL');
  });
});
