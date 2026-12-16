import { mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { createDoctorDeps } from '../doctor-deps.js';
import { runDoctorCli } from '../doctor-cli.js';
import { runDoctor } from '../run.js';
import type { Check } from '../types.js';
import { fakeDeps } from './helpers.js';

describe('installedVersion null handling', () => {
  it('createDoctorDeps carries null through without inventing a version', () => {
    expect(createDoctorDeps(null).installedVersion).toBeNull();
    expect(createDoctorDeps('1.2.3').installedVersion).toBe('1.2.3');
  });

  it('checks see null installedVersion unchanged', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'doctor-cli-'));
    await writeFile(join(dir, 'blueprint.json'), '{}');
    let seen: string | null | undefined;
    const spy: Check = async (_ctx, deps) => ((seen = deps.installedVersion), []);
    await runDoctor(dir, fakeDeps({ installedVersion: null }), [spy]);
    expect(seen).toBeNull();
  });

  it('runDoctorCli does not crash with a null installedVersion', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'doctor-cli-'));
    const write = vi.spyOn(process.stdout, 'write').mockImplementation(() => true);
    try {
      const code = await runDoctorCli([], dir, fakeDeps({ installedVersion: null }));
      expect(code).toBe(1);
    } finally {
      write.mockRestore();
    }
  });
});
