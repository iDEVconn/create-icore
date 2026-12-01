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
  it('warns on placeholder values but not on keys optional in the example', async () => {
    const dir = await project();
    await writeFile(join(dir, 'apps/api/.env.example'), EXAMPLE);
    await writeFile(
      join(dir, 'apps/api/.env'),
      'SUPABASE_URL=https://<your-project-ref>.supabase.co\nOPT=\n',
    );
    const r = await checkEnvFiles({ projectDir: dir, blueprint }, fakeDeps());
    const warns = r.filter((x) => x.level === 'warn');
    expect(warns).toHaveLength(1);
    expect(warns[0]?.message).toContain('SUPABASE_URL');
    expect(warns[0]?.message).not.toContain('<your-project-ref>');
    expect(r.some((x) => x.message.includes('OPT'))).toBe(false);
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
