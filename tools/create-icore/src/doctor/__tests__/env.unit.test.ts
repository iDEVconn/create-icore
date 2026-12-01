import { mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { checkEnvFiles } from '../checks/env.js';
import { envDirs, readEnv } from '../checks/env-parse.js';
import { DEFAULT_CHECKS } from '../run.js';
import { checkAuthSecret } from '../checks/secret.js';
import type { BlueprintJson } from '../../manifest/blueprint.js';
import { fakeDeps } from './helpers.js';

const blueprint = {} as BlueprintJson;
const EXAMPLE = 'SUPABASE_URL=https://<your-project-ref>.supabase.co\nOPT=\n';

async function project(): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), 'doctor-env-'));
  await mkdir(join(dir, 'apps/api'), { recursive: true });
  return dir;
}

describe('checkEnvFiles', () => {
  it('yields nothing when there is no .env.example', async () => {
    const dir = await project();
    expect(await checkEnvFiles({ projectDir: dir, blueprint }, fakeDeps())).toEqual([]);
  });
  it('errors when .env is missing, naming the file', async () => {
    const dir = await project();
    await writeFile(join(dir, 'apps/api/.env.example'), EXAMPLE);
    const r = await checkEnvFiles({ projectDir: dir, blueprint }, fakeDeps());
    expect(r).toHaveLength(1);
    expect(r[0]?.level).toBe('error');
    expect(r[0]?.message).toContain('apps/api');
  });
  it('skips keys present in the example but absent from .env', async () => {
    const dir = await project();
    await writeFile(join(dir, 'apps/api/.env.example'), 'GONE=https://<x>.co\nHERE=real\n');
    await writeFile(join(dir, 'apps/api/.env'), 'HERE=ok\n');
    const r = await checkEnvFiles({ projectDir: dir, blueprint }, fakeDeps());
    expect(r.map((x) => x.level)).toEqual(['ok']);
    expect(JSON.stringify(r)).not.toContain('GONE');
  });
  it('gives one warn per file naming every bad present key, never optional ones', async () => {
    const dir = await project();
    await writeFile(join(dir, 'apps/api/.env.example'), EXAMPLE + 'B=<b>\n');
    await writeFile(
      join(dir, 'apps/api/.env'),
      'SUPABASE_URL=https://<your-project-ref>.supabase.co\nOPT=\nB=\n',
    );
    const r = await checkEnvFiles({ projectDir: dir, blueprint }, fakeDeps());
    expect(r).toHaveLength(1);
    expect(r[0]?.level).toBe('warn');
    expect(r[0]?.message).toContain('SUPABASE_URL');
    expect(r[0]?.message).toContain('B');
    expect(r[0]?.message).not.toContain('OPT');
    expect(r[0]?.message).toContain('2');
  });
  it('lists five names then "and 2 more" for seven bad keys', async () => {
    const dir = await project();
    const keys = ['K1', 'K2', 'K3', 'K4', 'K5', 'K6', 'K7'];
    await writeFile(join(dir, 'apps/api/.env.example'), keys.map((k) => `${k}=<v>`).join('\n'));
    await writeFile(join(dir, 'apps/api/.env'), keys.map((k) => `${k}=`).join('\n'));
    const r = await checkEnvFiles({ projectDir: dir, blueprint }, fakeDeps());
    expect(r).toHaveLength(1);
    const m = r[0]?.message ?? '';
    for (const k of keys.slice(0, 5)) expect(m).toContain(k);
    expect(m).not.toContain('K6');
    expect(m).toContain('and 2 more');
  });
  it('never leaks values', async () => {
    const dir = await project();
    await writeFile(join(dir, 'apps/api/.env.example'), 'A=<a>\nSECRET_KEY=<s>\n');
    await writeFile(join(dir, 'apps/api/.env'), 'A=\nSECRET_KEY=<hunter2-fake-secret>\n');
    const r = await checkEnvFiles({ projectDir: dir, blueprint }, fakeDeps());
    expect(JSON.stringify(r)).not.toContain('hunter2');
  });
  it('is ok with real values', async () => {
    const dir = await project();
    await writeFile(join(dir, 'apps/api/.env.example'), EXAMPLE);
    await writeFile(join(dir, 'apps/api/.env'), 'SUPABASE_URL=https://abc.supabase.co\n');
    const r = await checkEnvFiles({ projectDir: dir, blueprint }, fakeDeps());
    expect(r.every((x) => x.level === 'ok')).toBe(true);
    expect(r.length).toBeGreaterThan(0);
  });
  it('envDirs and readEnv work without apps/microservices', async () => {
    const dir = await project();
    await writeFile(join(dir, 'apps/api/.env.example'), EXAMPLE);
    expect(await envDirs(dir)).toEqual([join(dir, 'apps/api')]);
    expect(await readEnv(join(dir, 'apps/api'))).toBeNull();
  });
});

describe('DEFAULT_CHECKS', () => {
  it('includes the env and secret checks', () => {
    expect(DEFAULT_CHECKS).toContain(checkEnvFiles);
    expect(DEFAULT_CHECKS).toContain(checkAuthSecret);
  });
});
