import { describe, it, expect, vi } from 'vitest';
import { createAiPromptHandler, type HandoffDeps } from '../handoff.js';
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
    isTreeClean: vi.fn(async () => false),
    statusShort: vi.fn(async () => ' M a.ts'),
    diffStat: vi.fn(async () => 'a.ts | 1 +'),
    confirm: vi.fn(async () => true),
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
});
