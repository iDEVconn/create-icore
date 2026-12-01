import { execFile } from 'node:child_process';
import { access, stat } from 'node:fs/promises';
import { constants } from 'node:fs';
import { delimiter, join } from 'node:path';
import { promisify } from 'node:util';
import { AGENT_DEFINITIONS, type AgentDefinition } from './definitions.js';

const execFileAsync = promisify(execFile);

export interface InstalledAgent {
  def: AgentDefinition;
  path: string;
}

export interface DetectDeps {
  which(binary: string): Promise<string | null>;
  versionOutput(path: string): Promise<string>;
}

export async function detectInstalledAgents(
  deps: DetectDeps,
  defs: readonly AgentDefinition[] = AGENT_DEFINITIONS,
): Promise<InstalledAgent[]> {
  const found: InstalledAgent[] = [];
  for (const def of defs) {
    const path = await deps.which(def.binary);
    if (path === null) continue;
    if (def.versionOutputPrefix !== undefined) {
      const out = await deps.versionOutput(path);
      if (!out.startsWith(def.versionOutputPrefix)) continue;
    }
    found.push({ def, path });
  }
  return found;
}

async function isExecutableFile(path: string): Promise<boolean> {
  try {
    if (!(await stat(path)).isFile()) return false;
    await access(path, constants.X_OK);
    return true;
  } catch {
    return false;
  }
}

async function isFile(path: string): Promise<boolean> {
  try {
    return (await stat(path)).isFile();
  } catch {
    return false;
  }
}

export function createDetectDeps(
  env: NodeJS.ProcessEnv = process.env,
  platform: NodeJS.Platform = process.platform,
): DetectDeps {
  const win = platform === 'win32';
  return {
    async which(binary) {
      const pathVar = env['PATH'] ?? env['Path'] ?? '';
      const dirs = pathVar.split(win ? ';' : delimiter).filter((d) => d.length > 0);
      // Windows has no execute bit: a file named <binary><ext> for a PATHEXT ext is runnable.
      const exts = win
        ? (env['PATHEXT'] ?? '.COM;.EXE;.BAT;.CMD').split(';').filter((e) => e.length > 0)
        : [];
      for (const dir of dirs) {
        if (!win) {
          const candidate = join(dir, binary);
          if (await isExecutableFile(candidate)) return candidate;
          continue;
        }
        for (const ext of exts) {
          for (const e of new Set([ext, ext.toLowerCase()])) {
            const candidate = join(dir, binary + e);
            if (await isFile(candidate)) return candidate;
          }
        }
      }
      return null;
    },
    async versionOutput(path) {
      try {
        const { stdout } = await execFileAsync(path, ['--version'], { timeout: 10_000 });
        return stdout;
      } catch {
        return '';
      }
    },
  };
}
