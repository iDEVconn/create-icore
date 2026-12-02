import { mkdir, mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { checkDependencies } from '../checks/deps.js';
import type { BlueprintJson } from '../../manifest/blueprint.js';
import { fakeDeps } from './helpers.js';

const blueprint = { packageManager: 'pnpm' } as BlueprintJson;

describe('checkDependencies', () => {
  it('errors with an install hint when node_modules is missing', async () => {
    const projectDir = await mkdtemp(join(tmpdir(), 'doctor-deps-'));
    const results = await checkDependencies({ projectDir, blueprint }, fakeDeps());
    const r = results.find((x) => x.level === 'error');
    expect(r?.hint).toContain('pnpm install');
  });
  it('is ok when node_modules exists and the package manager is on PATH', async () => {
    const projectDir = await mkdtemp(join(tmpdir(), 'doctor-deps-'));
    await mkdir(join(projectDir, 'node_modules'));
    const results = await checkDependencies({ projectDir, blueprint }, fakeDeps());
    expect(results.every((x) => x.level === 'ok')).toBe(true);
  });
  it('warns when the package manager is not on PATH', async () => {
    const projectDir = await mkdtemp(join(tmpdir(), 'doctor-deps-'));
    await mkdir(join(projectDir, 'node_modules'));
    const results = await checkDependencies(
      { projectDir, blueprint },
      fakeDeps({ which: async () => null }),
    );
    expect(results.some((x) => x.level === 'warn')).toBe(true);
  });

  it('asks which() for the blueprint package manager, falling back to npm', async () => {
    const projectDir = await mkdtemp(join(tmpdir(), 'doctor-deps-'));
    const asked: string[] = [];
    const which = async (b: string) => (asked.push(b), `/usr/bin/${b}`);
    await checkDependencies({ projectDir, blueprint }, fakeDeps({ which }));
    await checkDependencies(
      { projectDir, blueprint: { packageManager: '' } as BlueprintJson },
      fakeDeps({ which }),
    );
    await checkDependencies({ projectDir, blueprint: {} as BlueprintJson }, fakeDeps({ which }));
    expect(asked).toEqual(['pnpm', 'npm', 'npm']);
  });
});
