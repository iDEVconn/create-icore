import { describe, it, expect, vi } from 'vitest';
import { execFile } from 'node:child_process';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { createAiPromptHandler, createHandoffDeps, type HandoffDeps } from '../handoff.js';
import { buildAgentPrompt } from '../prompt.js';
import type { AgentSelection } from '../select.js';
import type { InstalledAgent } from '../detect.js';
import type { RegistryEntry } from '../../../migrations/build-registry.js';

const agent = { def: { id: 'claude-code' }, path: '/bin/claude' } as unknown as InstalledAgent;
const entry = (id: string): RegistryEntry => ({
  id,
  kind: 'ai-prompt',
  affectedAxes: [],
  affectedGlobs: [],
  commitRange: 'a..b',
  description: 'desc',
  version: '0.2.0',
  diff: 'the diff',
});

function setup(
  over: Partial<HandoffDeps> = {},
  selection: AgentSelection = { kind: 'agent', agent },
) {
  const deps: HandoffDeps = {
    invoke: vi.fn(async () => ({ exitCode: 0 })),
    headSha: vi.fn(async () => 'abc'),
    branch: vi.fn(async () => 'refs/heads/main'),
    isTreeClean: vi.fn(async () => false),
    statusShort: vi.fn(async () => ' M a.ts'),
    diffStat: vi.fn(async () => 'a.ts | 1 +'),
    confirm: vi.fn(async () => true),
    stageAll: vi.fn(async () => undefined),
    commit: vi.fn(async () => undefined),
    log: vi.fn(),
    ...over,
  };
  const select = vi.fn(async () => selection);
  const printInstructions = vi.fn();
  const handler = createAiPromptHandler({ projectDir: '/proj', select, deps, printInstructions });
  return { deps, select, printInstructions, handler };
}

