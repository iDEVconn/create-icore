import { mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { checkNode } from '../checks/node.js';
import type { BlueprintJson } from '../../manifest/blueprint.js';
import { fakeDeps } from './helpers.js';

async function run(nodeVersion: string, nvmrc?: string) {
  const projectDir = await mkdtemp(join(tmpdir(), 'doctor-node-'));
  if (nvmrc !== undefined) await writeFile(join(projectDir, '.nvmrc'), nvmrc);
  return checkNode({ projectDir, blueprint: {} as BlueprintJson }, fakeDeps({ nodeVersion }));
}

describe('checkNode', () => {
  it('errors below Node 22', async () => {
    const [r] = await run('20.1.0');
    expect(r!.level).toBe('error');
    expect(r!.message).toContain('22');
  });
  it('warns when .nvmrc differs', async () => {
    const [r] = await run('24.1.0', 'v22\n');
    expect(r!.level).toBe('warn');
  });
  it('is ok without .nvmrc', async () => {
    expect((await run('24.1.0'))[0]!.level).toBe('ok');
  });
  it('is ok when .nvmrc matches', async () => {
    expect((await run('22.4.0', 'v22'))[0]!.level).toBe('ok');
  });
});
