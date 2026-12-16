import { readdir, readFile, stat } from 'node:fs/promises';
import { join } from 'node:path';

export function parseEnv(text: string): Map<string, string> {
  const out = new Map<string, string>();
  for (const raw of text.split('\n')) {
    let line = raw.replace(/\r$/, '').trim();
    if (line === '' || line.startsWith('#')) continue;
    if (line.startsWith('export ')) line = line.slice(7).trim();
    const eq = line.indexOf('=');
    if (eq <= 0) continue;
    const key = line.slice(0, eq).trim();
    let value = line.slice(eq + 1).trim();
    if (value.length >= 2 && (value[0] === '"' || value[0] === "'") && value.endsWith(value[0])) {
      value = value.slice(1, -1);
    }
    out.set(key, value);
  }
  return out;
}

async function exists(path: string): Promise<boolean> {
  try {
    return (await stat(path)).isFile();
  } catch {
    return false;
  }
}

/** Directories (root, apps/api, apps/monolith, apps/microservices/*) that hold a .env.example. */
export async function envDirs(projectDir: string): Promise<string[]> {
  const candidates = [
    projectDir,
    join(projectDir, 'apps', 'api'),
    join(projectDir, 'apps', 'monolith'),
  ];
  try {
    const msDir = join(projectDir, 'apps', 'microservices');
    const entries = await readdir(msDir, { withFileTypes: true });
    for (const e of entries.sort((a, b) => a.name.localeCompare(b.name))) {
      if (e.isDirectory()) candidates.push(join(msDir, e.name));
    }
  } catch {
    // no microservices directory
  }
  const dirs: string[] = [];
  for (const d of candidates) {
    if (await exists(join(d, '.env.example'))) dirs.push(d);
  }
  return dirs;
}

/** The .env next to a .env.example, or null when it does not exist. Other read errors propagate. */
export async function readEnv(dir: string): Promise<Map<string, string> | null> {
  try {
    return parseEnv(await readFile(join(dir, '.env'), 'utf8'));
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'ENOENT') return null;
    throw err;
  }
}

export function isPlaceholder(value: string): boolean {
  // `eyJ...` is a truncated JWT; `\n...\n` is the elided body of a PEM private key.
  return /<[^>]+>/.test(value) || value === 'eyJ...' || value.includes('\\n...\\n');
}
