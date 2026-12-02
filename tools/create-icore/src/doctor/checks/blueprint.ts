import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { BlueprintJson } from '../../manifest/blueprint.js';

/**
 * Reads `blueprint.json` from the project root. Returns `null` when the file
 * does not exist; throws when it exists but cannot be parsed. Fields added in
 * later schema versions (`ai`, `host`, ...) may be absent: nothing is required.
 */
export async function loadBlueprint(projectDir: string): Promise<BlueprintJson | null> {
  let raw: string;
  try {
    raw = await readFile(join(projectDir, 'blueprint.json'), 'utf8');
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'ENOENT') return null;
    throw err;
  }
  const parsed: unknown = JSON.parse(raw);
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    throw new Error('blueprint.json is not a JSON object');
  }
  return parsed as BlueprintJson;
}
