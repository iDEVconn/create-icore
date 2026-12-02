import { mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  needsCredentials,
  pendingCredentials,
  renderSetupMd,
  writeSetupGuide,
} from '../credential-hints.js';
import type { CreateIcoreOptions } from '../options.js';

const supabase = {
  authProvider: 'supabase',
  dbProvider: 'supabase',
  upload: 'supabase',
} as CreateIcoreOptions;
const local = {
  authProvider: 'postgres',
  dbProvider: 'postgres',
  upload: 'minio',
} as CreateIcoreOptions;

async function project(files: Record<string, string>): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), 'icore-setup-'));
  for (const [path, text] of Object.entries(files)) {
    await mkdir(join(dir, path, '..'), { recursive: true });
    await writeFile(join(dir, path), text);
  }
  return dir;
}

describe('needsCredentials', () => {
  it('is true for a hosted provider and false for the local preset', () => {
    expect(needsCredentials(supabase)).toBe(true);
    expect(needsCredentials(local)).toBe(false);
  });
});

describe('pendingCredentials / writeSetupGuide', () => {
  const files = {
    'apps/microservices/auth/.env.example': 'SUPABASE_URL=x\n',
    'apps/microservices/auth/.env':
      'SUPABASE_URL=https://<your-project-ref>.supabase.co\nSUPABASE_SERVICE_ROLE_KEY=eyJ...\nAUTH_PROVIDER=supabase\n',
    'apps/microservices/notes/.env.example': 'SUPABASE_URL=\n',
    'apps/microservices/notes/.env': 'SUPABASE_URL=\nSUPABASE_SERVICE_ROLE_KEY=real-key\n',
  };

  it('lists each unfilled key per file, with where to find it, and skips filled ones', async () => {
    const rows = await pendingCredentials(await project(files), supabase);
    expect(rows.map((r) => `${r.file}:${r.key}`)).toEqual([
      'apps/microservices/auth/.env:SUPABASE_URL',
      'apps/microservices/auth/.env:SUPABASE_SERVICE_ROLE_KEY',
      'apps/microservices/notes/.env:SUPABASE_URL',
    ]);
    expect(rows[0]?.where).toContain('Project URL');
  });

  it('ignores credentials of providers the project did not choose', async () => {
    const rows = await pendingCredentials(await project(files), {
      ...supabase,
      authProvider: 'none',
      dbProvider: 'sqlite',
      upload: 'minio',
    } as CreateIcoreOptions);
    expect(rows).toEqual([]);
  });

  it('writes docs/SETUP.md with a table per file and the doctor command, never a value', async () => {
    const dir = await project(files);
    await writeSetupGuide(dir, supabase);
    const md = await readFile(join(dir, 'docs/SETUP.md'), 'utf8');
    expect(md).toContain('## `apps/microservices/auth/.env`');
    expect(md).toContain('| `SUPABASE_SERVICE_ROLE_KEY` |');
    expect(md).toContain('npx @idevconn/create-icore doctor');
    expect(md).not.toContain('real-key');
  });

  it('writes nothing when no chosen provider needs a credential', async () => {
    const dir = await project(files);
    await writeSetupGuide(dir, local);
    await expect(readFile(join(dir, 'docs/SETUP.md'), 'utf8')).rejects.toThrow();
  });
});

describe('monolith and PEM placeholders', () => {
  it('lists only apps/monolith/.env for a monolith, and flags an elided private key', async () => {
    const dir = await project({
      'apps/monolith/.env.example': 'X=1\n',
      'apps/monolith/.env':
        "FB_ADMIN_PRIVATE_KEY='-----BEGIN PRIVATE KEY-----\\n...\\n-----END PRIVATE KEY-----\\n'\n",
      'apps/microservices/auth/.env.example': 'X=1\n',
      'apps/microservices/auth/.env': 'FB_ADMIN_PROJECT_ID=<your-project-id>\n',
    });
    const rows = await pendingCredentials(dir, {
      authProvider: 'firebase',
      dbProvider: 'firebase',
      upload: 'firebase',
      architecture: 'monolith',
    } as CreateIcoreOptions);
    expect(rows.map((r) => `${r.file}:${r.key}`)).toEqual([
      'apps/monolith/.env:FB_ADMIN_PRIVATE_KEY',
    ]);
  });
});

describe('renderSetupMd', () => {
  it('groups rows by file', () => {
    const md = renderSetupMd([
      { file: 'a/.env', key: 'K1', where: 'w1' },
      { file: 'b/.env', key: 'K2', where: 'w2' },
      { file: 'a/.env', key: 'K3', where: 'w3' },
    ]);
    expect(md.match(/## `a\/\.env`/g)).toHaveLength(1);
    expect(md.indexOf('K3')).toBeLessThan(md.indexOf('## `b/.env`'));
  });
});
