import { chmod, mkdtemp, readFile, realpath, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { InstalledAgent } from '../detect.js';
import { invokeAgent } from '../invoke.js';

async function script(body: string): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), 'invoke-'));
  const path = join(dir, 'agent.sh');
  await writeFile(path, `#!/bin/sh\n${body}\n`);
  await chmod(path, 0o755);
  return path;
}

function agent(path: string): InstalledAgent {
  return {
    path,
    def: {
      id: 'claude-code',
      displayName: 'Fake',
      binary: 'fake',
      buildArgs: (prompt) => [prompt],
    },
  };
}

describe('invokeAgent', () => {
  it('runs in the project dir and passes the prompt via buildArgs', async () => {
    const path = await script('printf "%s" "$1" > out.txt; pwd > cwd.txt; exit 0');
    const proj = await realpath(await mkdtemp(join(tmpdir(), 'proj-')));
    const res = await invokeAgent(agent(path), 'hello prompt', proj);
    expect(res).toEqual({ exitCode: 0 });
    expect(await readFile(join(proj, 'out.txt'), 'utf8')).toBe('hello prompt');
    expect((await readFile(join(proj, 'cwd.txt'), 'utf8')).trim()).toBe(proj);
  });

  it('resolves the exit code', async () => {
    const path = await script('exit 3');
    const proj = await mkdtemp(join(tmpdir(), 'proj-'));
    expect(await invokeAgent(agent(path), 'p', proj)).toEqual({ exitCode: 3 });
  });

  it('rejects for a missing executable', async () => {
    const proj = await mkdtemp(join(tmpdir(), 'proj-'));
    await expect(invokeAgent(agent('/nonexistent/agent-bin'), 'p', proj)).rejects.toThrow();
  });
});
