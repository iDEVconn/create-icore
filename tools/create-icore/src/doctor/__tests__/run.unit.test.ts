import { mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { DEFAULT_CHECKS, runDoctor } from '../run.js';
import { checkDependencies } from '../checks/deps.js';
import { checkNode } from '../checks/node.js';
import type { Check } from '../types.js';
import { fakeDeps } from './helpers.js';

async function project(blueprint?: string): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), 'doctor-run-'));
  if (blueprint !== undefined) await writeFile(join(dir, 'blueprint.json'), blueprint);
  return dir;
}

describe('runDoctor', () => {
  it('reports a missing blueprint, still reports Node, and runs no other check', async () => {
    const spy = vi.fn<Check>(async () => []);
    const results = await runDoctor(await project(), fakeDeps(), [spy]);
    expect(results[0]!.level).toBe('error');
    expect(results[0]!.message).toContain('not a create-icore project');
    expect(results.some((r) => r.id === 'node')).toBe(true);
    expect(spy).not.toHaveBeenCalled();
  });

  it('turns an unparsable blueprint into an error', async () => {
    const results = await runDoctor(await project('{nope'), fakeDeps(), []);
    expect(results[0]!.level).toBe('error');
  });

  it('runs every check in order and isolates a throwing check', async () => {
    const order: string[] = [];
    const a: Check = async () => (order.push('a'), [{ id: 'a', level: 'ok', message: 'a' }]);
    const boom: Check = async function boom() {
      order.push('boom');
      throw new Error('kaput');
    };
    const c: Check = async () => (order.push('c'), [{ id: 'c', level: 'ok', message: 'c' }]);
    const results = await runDoctor(await project('{}'), fakeDeps(), [a, boom, c]);
    expect(order).toEqual(['a', 'boom', 'c']);
    const crashed = results.find((r) => r.level === 'error');
    expect(crashed?.message).toContain('boom');
    expect(crashed?.message).toContain('kaput');
    expect(results.map((r) => r.id)).toContain('c');
  });

  it('DEFAULT_CHECKS contains the node and dependencies checks', () => {
    expect(DEFAULT_CHECKS).toContain(checkNode);
    expect(DEFAULT_CHECKS).toContain(checkDependencies);
  });
});
