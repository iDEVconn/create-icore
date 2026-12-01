import { mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { loadBlueprint } from '../checks/blueprint.js';

async function dirWith(content?: string): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), 'doctor-bp-'));
  if (content !== undefined) await writeFile(join(dir, 'blueprint.json'), content);
  return dir;
}

describe('loadBlueprint', () => {
  it('returns null when absent', async () => {
    expect(await loadBlueprint(await dirWith())).toBeNull();
  });
  it('throws on unparsable JSON', async () => {
    await expect(loadBlueprint(await dirWith('{nope'))).rejects.toThrow();
  });
  it('loads an older schema lacking ai/host', async () => {
    const bp = await loadBlueprint(
      await dirWith(JSON.stringify({ schemaVersion: 1, projectName: 'x', packageManager: 'npm' })),
    );
    expect(bp?.projectName).toBe('x');
    expect(bp?.ai).toBeUndefined();
    expect(bp?.host).toBeUndefined();
  });
});
