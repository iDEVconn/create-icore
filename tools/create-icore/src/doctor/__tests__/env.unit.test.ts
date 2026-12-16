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
    await writeFile(join(dir, 'apps/api/.env.example'), EXAMPLE + 'EMPTY_BETA_KEY=<b>\n');
    await writeFile(
      join(dir, 'apps/api/.env'),
      'SUPABASE_URL=https://<your-project-ref>.supabase.co\nOPT=\nEMPTY_BETA_KEY=\n',
    );
    const r = await checkEnvFiles({ projectDir: dir, blueprint }, fakeDeps());
    expect(r).toHaveLength(1);
    expect(r[0]?.level).toBe('warn');
    expect(r[0]?.message).toContain('SUPABASE_URL');
    expect(r[0]?.message).toContain('EMPTY_BETA_KEY');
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
  it('a jobs service without its own .env reads the root .env: ok note, no error', async () => {
    const dir = await project();
    await writeFile(join(dir, '.env.example'), 'A=real\n');
    await writeFile(join(dir, '.env'), 'A=real\n');
    await mkdir(join(dir, 'apps/microservices/jobs'), { recursive: true });
    await writeFile(join(dir, 'apps/microservices/jobs/.env.example'), EXAMPLE);
    const r = await checkEnvFiles({ projectDir: dir, blueprint }, fakeDeps());
    expect(r.some((x) => x.level === 'error')).toBe(false);
    const note = r.find((x) => x.message.includes('apps/microservices/jobs'));
    expect(note?.level).toBe('ok');
    expect(note?.message).toContain('has no .env of its own and reads the root .env');
  });
  it('a jobs service with its own .env is checked as usual', async () => {
    const dir = await project();
    await mkdir(join(dir, 'apps/microservices/jobs'), { recursive: true });
    await writeFile(join(dir, 'apps/microservices/jobs/.env.example'), EXAMPLE);
    await writeFile(
      join(dir, 'apps/microservices/jobs/.env'),
      'SUPABASE_URL=https://<your-project-ref>.supabase.co\n',
    );
    const r = await checkEnvFiles({ projectDir: dir, blueprint }, fakeDeps());
    expect(r).toHaveLength(1);
    expect(r[0]?.level).toBe('warn');
  });
  it('the same shape for auth is still an error', async () => {
    const dir = await project();
    await writeFile(join(dir, '.env.example'), 'A=real\n');
    await writeFile(join(dir, '.env'), 'A=real\n');
    await mkdir(join(dir, 'apps/microservices/auth'), { recursive: true });
    await writeFile(join(dir, 'apps/microservices/auth/.env.example'), EXAMPLE);
    const r = await checkEnvFiles({ projectDir: dir, blueprint }, fakeDeps());
    const e = r.find((x) => x.message.includes('apps/microservices/auth'));
    expect(e?.level).toBe('error');
  });
  it('readEnv rethrows errors other than a missing file', async () => {
    const dir = await project();
    await mkdir(join(dir, 'apps/api/.env'));
    await expect(readEnv(join(dir, 'apps/api'))).rejects.toThrow();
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

describe('checkEnvFiles — where to find a placeholder value', () => {
  it('adds the dashboard location for known credentials and treats eyJ... as a placeholder', async () => {
    const dir = await project();
    await writeFile(
      join(dir, 'apps/api/.env.example'),
      'SUPABASE_URL=https://<your-project-ref>.supabase.co\nSUPABASE_SERVICE_ROLE_KEY=eyJ...\nOTHER=<x>\n',
    );
    await writeFile(
      join(dir, 'apps/api/.env'),
      'SUPABASE_URL=https://<your-project-ref>.supabase.co\nSUPABASE_SERVICE_ROLE_KEY=eyJ...\nOTHER=<x>\n',
    );
    const [r] = await checkEnvFiles({ projectDir: dir, blueprint }, fakeDeps());
    expect(r?.level).toBe('warn');
    expect(r?.message).toContain('SUPABASE_SERVICE_ROLE_KEY');
    expect(r?.hint).toContain('SUPABASE_URL: Supabase dashboard → Project Settings → API');
    expect(r?.hint).toContain('service_role');
    expect(r?.hint).not.toContain('OTHER:');
  });

  it('names only the providers the blueprint chose', async () => {
    const dir = await project();
    const body = 'SUPABASE_URL=https://<your-project-ref>.supabase.co\nFIREBASE_WEB_API_KEY=<k>\n';
    await writeFile(join(dir, 'apps/api/.env.example'), body);
    await writeFile(join(dir, 'apps/api/.env'), body);
    const bp = {
      authProvider: 'firebase',
      dbProvider: 'firebase',
      upload: 'firebase',
    } as BlueprintJson;
    const [r] = await checkEnvFiles({ projectDir: dir, blueprint: bp }, fakeDeps());
    expect(r?.hint).toContain('FIREBASE_WEB_API_KEY: Firebase console');
    expect(r?.hint).not.toContain('SUPABASE_URL:');
  });
});
