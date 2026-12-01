import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { mkdtemp, writeFile, chmod, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createDetectDeps, detectInstalledAgents, type DetectDeps } from '../detect.js';

function fakeDeps(version: string): DetectDeps {
  const paths: Record<string, string> = { claude: '/bin/claude', copilot: '/bin/copilot' };
  return {
    which: async (binary) => paths[binary] ?? null,
    versionOutput: async () => version,
  };
}

describe('detectInstalledAgents', () => {
  it('rejects copilot when the version output lacks the prefix', async () => {
    const found = await detectInstalledAgents(fakeDeps('copilot 2.0 (AWS)'));
    expect(found.map((a) => a.def.id)).toEqual(['claude-code']);
  });

  it('accepts copilot when the version output has the prefix', async () => {
    const found = await detectInstalledAgents(fakeDeps('GitHub Copilot CLI 1.0.6'));
    expect(found.map((a) => a.def.id)).toEqual(['claude-code', 'copilot']);
    expect(found[1]?.path).toBe('/bin/copilot');
  });

  it('only asks for the version of definitions with a prefix', async () => {
    const asked: string[] = [];
    await detectInstalledAgents({
      which: async (b) => `/bin/${b}`,
      versionOutput: async (p) => {
        asked.push(p);
        return 'GitHub Copilot CLI 1';
      },
    });
    expect(asked).toEqual(['/bin/copilot']);
  });
});

describe('createDetectDeps', () => {
  let dir: string;
  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), 'icore-detect-'));
  });
  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  it('finds executable files on PATH and skips non-executable ones', async () => {
    await writeFile(join(dir, 'claude'), '#!/bin/sh\necho hi\n');
    await chmod(join(dir, 'claude'), 0o755);
    await writeFile(join(dir, 'codex'), 'x');
    await chmod(join(dir, 'codex'), 0o644);
    const deps = createDetectDeps({ PATH: dir });
    expect(await deps.which('claude')).toBe(join(dir, 'claude'));
    expect(await deps.which('codex')).toBeNull();
    expect(await deps.which('missing')).toBeNull();
  });

  it('on win32 tries each PATHEXT extension, reading a `Path`-cased variable', async () => {
    await writeFile(join(dir, 'claude.exe'), 'MZ');
    await chmod(join(dir, 'claude.exe'), 0o644); // Windows has no execute bit
    const deps = createDetectDeps({ Path: dir, PATHEXT: '.COM;.EXE;.CMD' }, 'win32');
    expect(await deps.which('claude')).toBe(join(dir, 'claude.exe'));
    expect(await deps.which('codex')).toBeNull();
  });

  it('on linux does not try PATHEXT', async () => {
    await writeFile(join(dir, 'claude.exe'), 'x');
    await chmod(join(dir, 'claude.exe'), 0o755);
    const deps = createDetectDeps({ PATH: dir, PATHEXT: '.EXE' }, 'linux');
    expect(await deps.which('claude')).toBeNull();
  });

  it('versionOutput returns stdout, or empty string on error', async () => {
    await writeFile(join(dir, 'ok'), '#!/bin/sh\necho "v1"\n');
    await chmod(join(dir, 'ok'), 0o755);
    const deps = createDetectDeps({ PATH: dir });
    expect((await deps.versionOutput(join(dir, 'ok'))).trim()).toBe('v1');
    expect(await deps.versionOutput(join(dir, 'nope'))).toBe('');
  });
});