describe('createAiPromptHandler', () => {
  it('memoizes select across entries', async () => {
    const { handler, select } = setup();
    await handler(entry('one'));
    await handler(entry('two'));
    expect(select).toHaveBeenCalledTimes(1);
  });

  it('prints instructions and pauses when no agent is selected', async () => {
    const { handler, printInstructions, deps } = setup({}, { kind: 'none', reason: 'no-tty' });
    expect(await handler(entry('x'))).toBe('paused');
    expect(printInstructions).toHaveBeenCalledWith(expect.objectContaining({ id: 'x' }));
    expect(deps.invoke).not.toHaveBeenCalled();
  });

  it('commits with the exact subject and applies on confirm', async () => {
    const { handler, deps } = setup();
    expect(await handler(entry('x'))).toBe('applied');
    expect(deps.invoke).toHaveBeenCalledWith(agent, buildAgentPrompt(entry('x')), '/proj');
    expect(deps.commit).toHaveBeenCalledWith('/proj', 'migrate: x');
    const logged = vi
      .mocked(deps.log)
      .mock.calls.map((c) => c[0])
      .join('\n');
    expect(logged).toContain(' M a.ts');
    expect(logged).toContain('a.ts | 1 +');
  });

  it('pauses without commit when the tree is clean', async () => {
    const { handler, deps } = setup({ isTreeClean: vi.fn(async () => true) });
    expect(await handler(entry('x'))).toBe('paused');
    expect(deps.commit).not.toHaveBeenCalled();
    expect(vi.mocked(deps.log).mock.calls.join(' ')).toMatch(/nothing changed/i);
  });

  it('pauses without commit on a non-zero exit', async () => {
    const { handler, deps } = setup({ invoke: vi.fn(async () => ({ exitCode: 2 })) });
    expect(await handler(entry('x'))).toBe('paused');
    expect(deps.commit).not.toHaveBeenCalled();
  });

  it('pauses on a signal exit (null)', async () => {
    const { handler, deps } = setup({ invoke: vi.fn(async () => ({ exitCode: null })) });
    expect(await handler(entry('x'))).toBe('paused');
    expect(deps.commit).not.toHaveBeenCalled();
  });

  it('pauses without commit when the user declines', async () => {
    const { handler, deps } = setup({ confirm: vi.fn(async () => false) });
    expect(await handler(entry('x'))).toBe('paused');
    expect(deps.commit).not.toHaveBeenCalled();
  });

  it('pauses and logs the error when commit rejects', async () => {
    const { handler, deps } = setup({
      commit: vi.fn(async () => {
        throw new Error('hook failed');
      }),
    });
    expect(await handler(entry('x'))).toBe('paused');
    const logged = vi.mocked(deps.log).mock.calls.join(' ');
    expect(logged).toContain('hook failed');
    expect(logged).toContain('STAGED');
  });

  it('pauses without commit when HEAD moved and the tree is clean', async () => {
    const heads = ['a', 'b'];
    const { handler, deps } = setup({
      headSha: vi.fn(async () => heads.shift() ?? 'b'),
      isTreeClean: vi.fn(async () => true),
    });
    expect(await handler(entry('x'))).toBe('paused');
    expect(deps.commit).not.toHaveBeenCalled();
    const logged = vi.mocked(deps.log).mock.calls.join(' ');
    expect(logged).toMatch(/own commit/i);
    expect(logged).not.toMatch(/nothing changed/i);
  });

  it('pauses without commit when HEAD moved and the tree is dirty', async () => {
    const heads = ['a', 'b'];
    const { handler, deps } = setup({ headSha: vi.fn(async () => heads.shift() ?? 'b') });
    expect(await handler(entry('x'))).toBe('paused');
    expect(deps.commit).not.toHaveBeenCalled();
    expect(deps.confirm).not.toHaveBeenCalled();
  });

  it('logs the status when the agent exits non-zero and leaves a dirty tree', async () => {
    const { handler, deps } = setup({ invoke: vi.fn(async () => ({ exitCode: 1 })) });
    expect(await handler(entry('x'))).toBe('paused');
    expect(deps.statusShort).toHaveBeenCalled();
    expect(vi.mocked(deps.log).mock.calls.join(' ')).toContain(' M a.ts');
  });

  const logged = (deps: HandoffDeps): string =>
    vi
      .mocked(deps.log)
      .mock.calls.map((c) => c[0])
      .join('\n');

  it.each<[string, Partial<HandoffDeps>]>([
    ['own commit', { headSha: vi.fn().mockResolvedValueOnce('a').mockResolvedValue('b') }],
    [
      'branch switch',
      {
        branch: vi.fn().mockResolvedValueOnce('refs/heads/main').mockResolvedValue('refs/heads/x'),
      },
    ],
    ['non-zero exit, dirty tree', { invoke: vi.fn(async () => ({ exitCode: 1 })) }],
    [
      'non-zero exit, clean tree',
      { invoke: vi.fn(async () => ({ exitCode: 1 })), isTreeClean: vi.fn(async () => true) },
    ],
    ['changed nothing', { isTreeClean: vi.fn(async () => true) }],
    ['declined', { confirm: vi.fn(async () => false) }],
    [
      'commit failed',
      {
        commit: vi.fn(async () => {
          throw new Error('hook failed');
        }),
      },
    ],
    [
      'add failed',
      {
        stageAll: vi.fn(async () => {
          throw new Error('index.lock exists');
        }),
      },
    ],
  ])('the %s pause path names the exact commit subject and the re-run', async (_name, over) => {
    const { handler, deps } = setup(over);
    expect(await handler(entry('x'))).toBe('paused');
    const out = logged(deps);
    expect(out).toContain('migrate: x');
    expect(out).toMatch(/re-run/i);
  });

  it('a kept agent commit is told to amend or add an empty marker commit', async () => {
    const { handler, deps } = setup({
      headSha: vi.fn().mockResolvedValueOnce('a').mockResolvedValue('b'),
    });
    await handler(entry('x'));
    const out = logged(deps);
    expect(out).toContain('git commit --amend -m "migrate: x"');
    expect(out).toContain('git commit --allow-empty -m "migrate: x"');
  });

  it('pauses without commit when the agent switched branch at the same SHA', async () => {
    const { handler, deps } = setup({
      branch: vi.fn().mockResolvedValueOnce('refs/heads/main').mockResolvedValue('refs/heads/x'),
    });
    expect(await handler(entry('x'))).toBe('paused');
    expect(deps.confirm).not.toHaveBeenCalled();
    expect(deps.commit).not.toHaveBeenCalled();
    expect(logged(deps)).toMatch(/switched branch/i);
  });

  it('logs before committing that hooks may take a while', async () => {
    const order: string[] = [];
    const { handler } = setup({
      log: vi.fn((l: string) => void order.push(`log:${l}`)),
      commit: vi.fn(async () => void order.push('commit')),
    });
    await handler(entry('x'));
    const i = order.findIndex((o) => o.includes('Committing as `migrate: x`'));
    expect(i).toBeGreaterThanOrEqual(0);
    expect(order[i]).toContain('hooks may take a while');
    expect(i).toBeLessThan(order.indexOf('commit'));
  });

  it('says the changes stay in the working tree (not STAGED) when git add fails', async () => {
    const { handler, deps } = setup({
      stageAll: vi.fn(async () => {
        throw new Error('index.lock exists');
      }),
    });
    expect(await handler(entry('x'))).toBe('paused');
    expect(deps.commit).not.toHaveBeenCalled();
    const out = logged(deps);
    expect(out).toContain('index.lock exists');
    expect(out).not.toContain('STAGED');
    expect(out).toMatch(/working tree/);
  });
});

describe('createHandoffDeps (real git)', () => {
  const exec = promisify(execFile);

  it('statusShort lists every file inside a new untracked directory', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'icore-handoff-'));
    try {
      await exec('git', ['init', '-q'], { cwd: dir });
      await mkdir(join(dir, 'newdir'));
      await writeFile(join(dir, 'newdir', 'one.ts'), '1');
      await writeFile(join(dir, 'newdir', 'two.ts'), '2');
      const out = await createHandoffDeps().statusShort(dir);
      expect(out).toContain('newdir/one.ts');
      expect(out).toContain('newdir/two.ts');
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  it('branch is the symbolic ref, or empty when HEAD is detached', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'icore-handoff-'));
    try {
      await exec('git', ['init', '-q', '-b', 'main'], { cwd: dir });
      await exec(
        'git',
        ['-c', 'user.email=t@e.x', '-c', 'user.name=T', 'commit', '-q', '--allow-empty', '-m', 'i'],
        { cwd: dir },
      );
      const deps = createHandoffDeps();
      expect(await deps.branch(dir)).toBe('refs/heads/main');
      await exec('git', ['checkout', '-q', '--detach'], { cwd: dir });
      expect(await deps.branch(dir)).toBe('');
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
});
